export function keepDialogFocus(dialog) {
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return
    const controls = [...dialog.querySelectorAll('button:enabled, input:enabled, select:enabled, a[href]')]
      .filter(control => control.getClientRects().length)
    const first = controls[0]
    const last = controls.at(-1)
    const boundary = event.shiftKey ? first : last
    if (!boundary || document.activeElement !== boundary) return
    event.preventDefault()
    const next = event.shiftKey ? last : first
    next.focus()
  })
}
