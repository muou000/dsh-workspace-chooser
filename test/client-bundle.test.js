import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

test('the distributed factory registers all directory flows and releases its service', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url)))
  const source = await readFile(new URL(`../${manifest.exports['./client']}`, import.meta.url), 'utf8')
  const modules = []
  runInNewContext(source, { window: { __ModuleLoader__: { load: entry => modules.push(entry) } } })
  assert.equal(modules.length, 1)
  assert.equal(modules[0].id, manifest.name)
  const client = modules[0].factory(name => {
    assert.equal(name, 'react')
    return {}
  })
  const flows = new Map()
  const cleanup = []
  let service, dictionaries
  client.apply({
    get: () => undefined,
    provide(name, value) { assert.equal(name, 'workspaceChooser'); service = value },
    effect(setup) { cleanup.push(setup()) },
    locale: {
      register(name, labels) {
        dictionaries = labels
        return () => { dictionaries = undefined }
      },
      bind: () => key => dictionaries.zh[key],
    },
    slots: {
      inject(name, setup) { cleanup.push(setup()) },
      register(entry) {
        assert.equal(entry.id, manifest.name)
        const { service, localOnly } = entry.inject()
        assert.equal(localOnly, entry.name === 'workspace.dialogs.directoryFlow')
        flows.set(entry.name, service)
        return () => flows.delete(entry.name)
      },
    },
    modules: { entries: { state: { subscribe: () => () => {} } } },
    remoteAccess: { whenAccess() {} },
  })
  assert.deepEqual([...flows.keys()].sort(), [
    'conversation.hero.workspace.directoryFlow', 'sidebar.workspaces.directoryFlow', 'workspace.dialogs.directoryFlow', 'workspace.picker.directoryFlow',
  ])
  for (const registered of flows.values()) assert.equal(registered, service)
  assert.deepEqual(Object.keys(dictionaries.zh).sort(), Object.keys(dictionaries.en).sort())
  assert.equal(service.entries()[0].label(), dictionaries.zh.local)
  assert.equal(service.render({ open: false }), null)
  for (const dispose of cleanup.reverse()) dispose()
  assert.equal(flows.size, 0)
  assert.equal(service.entries().length, 0)
  assert.equal(dictionaries, undefined)
})
