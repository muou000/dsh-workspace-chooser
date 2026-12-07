import test from 'node:test'
import assert from 'node:assert/strict'
import { createChooserClient } from '../client/chooser.js'

function service() {
  return createChooserClient(() => ({})).makeService({
    modules: { manifest: { plugins: [] }, entries: { state: { subscribe: () => () => {} } } },
    effect: callback => callback(),
    remoteAccess: { whenAccess() {} },
    uiWorkspace: {},
  }, key => key)
}

test('provider contributions are ordered and expose the inline renderer', () => {
  const chooser = service()
  const render = () => null
  const renderInline = () => null
  const snapshots = []
  chooser.subscribe(() => snapshots.push(chooser.entries().map(entry => entry.id)))
  const remove = chooser.register({ id: 'ssh', order: 20, render, renderInline })
  chooser.register({ id: 'wsl', order: 10, render, renderInline })
  assert.equal(chooser.entries().at(-1).renderInline, renderInline)
  remove()
  chooser.dispose()
  assert.deepEqual(snapshots, [['local', 'ssh'], ['local', 'wsl', 'ssh'], ['local', 'wsl'], []])
})

test('disposing an older provider registration leaves its replacement active', () => {
  const chooser = service()
  const render = () => null
  const removeFirst = chooser.register({ id: 'wsl', render })
  const replacement = () => null
  const removeReplacement = chooser.register({ id: 'wsl', render, renderInline: replacement })
  removeFirst()
  assert.equal(chooser.entries().find(entry => entry.id === 'wsl')?.renderInline, replacement)
  removeReplacement()
  assert.deepEqual(chooser.entries().map(entry => entry.id), ['local'])
})

test('the local card can invoke the native picker as soon as the grant is active', async () => {
  const grants = new Map()
  let picks = 0
  const chooser = createChooserClient(() => ({})).makeService({
    modules: {
      manifest: { plugins: [{ id: '@deepseek-ai/dsh-client-ui-directory-picker-native' }] },
      entries: { state: { subscribe: () => () => {} } },
    },
    effect: callback => callback(),
    remoteAccess: { whenAccess: (action, callback) => grants.set(action, callback) },
    uiWorkspace: { async pickDirectory() { picks++; return 'D:\\work' } },
  }, key => key)
  const [local] = chooser.entries()
  assert.equal(local.getNativePicker(), undefined)
  const revoke = grants.get('directoryPicker/pick')()
  assert.equal(await local.getNativePicker()(), 'D:\\work')
  assert.equal(picks, 1)
  revoke()
  assert.equal(local.getNativePicker(), undefined)
})
