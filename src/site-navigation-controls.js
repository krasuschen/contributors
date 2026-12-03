export function bindSiteNavigation(nav, onReleaseNavigation) {
  const menu = nav.querySelector('.release-navigation')
  const toggle = menu.querySelector('summary')

  function closeAndFocus() {
    menu.open = false
    toggle.focus({ preventScroll: true })
  }

  menu.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !menu.open) return
    event.preventDefault()
    closeAndFocus()
  })
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false
  })
  document.addEventListener('click', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false
  })
  if (!onReleaseNavigation) return
  menu.addEventListener('click', event => {
    const link = event.target.closest('a[data-destination]')
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const url = new URL(link.href)
    if (url.origin !== location.origin || url.pathname !== location.pathname) return
    event.preventDefault()
    closeAndFocus()
    onReleaseNavigation(url, toggle)
  })
}
