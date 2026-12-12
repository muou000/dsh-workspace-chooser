import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalPicker } from '../client/local-picker.js'

function setup(kind, desktop) {
  const grants = new Map()
  let notify
  const calls = []
  const modules = {
    manifest: { plugins: [] },
    entries: { state: { subscribe(listener) { notify = listener; return () => {} } } },
  }
  function setBackend(kind) {
    modules.manifest.plugins = kind ? [{ id: `@deepseek-ai/dsh-client-ui-directory-picker-${kind}` }] : []
    notify?.()
  }
  setBackend(kind)
  const ctx = {
    modules,
    effect: callback => callback(),
    remoteAccess: { whenAccess(action, callback) { grants.set(action, callback) } },
    uiWorkspace: {
      async pickDirectory() { calls.push('pick'); return null },
      async listDirectory(path, signal) { calls.push([path, signal]); return { path, entries: [] } },
      async createDirectory(path, name) { calls.push([path, name]); return `${path}/${name}` },
    },
  }
  const source = createLocalPicker(ctx, desktop)
  return { source, calls, setBackend, allow: action => grants.get(`directoryPicker/${action}`)() }
}

test('native desktop opens its bridge only while picking is granted', async () => {
  const { source, allow, calls } = setup('native', { async pick() { return 'D:\\work' } })
  assert.equal(source.getSnapshot().pick, undefined)
  const revoke = allow('pick')
  assert.equal(await source.getSnapshot().pick(), 'D:\\work')
  assert.deepEqual(calls, [])
  allow('list')
  assert.equal(source.getSnapshot().list, undefined)
  revoke()
  assert.equal(source.getSnapshot().pick, undefined)
})

test('native web calls pickDirectory and preserves cancellation', async () => {
  const { source, allow, calls } = setup('native')
  allow('pick')
  assert.equal(await source.getSnapshot().pick(), null)
  assert.deepEqual(calls, ['pick'])
})

test('a pending native picker survives unrelated refreshes but not a new grant or backend', () => {
  const { source, allow, setBackend } = setup('native')
  const revoke = allow('pick')
  const original = source.getSnapshot()
  allow('list')
  setBackend('native')
  assert.equal(source.getSnapshot(), original)
  revoke()
  allow('pick')
  const renewed = source.getSnapshot().pick
  assert.equal(typeof renewed, 'function')
  assert.notEqual(renewed, original.pick)
  setBackend('browse')
  setBackend('native')
  assert.notEqual(source.getSnapshot().pick, renewed)
})

test('creating requires a browsable parent and tracks list access independently', () => {
  const { source, allow } = setup('browse')
  allow('createDirectory')
  assert.equal(source.getSnapshot().create, undefined)
  const revokeList = allow('list')
  assert.equal(typeof source.getSnapshot().create, 'function')
  revokeList()
  assert.equal(source.getSnapshot().create, undefined)
  assert.equal(source.getSnapshot().list, undefined)
})

test('browse passes the abort signal and creates using the host path', async () => {
  const { source, allow, calls } = setup('browse')
  allow('pick')
  allow('list')
  assert.equal(source.getSnapshot().pick, undefined)
  assert.equal(source.getSnapshot().create, undefined)
  const signal = new AbortController().signal
  assert.deepEqual(await source.getSnapshot().list('/home', signal), { path: '/home', entries: [] })
  const revoke = allow('createDirectory')
  assert.equal(await source.getSnapshot().create('/home', 'project'), '/home/project')
  assert.deepEqual(calls, [['/home', signal], ['/home', 'project']])
  revoke()
  assert.equal(source.getSnapshot().create, undefined)
  assert.equal(typeof source.getSnapshot().list, 'function')
})

test('backend changes update the menu, including when no picker is mounted', () => {
  const { source, allow, setBackend } = setup(null)
  allow('pick'); allow('list')
  assert.equal(source.getSnapshot().pick, undefined)
  assert.equal(source.getSnapshot().list, undefined)
  let changes = 0
  const unsubscribe = source.subscribe(() => changes++)
  setBackend('native')
  assert.equal(typeof source.getSnapshot().pick, 'function')
  setBackend('browse')
  assert.equal(source.getSnapshot().pick, undefined)
  assert.equal(typeof source.getSnapshot().list, 'function')
  unsubscribe()
  setBackend(null)
  assert.equal(changes, 2)
  assert.equal(source.getSnapshot().list, undefined)
})
