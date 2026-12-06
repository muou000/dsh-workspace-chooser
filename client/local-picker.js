// A workspace service has all three RPC methods even when the host serves only
// one picker backend. Match the client surface composed with that backend and
// the current peer's grants before exposing a button (including the OS bridge).
export function createLocalPicker(ctx, desktop) {
  const { uiWorkspace, modules, remoteAccess } = ctx
  const pick = typeof desktop?.pick === 'function'
    ? () => desktop.pick() : () => uiWorkspace.pickDirectory()
  const list = (path, signal) => uiWorkspace.listDirectory(path, signal)
  const create = (path, name) => uiWorkspace.createDirectory(path, name)
  const grants = new Set()
  const listeners = new Set()
  let snapshot = {}

  function refresh() {
    const plugins = modules.manifest.plugins
    const native = plugins.some(row => row.id === '@deepseek-ai/dsh-client-ui-directory-picker-native')
    const browse = plugins.some(row => row.id === '@deepseek-ai/dsh-client-ui-directory-picker-browse')
    const next = {
      pick: native && grants.has('pick') ? pick : undefined,
      list: browse && grants.has('list') ? list : undefined,
      create: browse && grants.has('createDirectory') ? create : undefined,
    }
    if (next.pick === snapshot.pick && next.list === snapshot.list && next.create === snapshot.create) return
    snapshot = next
    for (const listener of listeners) listener()
  }

  for (const action of ['pick', 'list', 'createDirectory']) {
    remoteAccess.whenAccess(`directoryPicker/${action}`, () => {
      grants.add(action)
      refresh()
      return () => { grants.delete(action); refresh() }
    })
  }
  ctx.effect(() => modules.entries.state.subscribe(refresh), 'workspace chooser picker backends')
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  }
}
