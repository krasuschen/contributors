import { houseMessages } from './graduation-house-messages.js'
import { sceneMessages } from './graduation-scene-messages.js'

export function createPhotoPRPopover({ language, onReview }) {
  const get = id => document.getElementById(id)
  const panel = get('photo-pr-popover'), first = get('photo-pr-first'), others = get('photo-pr-others')
  const copy = sceneMessages[language], house = houseMessages[language]
  let records, author, opener

  function hide(restoreFocus = false) {
    panel.hidden = true
    if (restoreFocus) opener?.focus()
    records = author = opener = undefined
  }

  function show(login, next, anchor, trigger) {
    if (!next.length || !anchor) return hide()
    const switching = panel.hidden || author !== login
    if (trigger) opener = trigger
    panel.dataset.side = anchor.y > 0.5 ? 'above' : 'below'
    panel.style.setProperty('--pr-x', anchor.x * 100 + 'cqw')
    panel.style.setProperty('--pr-y', anchor.y * 100 + '%')
    if (switching || records !== next) {
      const focused = panel.contains(document.activeElement) && document.activeElement.dataset.number
      author = login
      records = next
      const [lead, ...later] = records
      get('photo-pr-author').textContent = '@' + login
      get('photo-pr-number').textContent = '#' + lead.number
      get('photo-pr-title').textContent = lead.title
      first.dataset.number = String(lead.number)
      const items = later.map((pr, i) => {
        const item = document.createElement('li')
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'house-record'
        button.dataset.number = String(pr.number)
        button.setAttribute('aria-haspopup', 'dialog')
        button.setAttribute('aria-controls', 'graduation-roundtable')
        button.title = house.roundtable
        const number = document.createElement('span')
        number.className = 'house-record-number'
        number.textContent = '#' + pr.number
        button.append(number, pr.title)
        item.style.setProperty('--pr-delay', Math.min(i, 3) * 30 + 'ms')
        item.append(button)
        return item
      })
      others.replaceChildren(...items)
      get('photo-pr-later-label').textContent = copy.photoLaterPRs(later.length)
      get('photo-pr-later').hidden = !later.length
      panel.hidden = false
      if (switching) {
        get('photo-pr-scroll').scrollTop = 0
        first.focus({ preventScroll: true })
        panel.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
      } else if (focused) {
        panel.querySelector(`button[data-number="${focused}"]`)?.focus({ preventScroll: true })
      }
    }
  }

  get('photo-pr-close').addEventListener('click', () => hide(true))
  panel.addEventListener('click', event => {
    const button = event.target.closest('button[data-number]')
    const record = button && records?.find(pr => pr.number === Number(button.dataset.number))
    if (record) onReview(record, button)
  })
  document.addEventListener('keydown', event => {
    if (panel.hidden || event.key !== 'Escape' || event.defaultPrevented || event.target.closest?.('dialog[open]')) return
    event.preventDefault()
    hide(true)
  })
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !panel.contains(event.target) && !event.target.closest?.('dialog[open]')) hide()
  })
  return { show, hide, get isOpen() { return !panel.hidden } }
}
