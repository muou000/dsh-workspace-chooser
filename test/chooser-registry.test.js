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
