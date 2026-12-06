window.__ModuleLoader__.load({
  id: '@muou000/dsh-workspace-chooser',
  factory(require) {
    function createLocalPicker(ctx, desktop) {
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
    return (function createChooserClient(require) {
  const React = require('react')
  const h = React.createElement
  const NS = 'dshSshChooser'
  const labels = {
    zh: {
      title: '添加工作区', choose: '选择工作区类型', local: '本地文件夹', localDesc: '使用 DSH 主机上的目录', native: '打开系统文件夹选择器', browse: '浏览文件夹', back: '返回', cancel: '取消', close: '关闭', open: '打开', loading: '加载中…', empty: '没有子文件夹', edit: '编辑路径', go: '前往', newFolder: '新建文件夹', create: '创建', folderName: '文件夹名称', error: '无法打开文件夹选择器', unavailable: '当前无法选择本地文件夹。请返回选择其他工作区类型。',
    },
    en: {
      title: 'Add workspace', choose: 'Choose a workspace type', local: 'Local folder', localDesc: 'Use a directory on the DSH host', native: 'Open system folder picker', browse: 'Browse folders', back: 'Back', cancel: 'Cancel', close: 'Close', open: 'Open', loading: 'Loading…', empty: 'No subfolders', edit: 'Edit path', go: 'Go', newFolder: 'New folder', create: 'Create', folderName: 'Folder name', error: 'Could not open the folder picker', unavailable: 'Local folder selection is unavailable. Go back to choose another workspace type.',
    },
  }

  function text(ctx) {
    const fallback = labels.en
    let translate
    try { translate = ctx.locale?.bind?.(NS) } catch { translate = null }
    return key => {
      if (typeof translate === 'function') {
        const value = translate(key)
        if (value && value !== key) return value
      }
      return fallback[key] ?? key
    }
  }

  function registerStore() {
    const entries = new Map()
    const listeners = new Set()
    let snapshot = []
    const refresh = () => {
      snapshot = [...entries.values()].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0) || a.id.localeCompare(b.id))
      for (const listener of [...listeners]) listener()
    }
    return {
      register(definition) {
        if (!definition || typeof definition.id !== 'string' || !definition.id || typeof definition.render !== 'function') {
          throw new TypeError('workspaceChooser.register requires id and render')
        }
        entries.set(definition.id, { ...definition })
        refresh()
        let active = true
        return () => {
          if (!active) return
          active = false
          if (entries.get(definition.id)?.render === definition.render) {
            entries.delete(definition.id)
            refresh()
          }
        }
      },
      list() { return snapshot },
      clear() {
        if (!entries.size) return
        entries.clear()
        refresh()
      },
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
      getSnapshot() { return snapshot },
    }
  }

  function Button({ t, children, className = '', ...props }) {
    return h('button', { type: 'button', ...props, className: `dsh-chooser-button ${className}` }, children)
  }

  function Frame({ t, children, onCancel, onKeyDown, cardRef, wide = false }) {
    return h(React.Fragment, null,
      h('style', null, `.dsh-chooser-root{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;pointer-events:auto}.dsh-chooser-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1);backdrop-filter:var(--dsw-mask-blur,blur(2px))}.dsh-chooser-card{position:relative;z-index:1;display:flex;flex-direction:column;gap:14px;box-sizing:border-box;width:min(${wide ? '680px' : '440px'},100%);max-height:min(680px,100dvh - 32px);overflow:auto;padding:20px 24px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-panel,12px);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent,0 12px 40px #0003);color:var(--dsw-alias-label-primary)}.dsh-chooser-card:focus{outline:none}.dsh-chooser-head{display:flex;align-items:center;gap:8px}.dsh-chooser-title{margin:0;flex:1;font-size:16px;line-height:24px;font-weight:600}.dsh-chooser-sub{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}.dsh-chooser-menu{display:flex;flex-direction:column;gap:6px}.dsh-chooser-item{display:flex;align-items:center;gap:12px;width:100%;padding:12px;border:0;border-radius:8px;background:transparent;text-align:left;color:var(--dsw-alias-label-primary);cursor:pointer}.dsh-chooser-item:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.dsh-chooser-item:disabled{opacity:.5;cursor:default}.dsh-chooser-item-text{display:flex;flex-direction:column;gap:2px;min-width:0}.dsh-chooser-item-title{font-size:14px;font-weight:550}.dsh-chooser-item-desc,.dsh-chooser-hint{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}.dsh-chooser-button{box-sizing:border-box;min-height:32px;padding:5px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}.dsh-chooser-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.dsh-chooser-button:disabled{opacity:.5;cursor:default}.dsh-chooser-primary{border-color:transparent;background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-on-color,var(--dsw-alias-bg-layer-2))}.dsh-chooser-error{color:var(--dsw-alias-state-error-primary);font-size:12px;overflow-wrap:anywhere}.dsh-chooser-actions{display:flex;gap:8px;align-items:center;justify-content:flex-end}.dsh-chooser-spacer{flex:1}.dsh-chooser-browser-list{display:flex;flex-direction:column;gap:2px;min-height:140px;max-height:340px;overflow:auto;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;padding:4px}.dsh-chooser-browser-input{box-sizing:border-box;min-width:0;height:32px;padding:4px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}`),
      h('div', { className: 'dsh-chooser-root' },
        h('div', { className: 'dsh-chooser-mask', onMouseDown: onCancel }),
        h('div', { className: 'dsh-chooser-card', role: 'dialog', 'aria-modal': true, 'aria-label': t('title'), tabIndex: -1, ref: cardRef, onKeyDown }, children)))
  }

  function useDialogKeys(ref, onCancel) {
    return event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); return }
      if (event.key !== 'Tab' || !ref.current) return
      const focusable = [...ref.current.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]')]
      if (!focusable.length) return
      const first = focusable[0], last = focusable[focusable.length - 1], active = ref.current.ownerDocument.activeElement
      if (event.shiftKey && (active === first || active === ref.current)) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus() }
    }
  }

  function FolderBrowser({ t, list, create, onPicked, onBack, onCancel, busy }) {
    const [path, setPath] = React.useState('')
    const [listing, setListing] = React.useState(null)
    const [loading, setLoading] = React.useState(false)
    const [error, setError] = React.useState(null)
    const [editing, setEditing] = React.useState(false)
    const [draft, setDraft] = React.useState('')
    const [newName, setNewName] = React.useState(null)
    const active = React.useRef(null)
    const load = React.useCallback(async next => {
      active.current?.abort()
      const controller = new AbortController()
      active.current = controller
      setLoading(true); setError(null)
      try {
        const value = await list(next || undefined, controller.signal)
        if (controller.signal.aborted) return
        setListing(value); setPath(value.path); setDraft(value.path)
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason))
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, [list])
    React.useEffect(() => { load(); return () => active.current?.abort() }, [load])
    const entries = Array.isArray(listing?.entries) ? listing.entries : []
    const crumbs = Array.isArray(listing?.crumbs) && listing.crumbs.length ? listing.crumbs : [{ name: path || '/', path: path || '/' }]
    const submitPath = event => { event.preventDefault(); const value = draft.trim(); setEditing(false); if (value) load(value) }
    const createFolder = async event => {
      event.preventDefault()
      const name = (newName || '').trim()
      if (!name || !create || !listing || loading || busy) return
      active.current?.abort()
      const request = new AbortController()
      active.current = request
      setLoading(true); setError(null)
      try {
        const next = await create(listing.path, name)
        if (request.signal.aborted) return
        setNewName(null)
        await load(next)
      } catch (reason) {
        if (!request.signal.aborted) { setLoading(false); setError(reason instanceof Error ? reason.message : String(reason)) }
      }
    }
    return h(React.Fragment, null,
      h('div', { className: 'dsh-chooser-head' },
        h(Button, { t, onClick: onBack, disabled: busy, 'aria-label': t('back') }, '‹'),
        h('h2', { className: 'dsh-chooser-title' }, t('browse')),
        h(Button, { t, onClick: onCancel, disabled: busy, 'aria-label': t('close') }, '×')),
      editing ? h('form', { className: 'dsh-chooser-actions', onSubmit: submitPath },
        h('input', { className: 'dsh-chooser-browser-input', value: draft, autoFocus: true, 'aria-label': t('edit'), onChange: event => setDraft(event.target.value) }),
        h(Button, { t, type: 'submit', className: 'dsh-chooser-primary', disabled: busy || loading || !draft.trim() }, t('go')))
        : h('div', { className: 'dsh-chooser-actions', style: { justifyContent: 'flex-start', overflow: 'auto' } },
          crumbs.map((crumb, index) => h(React.Fragment, { key: `${crumb.path}-${index}` }, index > 0 && h('span', null, '›'), h(Button, { t, onClick: () => load(crumb.path), disabled: busy || loading }, crumb.name))),
          h(Button, { t, onClick: () => { setDraft(path); setEditing(true) }, disabled: busy || loading }, t('edit'))),
      error && h('div', { className: 'dsh-chooser-error', role: 'alert' }, error),
      h('div', { className: 'dsh-chooser-browser-list', role: 'list', 'aria-busy': loading },
        loading && h('div', { className: 'dsh-chooser-hint', role: 'status' }, t('loading')),
        !loading && !error && listing && entries.length === 0 && h('div', { className: 'dsh-chooser-hint' }, t('empty')),
        !loading && entries.map(entry => h('button', { key: entry.path, type: 'button', className: 'dsh-chooser-item', onClick: () => load(entry.path), disabled: busy, title: entry.path }, h('span', null, '▰'), h('span', { className: 'dsh-chooser-item-title' }, entry.name)))),
      h('div', { className: 'dsh-chooser-actions' },
        create && (newName === null ? h(Button, { t, onClick: () => setNewName(''), disabled: busy || loading || !listing }, t('newFolder'))
          : h('form', { onSubmit: createFolder }, h('input', { value: newName, autoFocus: true, 'aria-label': t('folderName'), placeholder: t('folderName'), onChange: event => setNewName(event.target.value) }), h(Button, { t, type: 'submit', disabled: busy || loading || !newName.trim() }, t('create')))),
        h('span', { className: 'dsh-chooser-spacer' }), h(Button, { t, onClick: onCancel, disabled: busy }, t('cancel')),
        h(Button, { t, className: 'dsh-chooser-primary', onClick: () => onPicked(listing.path), disabled: busy || loading || !listing }, t('open'))))
  }

  function LocalProvider({ t, source, onPicked, onBack, onCancel, busy }) {
    const picker = React.useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)
    const [view, setView] = React.useState('choose')
    const [error, setError] = React.useState(null)
    const [nativeBusy, setNativeBusy] = React.useState(false)
    const pending = React.useRef(null)
    React.useEffect(() => () => pending.current?.abort(), [])
    const pickNative = async () => {
      if (!picker.pick || busy || pending.current) return
      const request = new AbortController()
      pending.current = request
      setNativeBusy(true); setError(null)
      try {
        const path = await picker.pick()
        if (request.signal.aborted || source.getSnapshot().pick !== picker.pick) return
        if (path == null) onCancel()
        else onPicked(path)
      } catch (reason) {
        if (!request.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason))
      } finally {
        pending.current = null
        if (!request.signal.aborted) setNativeBusy(false)
      }
    }
    if (view === 'browse' && picker.list) return h(FolderBrowser, { t, list: picker.list, create: picker.create, onPicked, onBack: () => setView('choose'), onCancel, busy })
    return h(React.Fragment, null,
      h('div', { className: 'dsh-chooser-head' }, h(Button, { t, onClick: onBack, disabled: busy, 'aria-label': t('back') }, '‹'), h('h2', { className: 'dsh-chooser-title' }, t('local')), h(Button, { t, onClick: onCancel, disabled: busy, 'aria-label': t('close') }, '×')),
      h('p', { className: 'dsh-chooser-sub' }, t(picker.pick || picker.list ? 'localDesc' : 'unavailable')),
      h('div', { className: 'dsh-chooser-menu' },
        picker.pick && h(Button, { t, className: 'dsh-chooser-item', onClick: pickNative, disabled: busy || nativeBusy }, h('span', { 'aria-hidden': true }, '▣'), h('span', { className: 'dsh-chooser-item-title' }, t('native'))),
        picker.list && h(Button, { t, className: 'dsh-chooser-item', onClick: () => { setError(null); setView('browse') }, disabled: busy || nativeBusy }, h('span', { 'aria-hidden': true }, '▰'), h('span', { className: 'dsh-chooser-item-title' }, t('browse')))),
      nativeBusy && h('div', { className: 'dsh-chooser-hint', role: 'status' }, t('loading')),
      error && h('div', { className: 'dsh-chooser-error', role: 'alert' }, error),
      h('div', { className: 'dsh-chooser-actions' }, h('span', { className: 'dsh-chooser-spacer' }), h(Button, { t, onClick: onCancel, disabled: busy }, t('cancel'))))
  }

  function Chooser({ service, t, open = true, provider, onPicked, onBack, onCancel, busy = false }) {
    const entries = React.useSyncExternalStore(service.subscribe, service.getSnapshot, service.getSnapshot)
    const [selected, setSelected] = React.useState(provider || '')
    const cardRef = React.useRef(null)
    React.useEffect(() => { if (open) cardRef.current?.focus() }, [open, selected])
    if (!open) return null
    const cancel = () => { if (!busy) onCancel?.() }
    const current = entries.find(item => item.id === selected)
    const tLocal = t
    const callback = { onPicked: path => onPicked?.(path), onBack: () => { if (!busy) { setSelected(''); onBack?.() } }, onCancel: cancel, busy }
    if (current) {
      const Component = current.render
      const child = h(Component, { ...callback })
      if (Component.selfFramed || current.selfFramed) return child
      return h(Frame, { t: tLocal, onCancel: cancel, cardRef, onKeyDown: useDialogKeys(cardRef, cancel), wide: !!current.wide }, child)
    }
    return h(Frame, { t: tLocal, onCancel: cancel, cardRef, onKeyDown: useDialogKeys(cardRef, cancel) },
      h('div', { className: 'dsh-chooser-head' }, h('h2', { className: 'dsh-chooser-title' }, tLocal('title')), h(Button, { t: tLocal, onClick: cancel, disabled: busy, 'aria-label': tLocal('close') }, '×')),
      h('p', { className: 'dsh-chooser-sub' }, tLocal('choose')),
      h('div', { className: 'dsh-chooser-menu' }, entries.map(item => h(Button, { key: item.id, t: tLocal, className: 'dsh-chooser-item', onClick: () => setSelected(item.id), disabled: busy }, h('span', { 'aria-hidden': true }, item.icon || '▰'), h('span', { className: 'dsh-chooser-item-text' }, h('span', { className: 'dsh-chooser-item-title' }, typeof item.label === 'function' ? item.label() : item.label || item.id), item.description && h('span', { className: 'dsh-chooser-item-desc' }, item.description))))),
      h('div', { className: 'dsh-chooser-actions' }, h('span', { className: 'dsh-chooser-spacer' }), h(Button, { t: tLocal, onClick: cancel, disabled: busy }, tLocal('cancel'))))
  }

  function FlowOccupant({ service, ...owner }) {
    return service.render(owner)
  }

  function localDefinition(ctx, t) {
    const source = createLocalPicker(ctx, globalThis.__DSH_DIRECTORY_PICKER__)
    const local = props => h(LocalProvider, { ...props, t, source })
    Object.defineProperty(local, 'selfFramed', { value: false })
    return { id: 'local', label: () => t('local'), icon: '▣', render: local, order: 0 }
  }

  function makeService(ctx, t) {
    const store = registerStore()
    const service = {
      register: store.register,
      subscribe: store.subscribe,
      getSnapshot: store.getSnapshot,
      entries: store.list,
      render(props = {}) { return h(Chooser, { service, t, ...props }) },
      open(props = {}) { return h(Chooser, { service, t, open: true, ...props }) },
      dispose() { store.clear() },
    }
    service.register(localDefinition(ctx, t))
    return service
  }

  function registerFlows(ctx, service) {
    for (const hole of ['conversation.hero.workspace.directoryFlow', 'sidebar.workspaces.directoryFlow', 'workspace.picker.directoryFlow']) {
      ctx.slots.inject(hole, () => ctx.slots.register({
        name: hole,
        id: 'dsh-ssh.workspace-chooser',
        priority: -20,
        inject: () => ({ service }),
      }, FlowOccupant))
    }
  }

  return {
    inject: ['locale', 'uiWorkspace', 'slots', 'modules', 'remoteAccess'],
    makeService,
    apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, labels), 'workspace chooser dictionaries')
      const t = text(ctx)
      // A host can supply the registry; follow its lifetime without making it a
      // prerequisite for starting this plugin when we are the provider.
      if (ctx.get('workspaceChooser', false)) {
        ctx.inject(['workspaceChooser'], host => {
          const service = host.workspaceChooser
          host.effect(() => service.register(localDefinition(host, t)), 'local workspace provider')
          registerFlows(host, service)
        })
        return
      }

      const service = makeService(ctx, t)
      ctx.provide('workspaceChooser', service)
      ctx.effect(() => () => service.dispose(), 'workspace chooser registry')
      registerFlows(ctx, service)
    },
  }
})(require)
  },
})
