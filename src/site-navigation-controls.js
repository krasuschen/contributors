export function bindSiteNavigation(nav) {
  const menu = nav.querySelector('.release-navigation')
  const toggle = menu.querySelector('summary')

  function close() {
    menu.open = false
    toggle.focus({ preventScroll: true })
  }

  menu.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !menu.open) return
    event.preventDefault()
    close()
  })
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false
  })
  document.addEventListener('click', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false
  })

  return { close, toggle }
}
