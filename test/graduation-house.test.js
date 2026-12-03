import assert from 'node:assert/strict'
import test from 'node:test'
import { createGraduationHouse } from '../src/graduation-house.js'

function setup(t) {
  let dialog, listener, retries = 0, closes = 0
  const reviews = []
  class Element extends EventTarget {
    constructor(type) {
      super()
      this.tagName = type.toUpperCase()
      this.dataset = {}
      this.children = []
      this.attributes = {}
      this.value = ''
      this.isConnected = true
    }
    append(...elements) { this.children.push(...elements) }
    replaceChildren(...elements) { this.children = elements }
    contains(element) {
      return this.children.some(child => child === element || (child instanceof Element && child.contains(element)))
    }
    setAttribute(name, value) { this.attributes[name] = value }
    removeAttribute(name) { delete this[name] }
    insertAdjacentHTML() {}
    focus() { doc.activeElement = this }
    showModal() { this.open = true }
    close() { this.open = false; this.dispatchEvent(new Event('close')) }
  }
  const field = new Element('label'), search = new Element('input'), retry = new Element('button')
  const list = new Element('ol'), status = new Element('p'), note = new Element('a')
  list.querySelector = selector => {
    if (selector === 'button[data-number]') return list.children[0]?.children[0]
    const number = selector.match(/BUTTON\[data-number="(\d+)"\]/)?.[1]
    return list.children.map(row => row.children[0]).find(button => button.dataset.number === number)
  }
  const clear = new Element('button'), showAll = new Element('button')
  field.querySelector = selector => selector === 'input' ? search : clear
  status.parentElement = new Element('div')
  const controls = { '.house-search': field, '#house-status': status, '.house-retry': retry, '.house-note-source': note, '.house-all': showAll, '.house-more': new Element('button'),
    '#house-records': list, '#house-release': new Element('p'), '.share-close': new Element('button') }
  const doc = { body: new Element('body'), createElement(type) {
    const el = new Element(type)
    if (type === 'dialog') { dialog = el; el.querySelector = selector => controls[selector] }
    return el
  } }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: doc })
  t.after(() => previous ? Object.defineProperty(globalThis, 'document', previous) : delete globalThis.document)

  let state = { status: 'loading', records: [] }
  const feed = { subscribe(fn) { listener = fn; fn(state); return () => { listener = undefined } }, retry() { retries++ } }
  const trigger = new Element('button'), noteButton = new Element('button')
  const house = createGraduationHouse(trigger, 'zh-CN', feed, (record, opener) => reviews.push({ record, opener }), () => { closes++ })
  house.setRelease({ repository: 'org/app', tag: '1.0.0' })
  return { house, dialog, reviews, trigger, noteButton, list, status, search, doc, retry, note, showAll,
    update(status, records = []) { state = { status, records }; listener?.(state) },
    get retries() { return retries }, get closes() { return closes } }
}
const pr = number => ({ number, title: 'Fix release', author: 'dev', mergedAt: '2025-01-01', url: 'https://github.com/org/app/pull/' + number })

test('PR deep links wait for an exact verified merge; PR titles open the roundtable and GitHub is a secondary link', t => {
  const f = setup(t)
  f.house.openForPR(14, f.noteButton)
  f.update('pending', [pr(140)])
  assert.equal(f.search.value, '#14')
  assert.equal(f.list.children.length, 0)
  assert.equal(f.reviews.length, 0)
  f.update('error')
  assert.equal(f.retry.hidden, false)
  f.retry.dispatchEvent(new Event('click'))
  assert.equal(f.retries, 1)
  f.update('pending', [pr(14), pr(140)])
  const button = f.list.children[0].children[0]
  assert.equal(button.tagName, 'BUTTON')
  assert.equal(button.attributes['aria-controls'], 'graduation-roundtable')
  assert.equal(f.reviews[0].record.number, 14)
  assert.equal(f.reviews[0].opener, button)
  button.focus()
  f.update('ready', [pr(140), pr(14)])
  assert.equal(f.reviews.length, 1)
  const [primary, external] = f.list.children[0].children
  assert.equal(f.doc.activeElement, primary)
  assert.equal(external.tagName, 'A')
  assert.equal(external.textContent, '查看 GitHub 原文')
  assert.equal(external.href, pr(14).url)
  primary.dispatchEvent(new Event('click'))
  assert.equal(f.reviews[1].opener, primary)
  f.dialog.close()
  assert.equal(f.doc.activeElement, f.noteButton)
  assert.equal(f.closes, 1)
})

test('an unverified note retains its explicit original and edits or release changes cancel a pending roundtable', t => {
  const f = setup(t)
  f.house.openForPR(14, f.noteButton, pr(14).url)
  f.update('ready', [pr(140)])
  assert.match(f.status.textContent, /#14/)
  assert.equal(f.note.href, pr(14).url)
  assert.equal(f.note.hidden, false)
  f.house.openForPR(15, f.noteButton, 'https://other.invalid/source')
  assert.equal(f.note.hidden, true)
  f.search.value = '#14'
  f.search.dispatchEvent(new Event('input'))
  f.update('pending', [pr(14), pr(140), pr(15)])
  assert.equal(f.list.children.length, 2)
  assert.equal(f.reviews.length, 0)
  assert.equal(f.closes, 1)
  f.house.openForPR(88, f.noteButton)
  f.house.setRelease({ repository: 'org/app', tag: '2.0.0' })
  assert.equal(f.dialog.open, false)
  assert.equal(f.closes, 1)
  f.update('ready', [pr(88)])
  f.house.open()
  assert.equal(f.reviews.length, 0)
})

test('timeline chapters use the same PR browser and can expand to the full release', t => {
  const f = setup(t)
  f.update('ready', [pr(18), pr(17), pr(16)])
  f.house.open(f.noteButton, [18, 16])
  assert.equal(f.list.children.length, 2)
  assert.equal(f.showAll.hidden, false)
  f.search.value = '#17'
  f.search.dispatchEvent(new Event('input'))
  assert.equal(f.list.children.length, 0)
  f.showAll.dispatchEvent(new Event('click'))
  assert.equal(f.list.children.length, 1)
  assert.equal(f.list.children[0].children[0].dataset.number, '17')
  assert.equal(f.showAll.hidden, true)
  assert.equal(f.doc.activeElement, f.search)
})
