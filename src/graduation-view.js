import { icon } from './icons.js'
import { messages } from './locale.js'
import { languagePicker, rememberLanguage } from './language-picker.js'
import { graduationLanguage, viewStrings as view } from './graduation-language.js'
import { sceneMessages } from './graduation-scene-messages.js'

const home = import.meta.env.BASE_URL + '?lang=' + graduationLanguage
const site = messages[graduationLanguage]
const scene = sceneMessages[graduationLanguage]
document.documentElement.lang = graduationLanguage
document.title = 'Dify · ' + site.classPhoto

document.querySelector('#app').innerHTML = `
  <a class="skip-link" href="#main">${site.skip}</a>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="${home}"><img src="${import.meta.env.BASE_URL}brand/dify.svg" alt="Dify"><span>${site.brand}</span></a>
      <nav aria-label="${site.nav}">
        <a href="${home}#studio">${site.studioNav}</a>
        <a href="${home}#plaza">${site.plazaNav}</a>
        <a href="graduation.html?lang=${graduationLanguage}" aria-current="page">${site.classPhoto}</a>
      </nav>
      ${languagePicker()}
    </div>
  </header>
  <main class="page graduation" id="main" tabindex="-1">
    <div class="workbench-header graduation-toolbar">
      <div class="section-heading">
        <h1>${site.classPhoto}</h1>
        <p id="summary"></p>
      </div>
      <div class="studio-buttons">
        <label class="result-meta" for="release">${view.releases}</label>
        <span class="languages">
          ${icon('globe', 17)}
          <select id="release" disabled></select><i aria-hidden="true"></i>
        </span>
        <button class="primary" type="button" id="download" disabled>${icon('download', 17)}${view.download}</button>
      </div>
    </div>
    <p class="lookup-help" id="status" role="status"></p>
    <div id="photo-panel" class="studio-grid graduation-grid" hidden>
      <figure class="graduation-photo">
        <div class="workbench-header graduation-scene-tools">
          <div id="scene-tabs" class="picker-tabs" role="tablist" aria-label="${view.views}">
            <button type="button" class="picker-tab" role="tab" data-scene="plaza" id="wander-tab" aria-controls="wander-view" aria-selected="true">${view.plaza}</button>
            <button type="button" class="picker-tab" role="tab" data-scene="photo" id="photo-tab" aria-controls="photo-view" aria-selected="false" tabindex="-1">${view.photo}</button>
            <button type="button" class="picker-tab" role="tab" data-scene="premiere" id="premiere-tab" aria-controls="premiere-view" aria-selected="false" tabindex="-1">${scene.premiere}</button>
            <button type="button" class="picker-tab" role="tab" data-scene="relay" id="relay-tab" aria-controls="relay-view" aria-selected="false" tabindex="-1">${scene.relay}</button>
          </div>
          <button type="button" class="soft" id="open-house" disabled>${icon('house', 17)}${view.reviewPicker}</button>
        </div>
        <div role="tabpanel" id="wander-view" aria-labelledby="wander-tab">
          <canvas id="wander-stage" width="1200" height="700" aria-label="${view.plazaCanvas}">${view.plazaCanvas}</canvas>
        </div>
        <div role="tabpanel" id="photo-view" aria-labelledby="photo-tab" hidden>
          <canvas id="stage" width="1800" height="1040" aria-label="${view.photoCanvas}">${view.photoCanvas}</canvas>
        </div>
        <div role="tabpanel" id="premiere-view" aria-labelledby="premiere-tab" hidden></div>
        <div role="tabpanel" id="relay-view" aria-labelledby="relay-tab" hidden></div>
        <figcaption class="graduation-caption">
          <span id="scene-hint" class="lookup-help">${scene.plazaHint}</span>
          <button type="button" class="text-button" id="toggle-walk" disabled>${scene.pause}</button>
        </figcaption>
      </figure>
      <aside class="workbench graduation-roster" aria-labelledby="roster-title">
        <div class="workbench-header">
          <h2 id="roster-title">${view.roster}</h2><span id="total" class="result-meta"></span>
        </div>
        <div class="graduation-selection" aria-live="polite" hidden>
          <canvas class="portrait" width="144" height="168" aria-hidden="true"></canvas>
          <div><strong id="name"></strong><p class="result-meta" id="position"></p><a class="text-link" id="commit">${view.commit}</a></div>
        </div>
        <label class="handle-field">
          <span aria-hidden="true">@</span>
          <input id="search" type="search" disabled aria-label="${view.search}" placeholder="${view.search}" autocomplete="off">
        </label>
        <div class="workbench-header result-meta"><span>${view.rank}</span><span>${view.commits}</span></div>
        <div id="list" role="group" aria-label="${view.rosterLabel}"></div>
      </aside>
    </div>
    <div id="release-notes" class="hero-links" hidden>
      <details>
        <summary>${view.seating}</summary>
        <p class="lookup-help" id="method"></p>
        <p class="lookup-help">${view.attribution}</p>
      </details>
      <details id="release-prs" hidden>
        <summary id="release-pr-count"></summary>
        <p class="lookup-help" id="release-pr-links"></p>
      </details>
      <a class="text-link" id="compare">${view.compare}</a>
      <a class="text-link" id="release-link">${view.notes}</a>
    </div>
  </main>`

const languageField = document.querySelector('#language')
languageField.value = graduationLanguage
languageField.setAttribute('aria-label', site.language)
languageField.addEventListener('change', () => {
  const url = new URL(location.href)
  url.searchParams.set('lang', languageField.value)
  rememberLanguage(languageField.value)
  history.replaceState(history.state, '', url)
  location.reload()
})
