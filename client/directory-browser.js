// Only an acknowledged listing can be selected or used as a parent.
export function createDirectoryBrowser(list, publish, onBusyChange) {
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
