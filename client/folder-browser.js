// A small directory browser shared by chooser providers.
// It renders inside the chooser frame and owns only directory navigation state.
export function createFolderBrowser(require) {
  const React = require('react')
  const h = React.createElement

  function FolderBrowser({
    title = '',
    hint = '',
    browse,
    create,
    initialPath = '',
    onPicked,
    onBack,
    onCancel,
    busy = false,
  }) {
    const [path, setPath] = React.useState(initialPath || '')
    const [listing, setListing] = React.useState(null)
    const [loading, setLoading] = React.useState(false)
    const [error, setError] = React.useState(null)
    const [editing, setEditing] = React.useState(false)
    const [draft, setDraft] = React.useState(initialPath || '')
    const [newName, setNewName] = React.useState(null)
    const request = React.useRef(null)

    const load = React.useCallback((nextPath) => {
      if (!browse?.list) return
      request.current?.abort()
      const controller = new AbortController()
      request.current = controller
      setLoading(true)
      setError(null)
      Promise.resolve(browse.list(nextPath || undefined, controller.signal)).then((value) => {
        if (controller.signal.aborted) return
        setListing(value && typeof value === 'object' ? value : null)
        setPath(value?.path ?? nextPath ?? '')
        setDraft(value?.path ?? nextPath ?? '')
        setLoading(false)
      }, (reason) => {
        if (controller.signal.aborted) return
        setLoading(false)
        setError(reason instanceof Error ? reason.message : String(reason))
      })
    }, [browse])

    React.useEffect(() => {
      load(initialPath || undefined)
      return () => request.current?.abort()
    }, [load, initialPath])

    const choose = () => {
      if (!listing || loading || busy) return
      onPicked(listing.path ?? path)
    }
    const submitPath = () => {
      const next = draft.trim()
      setEditing(false)
      if (next) load(next)
    }
    const makeFolder = () => {
      const name = (newName ?? '').trim()
      if (!name || !create || !listing || loading || busy) return
      setLoading(true)
      setError(null)
      Promise.resolve(create(listing.path ?? path, name)).then((next) => {
        setNewName(null)
        if (!next) return
        load(next)
      }, (reason) => {
        setLoading(false)
        setError(reason instanceof Error ? reason.message : String(reason))
      })
    }
    const entries = Array.isArray(listing?.entries) ? listing.entries : []
    const crumbs = Array.isArray(listing?.crumbs) && listing.crumbs.length > 0
      ? listing.crumbs : [{ name: path || '/', path: path || '/' }]

    return h(React.Fragment, null,
      h('style', null, `.dsh-chooser-browser{display:flex;flex-direction:column;min-height:0;gap:10px}.dsh-chooser-browser-head{display:flex;align-items:center;gap:8px}.dsh-chooser-browser-title{margin:0;flex:1;font-size:15px;font-weight:600}.dsh-chooser-browser-path{display:flex;gap:4px;align-items:center;overflow:auto;padding:4px 0}.dsh-chooser-browser-path button{border:0;background:none;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:2px 4px;white-space:nowrap}.dsh-chooser-browser-path button:last-child{color:var(--dsw-alias-label-primary)}.dsh-chooser-browser-list{display:flex;flex-direction:column;min-height:140px;max-height:340px;overflow:auto;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;padding:4px}.dsh-chooser-browser-row{display:flex;align-items:center;gap:8px;border:0;background:transparent;color:var(--dsw-alias-label-primary);text-align:left;border-radius:6px;padding:8px;cursor:pointer}.dsh-chooser-browser-row:hover{background:var(--dsw-alias-interactive-bg-hover)}.dsh-chooser-browser-status{padding:10px;color:var(--dsw-alias-label-secondary);font-size:13px}.dsh-chooser-browser-foot{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.dsh-chooser-browser-spacer{flex:1}.dsh-chooser-browser-error{color:var(--dsw-alias-state-error-primary);font-size:12px;overflow-wrap:anywhere}.dsh-chooser-browser-input{min-width:0;flex:1;height:32px;padding:4px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}`),
      h('div', { className: 'dsh-chooser-browser' },
        h('div', { className: 'dsh-chooser-browser-head' },
          h('button', { type: 'button', className: 'dsh-chooser-button', onClick: onBack, disabled: busy || loading, 'aria-label': 'Back' }, '‹'),
          h('h2', { className: 'dsh-chooser-browser-title' }, title),
          h('button', { type: 'button', className: 'dsh-chooser-button', onClick: onCancel, disabled: busy || loading, 'aria-label': 'Close' }, '×')),
        hint && h('p', { className: 'dsh-chooser-hint' }, hint),
        editing
          ? h('form', { className: 'dsh-chooser-browser-path', onSubmit: event => { event.preventDefault(); submitPath() } },
            h('input', { className: 'dsh-chooser-browser-input', value: draft, autoFocus: true, onChange: event => setDraft(event.target.value), onKeyDown: event => { if (event.key === 'Escape') setEditing(false) } }),
            h('button', { type: 'submit', className: 'dsh-chooser-button', disabled: busy || loading }, 'Go'))
          : h('div', { className: 'dsh-chooser-browser-path' }, crumbs.map((crumb, index) => h(React.Fragment, { key: `${crumb.path}-${index}` },
            index > 0 && h('span', { 'aria-hidden': true }, '›'),
            h('button', { type: 'button', onClick: () => load(crumb.path), disabled: busy || loading }, crumb.name)))),
        error && h('div', { className: 'dsh-chooser-browser-error', role: 'alert' }, error),
        h('div', { className: 'dsh-chooser-browser-list', role: 'list', 'aria-busy': loading },
          loading && h('div', { className: 'dsh-chooser-browser-status', role: 'status' }, 'Loading…'),
          !loading && entries.length === 0 && h('div', { className: 'dsh-chooser-browser-status' }, 'No subfolders'),
          !loading && entries.map(entry => h('button', {
            key: entry.path, type: 'button', className: 'dsh-chooser-browser-row', disabled: busy,
            onClick: () => load(entry.path), title: entry.path,
          }, h('span', { 'aria-hidden': true }, '▰'), h('span', null, entry.name)))),
        h('div', { className: 'dsh-chooser-browser-foot' },
          h('button', { type: 'button', className: 'dsh-chooser-button', onClick: () => { setDraft(path); setEditing(true) }, disabled: busy || loading }, 'Edit path'),
          create && (newName === null
            ? h('button', { type: 'button', className: 'dsh-chooser-button', onClick: () => setNewName(''), disabled: busy || loading }, 'New folder')
            : h('form', { onSubmit: event => { event.preventDefault(); makeFolder() } },
              h('input', { className: 'dsh-chooser-browser-input', value: newName, autoFocus: true, onChange: event => setNewName(event.target.value), 'aria-label': 'Folder name' }),
              h('button', { type: 'submit', className: 'dsh-chooser-button', disabled: busy || loading || !newName.trim() }, 'Create'))),
          h('span', { className: 'dsh-chooser-browser-spacer' }),
          h('button', { type: 'button', className: 'dsh-chooser-button', onClick: onCancel, disabled: busy || loading }, 'Cancel'),
          h('button', { type: 'button', className: 'dsh-chooser-button dsh-chooser-primary', onClick: choose, disabled: busy || loading || !listing }, 'Open'))))
  }

  return FolderBrowser
}

export function createFolderBrowserForReact(require) {
  return createFolderBrowser(require)
}
