import test from 'node:test'
import assert from 'node:assert/strict'
import { createDirectoryBrowser } from '../client/directory-browser.js'

function setup(list = async path => ({ path })) {
  let view
  const busy = []
  const browser = createDirectoryBrowser(list, next => { view = next }, value => busy.push(value))
  return { browser, busy, read: () => view }
}

test('an initial failure can be retried without a path', async () => {
  let attempts = 0
  const { browser, read } = setup(path => {
    assert.equal(path, undefined)
    if (!attempts++) throw new Error('unavailable')
    return { path: '/home' }
  })
  await browser.load()
  assert.equal(read().error, 'unavailable')
  await browser.load(read().retryPath)
  assert.equal(read().listing.path, '/home')
  assert.equal(read().error, null)
})

test('path and creation drafts are exclusive; a failed path keeps the last valid listing', async () => {
  const { browser, read } = setup(async path => {
    if (path === '/missing') throw new Error('not found')
    return { path }
  })
  await browser.load('/home')
  browser.edit('path')
  browser.change(' /missing ')
  browser.edit('create')
  await browser.submit(() => assert.fail('not a creation'))
  assert.equal(read().editor, 'path')
  assert.equal(read().draft, ' /missing ')
  assert.equal(read().error, 'not found')
  assert.equal(read().listing.path, '/home')
  browser.change('/new')
  await browser.submit()
  assert.equal(read().listing.path, '/new')
  assert.equal(read().editor, null)
  assert.equal(read().error, null)
})

test('failed creation keeps the draft, and cancel restores selection', async () => {
  const { browser, read, busy } = setup()
  await browser.load('/home')
  browser.edit('create')
  browser.change('taken')
  await browser.submit(async () => { throw new Error('exists') })
  assert.deepEqual(busy, [true, false])
  assert.equal(read().error, 'exists')
  assert.equal(read().draft, 'taken')
  browser.cancel()
  assert.equal(read().listing.path, '/home')
  assert.equal(read().loading, false)
  assert.equal(read().editor, null)
  assert.equal(read().error, null)
})

test('creation locks the parent once, retrying the subsequent scan does not create twice', async () => {
  const write = Promise.withResolvers()
  let failed = false
  const { browser, read, busy } = setup(async path => {
    if (path === '/home/new' && !failed) {
      failed = true
      throw new Error('offline')
    }
    return { path }
  })
  await browser.load('/home')
  browser.edit('create')
  browser.change(' new ')
  const pending = browser.submit((parent, name) => {
    assert.deepEqual([parent, name], ['/home', 'new'])
    return write.promise
  })
  browser.cancel()
  await browser.load('/other')
  await browser.submit(() => assert.fail('duplicate creation'))
  assert.equal(read().creating, true)
  assert.deepEqual(busy, [true])
  write.resolve('/home/new')
  await pending
  assert.deepEqual(busy, [true, false])
  assert.equal(read().editor, null)
  assert.equal(read().retryPath, '/home/new')
  await browser.load(read().retryPath)
  assert.equal(read().listing.path, '/home/new')
})

test('a cancelled or superseded scan cannot replace a newer result', async () => {
  const slow = Promise.withResolvers()
  const signals = []
  const { browser, read } = setup((path, signal) => {
    signals.push(signal)
    return path === '/slow' ? slow.promise : { path }
  })
  const first = browser.load('/slow')
  await browser.load('/new')
  browser.edit('path')
  browser.change('/slow')
  const second = browser.submit()
  browser.cancel()
  assert.ok(signals[0].aborted && signals[2].aborted)
  slow.resolve({ path: '/slow' })
  await Promise.all([first, second])
  assert.equal(read().listing.path, '/new')
  assert.equal(read().loading, false)
})

test('disposal during creation releases navigation and drops the late response', async () => {
  const write = Promise.withResolvers()
  const { browser, read, busy } = setup()
  await browser.load('/home')
  browser.edit('create')
  browser.change('new')
  const pending = browser.submit(() => write.promise)
  const last = read()
  browser.dispose()
  browser.dispose()
  write.resolve('/home/new')
  await pending
  assert.equal(read(), last)
  assert.deepEqual(busy, [true, false])
})
