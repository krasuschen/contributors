import { houseMessages } from './graduation-house-messages.js'
import { sceneMessages } from './graduation-scene-messages.js'

export function createPhotoPRPopover({ language, onReview }) {
  const get = id => document.getElementById(id)
  const panel = get('photo-pr-popover'), list = get('photo-pr-records'), close = get('photo-pr-close')
  const copy = sceneMessages[language], house = houseMessages[language]
  let author, records, opener

  function hide(restoreFocus = false) {
    panel.dataset.open = 'false'
    panel.setAttribute('role', 'region')
    close.hidden = true
    if (restoreFocus) opener?.focus()
    opener = undefined
  }

  function update(login, next) {
    if (!next?.length) {
      hide()
      panel.hidden = true
      if (records) list.replaceChildren()
      records = author = undefined
      return
    }
    if (author === login && records === next) return
    if (author !== login) {
      hide()
      list.scrollTop = 0
    }
    author = login
    records = next
    get('photo-pr-author').textContent = copy.photoPRSummary(login, next.length)
    const focused = list.contains(document.activeElement) && document.activeElement.dataset.number
    const buttons = next.map(pr => {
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
      button.addEventListener('click', () => onReview(pr, button))
      return button
    })
    list.replaceChildren(...buttons)
    panel.hidden = false
    if (focused) (buttons.find(button => button.dataset.number === focused) ?? buttons[0]).focus({ preventScroll: true })
  }

  function show(anchor, trigger) {
    if (!records?.length || !anchor) return
    opener = trigger
    panel.dataset.side = anchor.y > 0.5 ? 'above' : 'below'
    panel.style.setProperty('--pr-x', anchor.x * 100 + 'cqw')
    panel.style.setProperty('--pr-y', anchor.y * 100 + '%')
    panel.dataset.open = 'true'
    panel.setAttribute('role', 'dialog')
    close.hidden = false
    list.scrollTop = 0
    list.firstElementChild.focus({ preventScroll: true })
    panel.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }

  close.addEventListener('click', () => hide(true))
  document.addEventListener('keydown', event => {
    if (!opener || event.key !== 'Escape' || event.defaultPrevented || event.target.closest?.('dialog[open]')) return
    event.preventDefault()
    hide(true)
  })
  document.addEventListener('pointerdown', event => {
    if (opener && !panel.contains(event.target) && !event.target.closest?.('dialog[open]')) hide()
  })
  return { show, update, hide }
}
