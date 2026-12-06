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
      title: '添加工作区', choose: '选择要添加的目录。', local: '本地文件夹', localDesc: 'DSH 主机上的目录',
      native: '选择文件夹…', browse: '浏览文件夹', back: '返回', cancel: '取消', close: '关闭',
      open: '选择此文件夹', loading: '加载中…', empty: '没有子文件夹', edit: '输入路径', go: '前往',
      newFolder: '新建文件夹', create: '创建', folderName: '文件夹名称', unavailable: '此环境未启用本地文件夹选择器。',
      continue: '打开选择器', moreTypes: '其他工作区类型由已启用且受当前主机支持的 SSH、WSL 插件提供。',
    },
    en: {
      title: 'Add workspace', choose: 'Select a folder to add.', local: 'Local folder', localDesc: 'A directory on the DSH host',
      native: 'Choose folder…', browse: 'Browse folders', back: 'Back', cancel: 'Cancel', close: 'Close',
      open: 'Select this folder', loading: 'Loading…', empty: 'No subfolders', edit: 'Enter path', go: 'Go',
      newFolder: 'New folder', create: 'Create', folderName: 'Folder name', unavailable: 'Local folder selection is unavailable here.',
      continue: 'Open picker', moreTypes: 'SSH and WSL are available when their plugins are enabled and supported by this host.',
    },
  }

  const styles = `
    .dsh-chooser-root{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:16px;pointer-events:auto}
    .dsh-chooser-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1)}
    .dsh-chooser-card{position:relative;display:flex;flex-direction:column;gap:16px;box-sizing:border-box;width:min(100%,920px);max-height:calc(100dvh - 32px);overflow:auto;padding:clamp(14px,3vw,24px);border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit}
    .dsh-chooser-card[data-legacy]{width:min(100%,640px)}
    .dsh-chooser-card:focus{outline:none}
    .dsh-chooser-head,.dsh-chooser-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .dsh-chooser-head{justify-content:space-between}
    .dsh-chooser-title{margin:0;font-size:18px;line-height:1.4;font-weight:650}
    .dsh-chooser-sub,.dsh-chooser-hint,.dsh-chooser-description{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5}
    .dsh-chooser-sub{font-size:13px;margin-top:4px}
    .dsh-chooser-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:12px}
    .dsh-chooser-tiles:has(> :only-child){grid-template-columns:minmax(0,1fr)}
    .dsh-chooser-tiles:has(> :nth-child(2):last-child){grid-template-columns:repeat(2,minmax(0,1fr))}
    .dsh-chooser-jump{display:none}
    @media (max-width:780px){
      .dsh-chooser-tiles,.dsh-chooser-tiles:has(> :nth-child(2):last-child){grid-template-columns:repeat(2,minmax(0,1fr))}
      .dsh-chooser-tile:last-child:nth-child(odd){grid-column:1/-1}
      .dsh-chooser-jump{display:flex}
    }
    @media (max-width:540px){
      .dsh-chooser-tiles,.dsh-chooser-tiles:has(> :nth-child(2):last-child){grid-template-columns:minmax(0,1fr)}
    }
    .dsh-chooser-tile{min-width:0;display:grid;align-content:start;gap:14px;padding:14px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;scroll-margin-block:12px}
    .dsh-chooser-tile:focus-visible{outline:2px solid var(--dsw-alias-label-primary);outline-offset:-2px}
    .dsh-chooser-tile-head{display:flex;gap:10px;align-items:flex-start}
    .dsh-chooser-tile-title{margin:0;font-size:14px;line-height:20px;font-weight:650}
    .dsh-chooser-icon{display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:8px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
    .dsh-chooser-local{min-width:0;display:grid;gap:10px}
    .dsh-chooser-button,.dsh-chooser-input{box-sizing:border-box;min-height:32px;padding:5px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
    .dsh-chooser-button{cursor:pointer}
    .dsh-chooser-button:hover:not(:disabled),.dsh-chooser-item:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
    .dsh-chooser-button.dsh-chooser-primary{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-2)}
    .dsh-chooser-button.dsh-chooser-primary:hover:not(:disabled){opacity:.85}
    .dsh-chooser-button:disabled,.dsh-chooser-item:disabled{opacity:.5;cursor:default}
    .dsh-chooser-button:focus-visible,.dsh-chooser-input:focus-visible,.dsh-chooser-item:focus-visible{outline:2px solid var(--dsw-alias-label-primary);outline-offset:2px}
    .dsh-chooser-close{min-width:32px;font-size:18px;line-height:1}
    .dsh-chooser-input{flex:1;min-width:80px;width:100%}
    .dsh-chooser-footer{display:flex;justify-content:flex-end}
    .dsh-chooser-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:12px;overflow-wrap:anywhere}
    .dsh-chooser-path{font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
    .dsh-chooser-browser-list{display:grid;gap:2px;max-height:160px;overflow:auto;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px}
    .dsh-chooser-browser-list>.dsh-chooser-hint{padding:6px}
    .dsh-chooser-item{display:flex;align-items:center;gap:8px;min-width:0;width:100%;padding:6px 8px;border:0;border-radius:6px;background:transparent;text-align:start;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}
    .dsh-chooser-item span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  `

  function text(ctx) {
    const translate = ctx.locale.bind(NS)
    return key => {
      const value = translate(key)
      return value && value !== key ? value : labels.en[key] ?? key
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
        const entry = { ...definition }
        entries.set(entry.id, entry)
        refresh()
        return () => {
          if (entries.get(entry.id) !== entry) return
          entries.delete(entry.id)
          refresh()
        }
      },
      clear() {
        if (!entries.size) return
        entries.clear()
        refresh()
      },
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
      getSnapshot() { return snapshot },
    }
  }

  function Button({ children, className = '', ...props }) {
    return h('button', { type: 'button', ...props, className: `dsh-chooser-button ${className}` }, children)
  }

  function Icon({ kind, children }) {
    const paths = {
      local: 'M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
      wsl: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M7 9l3 3-3 3 M13 15h4',
      ssh: 'M4 4h16v6H4z M4 14h16v6H4z M8 7h.01 M8 17h.01 M12 7h5 M12 17h5',
    }
    const path = Object.hasOwn(paths, kind) ? paths[kind] : null
    return h('span', { 'aria-hidden': true, className: 'dsh-chooser-icon' }, path
      ? h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: path }))
      : children || '▰')
  }

  function dialogKeys(event, dialog, onCancel) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onCancel()
      return
    }
    if (event.key !== 'Tab') return
    const focusable = [...dialog.querySelectorAll('button, input, select, textarea, a[href], [tabindex]')]
      .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length)
    const first = focusable[0], last = focusable.at(-1), active = dialog.ownerDocument.activeElement
    if (!first) { event.preventDefault(); return }
    if (event.shiftKey && (active === first || active === dialog)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus() }
  }

  function Frame({ t, children, onCancel, legacy = false }) {
    const cardRef = React.useRef(null)
    React.useLayoutEffect(() => {
      const dialog = cardRef.current
      const document = dialog.ownerDocument
      const previous = document.activeElement
      const keepFocus = event => { if (!dialog.contains(event.target)) dialog.focus() }
      dialog.focus()
      document.addEventListener('focusin', keepFocus)
      return () => {
        document.removeEventListener('focusin', keepFocus)
        if (previous?.isConnected && (dialog.contains(document.activeElement) || document.activeElement === document.body)) previous.focus()
      }
    }, [])
    React.useEffect(() => {
      const dialog = cardRef.current
      const document = dialog.ownerDocument
      // Removing a focused input or folder row can put focus back on <body>.
      const capture = event => {
        if (dialog.contains(event.target) || !['Escape', 'Tab'].includes(event.key)) return
        dialog.focus()
        dialogKeys(event, dialog, onCancel)
      }
      document.addEventListener('keydown', capture, true)
      return () => document.removeEventListener('keydown', capture, true)
    }, [onCancel])
    return h(React.Fragment, null,
      h('style', null, styles),
      h('div', { className: 'dsh-chooser-root' },
        h('div', { className: 'dsh-chooser-mask', 'aria-hidden': true, onMouseDown: onCancel }),
        h('div', {
          className: 'dsh-chooser-card', role: 'dialog', 'aria-modal': true, 'aria-label': t('title'),
          tabIndex: -1, ref: cardRef, 'data-legacy': legacy ? '' : undefined,
          onKeyDown: event => dialogKeys(event, event.currentTarget, onCancel),
        }, children)))
  }

  function FolderBrowser({ t, list, create, onPicked, busy }) {
    const [listing, setListing] = React.useState(null)
    const [loading, setLoading] = React.useState(true)
    const [error, setError] = React.useState(null)
    const [editing, setEditing] = React.useState(false)
    const [draft, setDraft] = React.useState('')
    const [newName, setNewName] = React.useState(null)
    const active = React.useRef(null)
    const pathRef = React.useRef(null)
    const closeEditor = (event, close) => {
      if (event?.type === 'keydown') {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
      }
      pathRef.current?.focus()
      close()
    }
    const load = React.useCallback(async path => {
      active.current?.abort()
      const controller = new AbortController()
      active.current = controller
      setLoading(true)
      setError(null)
      try {
        const value = await list(path || undefined, controller.signal)
        if (!controller.signal.aborted) setListing(value)
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason))
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, [list])
    React.useEffect(() => { load(); return () => active.current?.abort() }, [load])
    const entries = listing?.entries ?? []
    const parent = listing?.crumbs?.at(-2)
    const navigate = path => {
      pathRef.current?.focus()
      load(path)
    }
    const submitPath = event => {
      event.preventDefault()
      if (!draft.trim()) return
      setEditing(false)
      navigate(draft.trim())
    }
    const createFolder = async event => {
      event.preventDefault()
      const name = (newName || '').trim()
      if (!name || !create || !listing || loading || busy) return
      active.current?.abort()
      const request = new AbortController()
      active.current = request
      setLoading(true)
      setError(null)
      try {
        const path = await create(listing.path, name)
        if (request.signal.aborted) return
        setNewName(null)
        await load(path)
      } catch (reason) {
        if (!request.signal.aborted) {
          setLoading(false)
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      }
    }
    return h(React.Fragment, null,
      editing ? h('form', { className: 'dsh-chooser-actions', onSubmit: submitPath },
        h('input', { className: 'dsh-chooser-input', value: draft, autoFocus: true, 'aria-label': t('edit'), onChange: event => setDraft(event.target.value), onKeyDown: event => closeEditor(event, () => setEditing(false)) }),
        h(Button, { type: 'submit', disabled: busy || loading || !draft.trim() }, t('go')),
        h(Button, { onClick: event => closeEditor(event, () => setEditing(false)) }, t('cancel')))
        : h('div', { className: 'dsh-chooser-actions' },
          parent && h(Button, { onClick: () => navigate(parent.path), disabled: busy || loading, title: parent.path }, `↑ ${parent.name}`),
          h(Button, { onClick: () => { setDraft(listing?.path ?? ''); setEditing(true) }, disabled: busy || loading }, t('edit'))),
      h('div', { ref: pathRef, tabIndex: -1, className: 'dsh-chooser-path', dir: 'auto' }, listing?.path || t('browse')),
      error && h('div', { className: 'dsh-chooser-error', role: 'alert' }, error),
      h('div', { className: 'dsh-chooser-browser-list', 'aria-busy': loading },
        loading && h('div', { className: 'dsh-chooser-hint', role: 'status' }, t('loading')),
        !loading && !error && listing && entries.length === 0 && h('div', { className: 'dsh-chooser-hint' }, t('empty')),
        !loading && entries.map(entry => h('button', { key: entry.path, type: 'button', className: 'dsh-chooser-item', onClick: () => navigate(entry.path), disabled: busy, title: entry.path },
          h('span', { 'aria-hidden': true }, '›'), h('span', null, entry.name)))),
      create && newName !== null && h('form', { className: 'dsh-chooser-actions', onSubmit: createFolder },
        h('input', { className: 'dsh-chooser-input', value: newName, autoFocus: true, 'aria-label': t('folderName'), placeholder: t('folderName'), onChange: event => setNewName(event.target.value), onKeyDown: event => closeEditor(event, () => setNewName(null)) }),
        h(Button, { type: 'submit', disabled: busy || loading || !newName.trim() }, t('create')),
        h(Button, { disabled: loading, onClick: event => closeEditor(event, () => setNewName(null)) }, t('cancel'))),
      h('div', { className: 'dsh-chooser-actions' },
        h(Button, { className: 'dsh-chooser-primary', onClick: () => onPicked(listing.path), disabled: busy || loading || !!error || !listing?.path }, t('open')),
        create && newName === null && h(Button, { onClick: () => setNewName(''), disabled: busy || loading || !!error || !listing }, t('newFolder'))))
  }

  function LocalProvider({ t, source, onPicked, busy }) {
    const picker = React.useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)
    const [browse, setBrowse] = React.useState(false)
    const [error, setError] = React.useState(null)
    const [nativeBusy, setNativeBusy] = React.useState(false)
    const pending = React.useRef(null)
    React.useEffect(() => () => pending.current?.abort(), [])
    const pickNative = async () => {
      if (!picker.pick || busy || pending.current) return
      const request = new AbortController()
      pending.current = request
      setNativeBusy(true)
      setError(null)
      try {
        const path = await picker.pick()
        if (!request.signal.aborted && path != null && source.getSnapshot().pick === picker.pick) onPicked(path)
      } catch (reason) {
        if (!request.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason))
      } finally {
        pending.current = null
        if (!request.signal.aborted) setNativeBusy(false)
      }
    }
    const showBrowser = picker.list && (browse || !picker.pick)
    return h('div', { className: 'dsh-chooser-local' },
      (picker.pick || (picker.list && !showBrowser)) && h('div', { className: 'dsh-chooser-actions' },
        picker.pick && h(Button, { onClick: pickNative, disabled: busy || nativeBusy }, t('native')),
        picker.list && !showBrowser && h(Button, { onClick: () => setBrowse(true), disabled: busy || nativeBusy }, t('browse'))),
      !picker.pick && !picker.list && h('p', { className: 'dsh-chooser-hint' }, t('unavailable')),
      nativeBusy && h('p', { className: 'dsh-chooser-hint', role: 'status' }, t('loading')),
      error && h('p', { className: 'dsh-chooser-error', role: 'alert' }, error),
      showBrowser && h(FolderBrowser, { t, list: picker.list, create: picker.create, onPicked, busy: busy || nativeBusy }))
  }

  function resolve(value) { return typeof value === 'function' ? value() : value }

  function ProviderTile({ id, item, t, callback, openLegacy }) {
    const title = resolve(item.label) || item.id
    const description = resolve(item.description)
    return h('section', { id, className: 'dsh-chooser-tile', 'aria-label': title, tabIndex: -1 },
      h('div', { className: 'dsh-chooser-tile-head' },
        h(Icon, { kind: item.id }, item.icon),
        h('div', null,
          h('h3', { className: 'dsh-chooser-tile-title' }, title),
          description && h('p', { className: 'dsh-chooser-description' }, description))),
      typeof item.renderInline === 'function'
        ? h(item.renderInline, callback)
        : h(Button, { disabled: callback.busy, onClick: () => openLegacy(item.id) }, t('continue')))
  }

  function Chooser({ service, t, provider, onPicked, onBack, onCancel, busy = false }) {
    const entries = React.useSyncExternalStore(service.subscribe, service.getSnapshot, service.getSnapshot)
    const instance = React.useId()
    const tileId = item => `${instance}-${item.id}`
    const [legacy, setLegacy] = React.useState(provider || '')
    const cancel = () => { if (!busy) onCancel?.() }
    const callback = { onPicked: path => onPicked?.(path), onCancel: cancel, busy }
    const current = entries.find(item => item.id === legacy && typeof item.renderInline !== 'function')
    if (current) {
      const back = () => { if (!busy) { setLegacy(''); onBack?.() } }
      const child = h(current.render, { ...callback, onBack: back })
      if (current.selfFramed || current.render.selfFramed) return child
      return h(Frame, { t, onCancel: cancel, legacy: true },
        h('div', { className: 'dsh-chooser-head' },
          h('h2', { className: 'dsh-chooser-title' }, resolve(current.label) || current.id),
          h(Button, { onClick: back, disabled: busy }, t('back'))), child)
    }
    return h(Frame, { t, onCancel: cancel },
      h('div', { className: 'dsh-chooser-head' },
        h('div', null,
          h('h2', { className: 'dsh-chooser-title' }, t('title')),
          h('p', { className: 'dsh-chooser-sub' }, t('choose'))),
        h(Button, { onClick: cancel, disabled: busy, className: 'dsh-chooser-close', 'aria-label': t('close') }, '×')),
      entries.length > 1 && h('div', { className: 'dsh-chooser-actions dsh-chooser-jump' }, entries.map(item => h(Button, {
        key: item.id, 'aria-controls': tileId(item), onClick: event => {
          const tile = event.currentTarget.ownerDocument.getElementById(tileId(item))
          tile?.focus({ preventScroll: true })
          tile?.scrollIntoView({ block: 'nearest' })
        },
      }, resolve(item.label) || item.id))),
      h('div', { className: 'dsh-chooser-tiles' }, entries.map(item => h(ProviderTile, { key: item.id, id: tileId(item), item, t, callback, openLegacy: setLegacy }))),
      (!entries.some(item => item.id === 'ssh') || !entries.some(item => item.id === 'wsl')) && h('p', { className: 'dsh-chooser-hint' }, t('moreTypes')),
      h('div', { className: 'dsh-chooser-footer' }, h(Button, { onClick: cancel, disabled: busy }, t('cancel'))))
  }

  function FlowOccupant({ service, ...owner }) {
    return service.render(owner)
  }

  function localDefinition(ctx, t) {
    const source = createLocalPicker(ctx, globalThis.__DSH_DIRECTORY_PICKER__)
    const render = props => h(LocalProvider, { ...props, t, source })
    return { id: 'local', label: () => t('local'), description: () => t('localDesc'), render, renderInline: render, order: 0 }
  }

  function makeService(ctx, t) {
    const store = registerStore()
    const service = {
      register: store.register,
      subscribe: store.subscribe,
      getSnapshot: store.getSnapshot,
      entries: store.getSnapshot,
      render({ open = true, ...props } = {}) { return open ? h(Chooser, { service, t, ...props }) : null },
      open(props = {}) { return service.render({ ...props, open: true }) },
      dispose: store.clear,
    }
    service.register(localDefinition(ctx, t))
    return service
  }

  function registerFlows(ctx, service) {
    for (const hole of ['conversation.hero.workspace.directoryFlow', 'sidebar.workspaces.directoryFlow', 'workspace.picker.directoryFlow']) {
      ctx.slots.inject(hole, () => ctx.slots.register({
        name: hole,
        id: '@muou000/dsh-workspace-chooser',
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
      ctx.effect(() => service.dispose, 'workspace chooser registry')
      registerFlows(ctx, service)
    },
  }
})(require)
  },
})
