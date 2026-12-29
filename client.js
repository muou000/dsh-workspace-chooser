window.__ModuleLoader__.load({
  id: '@muou000/dsh-workspace-chooser',
  factory(require) {
    function createLocalPicker(ctx, desktop) {
  const { uiWorkspace, modules, remoteAccess } = ctx
  const list = (path, signal) => uiWorkspace.listDirectory(path, signal)
  const create = (path, name) => uiWorkspace.createDirectory(path, name)
  const grants = new Set()
  const listeners = new Set()
  let snapshot = {}

  function refresh() {
    const plugins = modules.manifest.plugins
    const native = grants.has('pick') && plugins.some(row => row.id === '@deepseek-ai/dsh-client-ui-directory-picker-native')
    const browse = grants.has('list') && plugins.some(row => row.id === '@deepseek-ai/dsh-client-ui-directory-picker-browse')
    // A pending dialog belongs to one uninterrupted picker lifetime.
    const pick = native ? snapshot.pick ?? (typeof desktop?.pick === 'function'
      ? () => desktop.pick() : () => uiWorkspace.pickDirectory()) : undefined
    const next = {
      pick,
      list: browse ? list : undefined,
      create: browse && grants.has('createDirectory') ? create : undefined,
    }
    if (next.pick === snapshot.pick && next.list === snapshot.list && next.create === snapshot.create) return
    snapshot = next
    for (const listener of [...listeners]) listener()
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
    function createDirectoryBrowser(list, publish, onBusyChange) {
  let state = { listing: null, editor: null, draft: '', error: null, creating: false }
  let active

  function update(change) {
    const wasCreating = state.creating
    state = { ...state, ...change }
    publish(state)
    if (wasCreating !== state.creating) onBusyChange?.(state.creating)
  }

  function begin(creating) {
    active?.abort()
    active = new AbortController()
    update({ creating, loading: true, error: null, retryPath: undefined })
    return active.signal
  }

  function cancel() {
    if (state.creating) return
    active?.abort()
    update({ editor: null, draft: '', error: null, loading: false })
  }

  async function load(path) {
    if (state.creating) return
    const signal = begin(false)
    try {
      const listing = await list(path, signal)
      if (!signal.aborted) update({ listing, loading: false, editor: null, draft: '' })
    } catch (reason) {
      if (!signal.aborted) update({ loading: false, retryPath: path, error: message(reason) })
    }
  }

  function message(reason) {
    return reason instanceof Error ? reason.message : String(reason)
  }

  async function submit(create) {
    const value = state.draft.trim()
    if (!value || state.loading) return
    if (state.editor === 'path') return load(value)
    if (state.editor !== 'create' || !state.listing || !create) return

    // Creation cannot be cancelled by the host. Lock navigation only for
    // the write; the subsequent directory scan is separately abortable.
    const signal = begin(true)
    let path
    try {
      path = await create(state.listing.path, value)
    } catch (reason) {
      if (!signal.aborted) update({ creating: false, loading: false, error: message(reason) })
      return
    }
    if (signal.aborted) return
    update({ creating: false, editor: null, draft: '' })
    await load(path)
  }

  return {
    load, submit, cancel,
    edit(editor) {
      if (state.loading || state.editor) return
      update({ editor, draft: editor === 'path' ? state.listing?.path ?? '' : '', error: null })
    },
    change(draft) { if (!state.loading) update({ draft, error: null }) },
    dispose() {
      if (active?.signal.aborted) return
      active?.abort()
      if (state.creating) onBusyChange?.(false)
    },
  }
}
    return (function createChooserClient(require) {
  const React = require('react')
  const h = React.createElement
  const NS = 'dshWorkspaceChooser'
  const labels = {
    zh: {
      title: '添加工作区', choose: '选择文件夹所在的位置。', local: '本地文件夹', localDesc: 'DSH 主机上的目录',
      native: '选择文件夹…', browse: '浏览文件夹', back: '返回', cancel: '取消', close: '关闭',
      picking: '正在等待系统文件夹选择器…', adding: '正在添加工作区…', nativeError: '无法打开系统文件夹选择器。请重试。',
      open: '选择此文件夹', loading: '加载中…', empty: '没有子文件夹', edit: '输入路径', go: '前往',
      newFolder: '新建文件夹', create: '创建', folderName: '文件夹名称', unavailable: '此环境未启用本地文件夹选择器。',
      creating: '正在创建文件夹…', retry: '重试', truncated: '文件夹过多，仅显示部分结果。',
    },
    en: {
      title: 'Add workspace', choose: 'Choose where your folder is located.', local: 'Local folder', localDesc: 'A folder on the DSH host',
      native: 'Choose folder…', browse: 'Browse folders', back: 'Back', cancel: 'Cancel', close: 'Close',
      picking: 'Waiting for the system folder picker…', adding: 'Adding workspace…', nativeError: 'Could not open the system folder picker. Try again.',
      open: 'Select this folder', loading: 'Loading…', empty: 'No subfolders', edit: 'Enter path', go: 'Go',
      newFolder: 'New folder', create: 'Create', folderName: 'Folder name', unavailable: 'Local folder selection is unavailable here.',
      creating: 'Creating folder…', retry: 'Retry', truncated: 'Only the first folders are shown.',
    },
  }

  const styles = `
    .dsh-chooser-root{position:fixed;inset:var(--dsh-frame-overlay-top,0px) 0 0;z-index:1000;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;padding:20px;pointer-events:auto}
    .dsh-chooser-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1)}
    .dsh-chooser-card{position:relative;display:flex;flex-direction:column;gap:20px;box-sizing:border-box;width:min(100%,720px);max-height:100%;min-height:0;overflow:auto;padding:clamp(16px,4vw,28px);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-panel,16px);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-prominent);font:inherit}
    .dsh-chooser-card:focus,.dsh-chooser-title:focus{outline:none}
    .dsh-chooser-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
    .dsh-chooser-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .dsh-chooser-title{margin:0;font-size:20px;line-height:1.4;font-weight:650}
    .dsh-chooser-sub,.dsh-chooser-hint,.dsh-chooser-description{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55}
    .dsh-chooser-sub{font-size:13px;margin-top:4px}
    .dsh-chooser-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
    .dsh-chooser-tiles:has(> :only-child){grid-template-columns:minmax(0,1fr)}
    .dsh-chooser-tiles:has(> :nth-child(2):last-child){grid-template-columns:repeat(2,minmax(0,1fr))}
    .dsh-chooser-tile{display:grid;grid-template-columns:minmax(0,1fr) auto;justify-items:start;align-items:center;align-content:start;gap:12px 8px;min-width:0;padding:15px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);background:var(--dsw-alias-bg-layer-2);color:inherit;text-align:start;font:inherit;cursor:pointer}
    .dsh-chooser-tile:hover:not(:disabled):not([aria-disabled=true]){border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-interactive-bg-hover)}
    .dsh-chooser-tile:disabled,.dsh-chooser-tile[aria-disabled=true]{cursor:default;opacity:.55}
    .dsh-chooser-tile-copy{grid-column:1/-1;display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}
    .dsh-chooser-tile-title{font-size:14px;line-height:1.4;font-weight:650}
    .dsh-chooser-icon{display:grid;place-items:center;width:36px;height:36px;border-radius:var(--dsw-radius-md,8px);background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-state-business-primary)}
    .dsh-chooser-arrow{color:var(--dsw-alias-label-secondary);flex:none}
    .dsh-chooser-tile>.dsh-chooser-arrow{grid-column:2;grid-row:1}
    @media(max-width:640px){
      .dsh-chooser-tiles,.dsh-chooser-tiles:has(> :nth-child(2):last-child){grid-template-columns:minmax(0,1fr)}
      .dsh-chooser-tile{grid-template-columns:auto minmax(0,1fr) auto;gap:11px;padding:12px}
      .dsh-chooser-tile-copy{grid-column:2}
      .dsh-chooser-tile>.dsh-chooser-arrow{grid-column:3}
    }
    .dsh-chooser-local{min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
    .dsh-chooser-button,.dsh-chooser-input{box-sizing:border-box;min-height:32px;padding:5px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
    .dsh-chooser-button{cursor:pointer;max-width:100%;overflow-wrap:anywhere}
    .dsh-chooser-button:not(.dsh-chooser-primary):hover:not(:disabled),.dsh-chooser-item:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
    .dsh-chooser-button.dsh-chooser-primary{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-2)}
    .dsh-chooser-button.dsh-chooser-primary:hover:not(:disabled){opacity:.85}
    .dsh-chooser-button:disabled,.dsh-chooser-item:disabled{opacity:.5;cursor:default}
    .dsh-chooser-button:focus-visible,.dsh-chooser-input:focus-visible,.dsh-chooser-item:focus-visible,.dsh-chooser-tile:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
    .dsh-chooser-nav,.dsh-chooser-close{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:32px;border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}
    .dsh-chooser-nav{padding-inline:6px;margin:0 0 8px -6px}
    .dsh-chooser-close{width:32px;padding:0;flex:none}
    .dsh-chooser-input{flex:1;min-width:80px;width:100%}
    .dsh-chooser-status{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px}
    .dsh-chooser-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:13px;overflow-wrap:anywhere}
    .dsh-chooser-path{font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
    .dsh-chooser-browser-list{display:grid;gap:2px;max-height:160px;overflow:auto;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px}
    .dsh-chooser-browser-list>.dsh-chooser-hint{padding:6px}
    .dsh-chooser-item{display:flex;align-items:center;gap:8px;min-width:0;width:100%;padding:6px 8px;border:0;border-radius:6px;background:transparent;text-align:start;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}
    .dsh-chooser-item span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  `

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

  function NavigationIcon({ kind }) {
    const paths = { next: 'm9 6 6 6-6 6', back: 'M19 12H5m7-7-7 7 7 7', close: 'm6 6 12 12M18 6 6 18' }
    return h('svg', { className: kind === 'next' ? 'dsh-chooser-arrow' : undefined, width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: paths[kind] }))
  }

  function dialogKeys(event, dialog, onCancel) {
    if (event.defaultPrevented || event.isComposing || event.nativeEvent?.isComposing) return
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
    const beforeFirst = active === dialog || (dialog.contains(active) && (active.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)
    if (event.shiftKey && (active === first || beforeFirst)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus() }
  }

  function Frame({ children, onCancel, titleId, focusId }) {
    const cardRef = React.useRef(null)
    React.useLayoutEffect(() => {
      const dialog = cardRef.current
      const document = dialog.ownerDocument
      const opener = document.activeElement
      const keepFocus = event => { if (!dialog.contains(event.target)) dialog.focus() }
      document.addEventListener('focusin', keepFocus)
      return () => {
        document.removeEventListener('focusin', keepFocus)
        if (opener?.isConnected && (dialog.contains(document.activeElement) || document.activeElement === document.body)) opener.focus()
      }
    }, [])
    React.useLayoutEffect(() => {
      const dialog = cardRef.current
      const target = dialog.ownerDocument.getElementById(focusId)
      dialog.scrollTop = 0
      if (target && !target.disabled) target.focus({ preventScroll: true })
      else dialog.focus({ preventScroll: true })
    }, [focusId])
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
          className: 'dsh-chooser-card', role: 'dialog', 'aria-modal': true, 'aria-labelledby': titleId,
          tabIndex: -1, ref: cardRef,
          onKeyDown: event => dialogKeys(event, event.currentTarget, onCancel),
        }, children)))
  }

  function FolderBrowser({ t, list, create, onPicked, onBusyChange, busy }) {
    const [view, setView] = React.useState({ loading: true })
    const browser = React.useMemo(() => createDirectoryBrowser(list, setView, onBusyChange), [list, onBusyChange])
    React.useLayoutEffect(() => {
      void browser.load()
      return browser.dispose
    }, [browser])
    const { listing, editor, draft, loading, creating, error, retryPath } = view
    const newFolder = editor === 'create'
    React.useLayoutEffect(() => {
      if (newFolder && !create && !creating) browser.cancel()
    }, [browser, newFolder, create, creating])

    const pathRef = React.useRef(null)
    const entries = listing?.entries ?? []
    const parent = listing?.crumbs?.at(-2)
    const disabled = busy || loading || !!editor
    const navigate = path => {
      if (disabled) return
      pathRef.current?.focus()
      void browser.load(path)
    }
    const closeEditor = () => {
      if (busy || creating) return
      pathRef.current?.focus()
      browser.cancel()
    }
    const submit = event => {
      event.preventDefault()
      if (busy || loading || !draft.trim()) return
      pathRef.current?.focus()
      void browser.submit(create)
    }
    const onKeyDown = event => {
      if (!editor || event.key !== 'Escape' || event.nativeEvent.isComposing) return
      event.preventDefault()
      event.stopPropagation()
      closeEditor()
    }
    return h('div', { className: 'dsh-chooser-local', onKeyDown },
      h('div', { ref: pathRef, tabIndex: -1, className: 'dsh-chooser-path', dir: 'auto' }, listing?.path || t('browse')),
      editor ? h('form', { className: 'dsh-chooser-actions', onSubmit: submit },
        h('input', {
          className: 'dsh-chooser-input', value: draft, autoFocus: true, disabled: busy || loading,
          'aria-label': t(newFolder ? 'folderName' : 'edit'), placeholder: t(newFolder ? 'folderName' : 'edit'),
          onChange: event => browser.change(event.target.value),
        }),
        h(Button, { type: 'submit', disabled: busy || loading || !draft.trim() }, t(newFolder ? 'create' : 'go')),
        h(Button, { disabled: busy || creating, onClick: closeEditor }, t('cancel')))
        : h('div', { className: 'dsh-chooser-actions' },
          parent && h(Button, { onClick: () => navigate(parent.path), disabled: busy || loading, title: parent.path }, `↑ ${parent.name}`),
          h(Button, { onClick: () => browser.edit('path'), disabled }, t('edit')),
          create && h(Button, { onClick: () => browser.edit('create'), disabled: disabled || !listing }, t('newFolder')),
          h(Button, { className: 'dsh-chooser-primary', onClick: () => onPicked(listing.path), disabled: disabled || !listing?.path || !!error }, t('open'))),
      error && h('div', { className: 'dsh-chooser-actions' },
        h('span', { className: 'dsh-chooser-error', role: 'alert' }, error),
        !editor && h(Button, { onClick: () => navigate(retryPath), disabled }, t('retry')),
        !editor && listing && h(Button, { onClick: closeEditor, disabled }, t('cancel'))),
      !loading && listing?.truncated && h('div', { className: 'dsh-chooser-hint', role: 'status' }, t('truncated')),
      h('div', { className: 'dsh-chooser-browser-list', 'aria-busy': loading },
        loading && h('div', { className: 'dsh-chooser-hint', role: 'status' }, t(creating ? 'creating' : 'loading')),
        !loading && !error && listing && entries.length === 0 && h('div', { className: 'dsh-chooser-hint' }, t('empty')),
        !loading && entries.map(entry => h('button', { key: entry.path, type: 'button', className: 'dsh-chooser-item', onClick: () => navigate(entry.path), disabled, title: entry.path },
          h('span', { 'aria-hidden': true }, '›'), h('span', null, entry.name)))))
  }

  function LocalProvider({ t, source, onPicked, onPickNative, onBusyChange, busy }) {
    const picker = React.useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)
    if (picker.list) return h(FolderBrowser, { t, list: picker.list, create: picker.create, onPicked, onBusyChange, busy })
    if (picker.pick) return h('div', null, h(Button, { disabled: busy, onClick: onPickNative }, t('native')))
    return h('p', { className: 'dsh-chooser-hint' }, t('unavailable'))
  }

  function resolve(value) { return typeof value === 'function' ? value() : value }

  function ProviderTile({ id, item, disabled, waiting, onClick, unavailable }) {
    const title = resolve(item.label) || item.id
    const description = unavailable || resolve(item.description)
    return h('button', {
      id, type: 'button', className: 'dsh-chooser-tile', disabled: disabled || !!unavailable, 'aria-disabled': waiting || undefined,
      'aria-labelledby': `${id}-title`, 'aria-describedby': description ? `${id}-desc` : undefined, onClick,
    },
    h(Icon, { kind: item.id }, item.icon),
    h('span', { className: 'dsh-chooser-tile-copy' },
      h('span', { id: `${id}-title`, className: 'dsh-chooser-tile-title' }, title),
      description && h('span', { id: `${id}-desc`, className: 'dsh-chooser-description' }, description)),
    !unavailable && h(NavigationIcon, { kind: 'next' }))
  }

  function Chooser({ service, t, provider, onPicked, onBack, onCancel, busy = false, localOnly = false }) {
    const all = React.useSyncExternalStore(service.subscribe, service.getSnapshot, service.getSnapshot)
    // Editing an environment adds a directory, not another workspace.
    const entries = localOnly ? all.filter(item => item.id === 'local') : all
    const instance = React.useId()
    const tileId = id => `${instance}-tile-${id}`
    // A replacement with the same id must not reopen an unmounted provider.
    const [selected, setSelected] = React.useState(() => entries.find(item => item.id === provider))
    const [waiting, setWaiting] = React.useState(false)
    const [busyProvider, setBusyProvider] = React.useState(null)
    const [error, setError] = React.useState(null)
    const returnTo = React.useRef('')
    const pending = React.useRef(null)
    const owner = React.useRef(null)
    const current = entries.includes(selected) ? selected : undefined
    React.useLayoutEffect(() => {
      owner.current = { provider: current, onPicked }
      return () => { owner.current = null }
    }, [current, onPicked])
    React.useLayoutEffect(() => () => pending.current?.abort(), [])

    const titleId = current ? `${instance}-provider-${current.id}-heading` : `${instance}-heading`
    const navigationBusy = busy || waiting || (!!current && busyProvider === current)
    const onBusyChange = React.useCallback(value => {
      setBusyProvider(previous => value ? current : previous === current ? null : previous)
    }, [current])
    const cancel = () => { if (!navigationBusy && !pending.current) onCancel?.() }
    const back = () => {
      if (navigationBusy || pending.current) return
      returnTo.current = current.id
      setError(null)
      setSelected(null)
      onBack?.()
    }
    const callback = {
      onPicked(path) {
        if (owner.current?.provider === current && service.getSnapshot().includes(current)) owner.current.onPicked?.(path)
      },
      onBack: back, onCancel: cancel, onBusyChange, busy: busy || waiting,
    }
    async function select(item) {
      if (busy || pending.current) return
      setError(null)
      const pick = item.getNativePicker?.()
      if (!pick) {
        setSelected(item)
        return
      }
      const request = new AbortController()
      const isCurrent = () => !request.signal.aborted && service.getSnapshot().includes(item) && item.getNativePicker() === pick
      pending.current = request
      setWaiting(true)
      try {
        // Invoke the desktop bridge from the click itself, without another confirmation.
        const path = await pick()
        if (path != null && isCurrent()) owner.current?.onPicked?.(path)
      } catch (reason) {
        if (isCurrent()) setError(reason instanceof Error ? reason.message : String(reason))
      } finally {
        pending.current = null
        if (!request.signal.aborted) setWaiting(false)
      }
    }

    const renderInline = current?.renderInline
    if (current && !renderInline && (current.selfFramed || current.render.selfFramed)) return h(current.render, callback)
    const title = current ? resolve(current.label) || current.id : t('title')
    const description = current ? resolve(current.pageDescription) : t('choose')
    const focusId = !current && entries.some(item => item.id === returnTo.current) && !busy ? tileId(returnTo.current) : titleId
    return h(Frame, { onCancel: cancel, titleId, focusId },
      h('header', { className: 'dsh-chooser-head' },
        h('div', null,
          current && h(Button, { onClick: back, disabled: navigationBusy, className: 'dsh-chooser-nav' }, h(NavigationIcon, { kind: 'back' }), t('back')),
          h('h2', { id: titleId, tabIndex: -1, className: 'dsh-chooser-title' }, title),
          description && h('p', { className: 'dsh-chooser-sub' }, description)),
        h(Button, { onClick: cancel, disabled: navigationBusy, className: 'dsh-chooser-close', 'aria-label': t('close') }, h(NavigationIcon, { kind: 'close' }))),
      current
        ? h(renderInline || current.render, {
          ...callback, key: current.id, dedicated: !!renderInline,
          onPickNative: current.getNativePicker ? () => { void select(current) } : undefined,
        })
        : h('div', { className: 'dsh-chooser-tiles', 'aria-busy': waiting }, entries.map(item => h(item.renderTile || ProviderTile, {
          key: item.id, id: tileId(item.id), item, disabled: busy, waiting, onClick: () => { void select(item) },
        }))),
      (waiting || busy) && h('p', { className: 'dsh-chooser-status', role: 'status' }, t(busy ? 'adding' : 'picking')),
      error !== null && h('p', { className: 'dsh-chooser-error', role: 'alert' }, t('nativeError'), error && ` ${error}`))
  }

  function FlowOccupant({ service, ...owner }) {
    return service.render(owner)
  }

  function localDefinition(ctx, t) {
    const source = createLocalPicker(ctx, globalThis.__DSH_DIRECTORY_PICKER__)
    const render = props => h(LocalProvider, { ...props, t, source })
    function LocalTile(props) {
      const picker = React.useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)
      return h(ProviderTile, { ...props, unavailable: !picker.pick && !picker.list && t('unavailable') })
    }
    return {
      id: 'local', label: () => t('local'), description: () => t('localDesc'), order: 0,
      render, renderInline: render, renderTile: LocalTile, getNativePicker: () => source.getSnapshot().pick,
    }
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
    for (const hole of ['conversation.hero.workspace.directoryFlow', 'sidebar.workspaces.directoryFlow', 'workspace.picker.directoryFlow', 'workspace.dialogs.directoryFlow']) {
      ctx.slots.inject(hole, () => ctx.slots.register({
        name: hole,
        id: '@muou000/dsh-workspace-chooser',
        priority: -20,
        inject: () => ({ service, localOnly: hole === 'workspace.dialogs.directoryFlow' }),
      }, FlowOccupant))
    }
  }

  return {
    inject: ['locale', 'uiWorkspace', 'slots', 'modules', 'remoteAccess'],
    makeService,
    apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, labels), 'workspace chooser dictionaries')
      const t = ctx.locale.bind(NS)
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
