import { icon } from './icons.js'
import { messages } from './locale.js'
import { languagePicker, rememberLanguage } from './language-picker.js'
import { graduationLanguage, viewStrings as view } from './graduation-language.js'
import { sceneMessages } from './graduation-scene-messages.js'
import { houseMessages } from './graduation-house-messages.js'
import { siteNavigation } from './site-navigation.js'

const home = import.meta.env.BASE_URL + '?lang=' + graduationLanguage
const site = messages[graduationLanguage]
const scene = sceneMessages[graduationLanguage]
const house = houseMessages[graduationLanguage]
document.documentElement.lang = graduationLanguage

const tabs = [
  ['community', 'people', view.community], ['premiere', 'history', scene.timeline], ['relay', 'compare', scene.comparePhotos], ['aquarium', 'waves', scene.aquarium]
].map(([key, glyph, label], index) =>
  `<button type="button" role="tab" id="${key}-tab" data-view="${key}" aria-controls="${key}-view" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}">${icon(glyph, 18)}<span>${label}</span></button>`
).join('')

document.querySelector('#app').innerHTML = `
  <a class="skip-link" href="#main">${site.skip}</a>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="${home}"><img src="${import.meta.env.BASE_URL}brand/dify.svg" alt="Dify"><span>${site.brand}</span></a>
      ${siteNavigation({ language: graduationLanguage, releaseUrl: location.href, legacyPhoto: history.state?.graduationPhotoView })}
      ${languagePicker()}
    </div>
  </header>
  <main class="page graduation" id="main" tabindex="-1">
    <header class="graduation-hero">
      <div class="graduation-edition-heading">
        <h1><span id="heading-fallback">${site.releasesNav}</span><span id="heading-release" hidden>Dify <em id="release-version"></em></span></h1>
        <div class="graduation-meta">
          <span id="release-date" hidden>${icon('calendar', 16)}<time></time></span>
          <span id="release-commits" hidden></span>
        </div>
      </div>
      <div class="graduation-actions">
        <div class="graduation-edition" id="release-picker">
          <label for="release">${view.version}</label>
          <div class="graduation-version-controls">
            <span class="languages"><select id="release" disabled></select><i aria-hidden="true"></i></span>
            <button type="button" class="soft edition-step" id="release-newer" aria-label="${view.newer}" title="${view.newer}" disabled>${icon('left', 18)}</button>
            <button type="button" class="soft edition-step" id="release-older" aria-label="${view.older}" title="${view.older}" disabled>${icon('right', 18)}</button>
          </div>
        </div>
        <div class="graduation-sources">
          <a id="release-link" class="soft" hidden>${view.notes}${icon('external', 15)}</a>
          <button type="button" class="soft" id="open-house" disabled>${icon('pull', 17)}${scene.house}</button>
        </div>
      </div>
    </header>
    <div class="graduation-state" id="release-state" hidden>
      <span class="graduation-state-mark" aria-hidden="true"></span>
      <p id="status" role="status" aria-atomic="true"></p>
      <button class="soft" type="button" id="release-retry" hidden></button>
    </div>
    <div id="photo-panel" hidden>
      <div id="scene-tabs" class="graduation-tabs" role="tablist" aria-label="${view.views}">${tabs}</div>
      <section role="tabpanel" id="community-view" aria-labelledby="community-tab" tabindex="0" class="graduation-grid">
        <figure class="graduation-stage">
          <div class="graduation-stage-tools">
            <div id="scene-modes" class="graduation-modes" role="group" aria-label="${view.modes}">
              <button type="button" data-mode="plaza" aria-controls="wander-view" aria-pressed="true">${icon('house', 16)}${view.plaza}</button>
              <button type="button" data-mode="photo" aria-controls="photo-view" aria-pressed="false">${icon('image', 16)}${scene.classPhoto}</button>
            </div>
            <div class="graduation-stage-actions">
              <button type="button" class="soft" id="toggle-walk" disabled>
                <span id="walk-pause">${icon('pause', 16)}<span>${scene.pause}</span></span>
                <span id="walk-resume" hidden>${icon('play', 16)}<span>${scene.resume}</span></span>
              </button>
              <button type="button" class="soft" id="download" aria-label="${view.download}" disabled hidden>${icon('download', 16)}<span class="download-label">${view.download}</span><span class="download-format" aria-hidden="true">PNG</span></button>
            </div>
          </div>
          <div class="graduation-visual-state" id="stage-state" hidden>
            ${icon('image', 32)}<p id="stage-message" role="status" aria-atomic="true"></p>
            <button id="stage-retry" class="soft" type="button" hidden>${scene.retry}</button>
          </div>
          <div id="wander-view">
            <canvas id="wander-stage" width="1200" height="700" aria-label="${view.plazaCanvas}">${view.plazaCanvas}</canvas>
            <button type="button" class="plaza-delivery" id="plaza-delivery" aria-haspopup="dialog" hidden>
              ${icon('pull', 20)}
              <span class="plaza-delivery-copy">
                <span class="plaza-delivery-meta">${scene.delivered}<span id="delivery-author"></span> · <time id="delivery-time"></time></span>
                <strong id="delivery-pr"></strong>
              </span>
              ${icon('right', 16)}
            </button>
          </div>
          <div id="photo-view" hidden>
            <div class="photo-pr-stage">
              <canvas id="stage" width="1800" height="1040" tabindex="-1" aria-label="${view.photoCanvas}">${view.photoCanvas}</canvas>
              <section id="photo-pr-popover" class="photo-pr-popover" role="dialog" aria-labelledby="photo-pr-author" hidden>
                <header class="photo-pr-heading">
                  <strong id="photo-pr-author"></strong>
                  <button type="button" class="soft" id="photo-pr-close" aria-label="${house.close}">${icon('close', 17)}</button>
                </header>
                <div class="photo-pr-scroll" id="photo-pr-scroll">
                  <button type="button" class="photo-pr-first" id="photo-pr-first" aria-haspopup="dialog" aria-controls="graduation-roundtable">
                    <span class="photo-pr-label">${icon('pull', 16)}${scene.photoFirstPR}</span>
                    <strong id="photo-pr-number"></strong><span id="photo-pr-title"></span>
                    <span class="sr-only">${house.roundtable}</span>
                  </button>
                  <div id="photo-pr-later" hidden>
                    <p id="photo-pr-later-label"></p>
                    <ol id="photo-pr-others" aria-labelledby="photo-pr-later-label"></ol>
                  </div>
                </div>
              </section>
            </div>
            <button type="button" class="plaza-delivery photo-pr-summary" id="photo-pr-summary" aria-haspopup="dialog" aria-controls="photo-pr-popover" hidden>
              ${icon('pull', 21)}
              <span class="plaza-delivery-copy">
                <span class="plaza-delivery-meta" id="photo-pr-summary-author"></span>
                <strong id="photo-pr-summary-title"></strong>
              </span>
              <span class="house-record-number" id="photo-pr-summary-more" hidden></span>
              ${icon('right', 16)}
            </button>
          </div>
          <figcaption class="graduation-caption" id="scene-hint" hidden></figcaption>
        </figure>
        <aside id="roster-panel" class="graduation-roster" aria-labelledby="roster-title" hidden>
          <div class="graduation-roster-heading"><h2 id="roster-title">${view.roster}</h2><span id="total"></span></div>
          <div class="graduation-selection" aria-live="polite" hidden>
            <canvas class="portrait" width="144" height="168" aria-hidden="true"></canvas>
            <div><strong id="name"></strong><p class="result-meta" id="position"></p><a class="text-link" id="commit">${view.commit}</a></div>
          </div>
          <label class="roster-filter">
            ${icon('search', 17)}
            <input id="search" type="search" disabled aria-label="${view.search}" placeholder="${view.search}" aria-controls="list" autocomplete="off" autocapitalize="none" spellcheck="false">
          </label>
          <p id="roster-results" class="sr-only" role="status"></p>
          <div class="graduation-roster-columns" id="roster-columns"><span>${view.rank}</span><span>${view.commits}</span></div>
          <div id="list" role="group" aria-label="${view.rosterLabel}"></div>
        </aside>
      </section>
      <section role="tabpanel" id="premiere-view" class="graduation-stage graduation-story" aria-labelledby="premiere-tab" tabindex="0" hidden>
        <div data-story></div>
      </section>
      <section role="tabpanel" id="relay-view" class="graduation-stage graduation-story" aria-labelledby="relay-tab" tabindex="0" hidden>
        <div data-story></div>
      </section>
      <section role="tabpanel" id="aquarium-view" class="graduation-grid" aria-labelledby="aquarium-tab" tabindex="0" hidden>
        <figure class="graduation-stage">
          <div class="graduation-stage-tools">
            <div class="graduation-stage-actions">
              <button type="button" class="soft" id="aquarium-toggle-walk" disabled>
                <span id="aquarium-walk-pause">${icon('pause', 16)}<span>${scene.pause}</span></span>
                <span id="aquarium-walk-resume" hidden>${icon('play', 16)}<span>${scene.resume}</span></span>
              </button>
            </div>
          </div>
          <div data-story></div>
          <figcaption class="graduation-caption">${scene.aquariumHint}</figcaption>
        </figure>
      </section>
    </div>
    <div class="graduation-documentation">
      <details id="release-credit" hidden>
        <summary>${view.seating}</summary>
        <p class="lookup-help" id="method"></p>
        <p class="lookup-help">${view.attribution}</p>
      </details>
      <details id="release-prs" hidden>
        <summary id="release-pr-count"></summary>
        <p class="lookup-help" id="release-pr-links"></p>
      </details>
      <a class="text-link" id="compare" hidden></a>
      <a class="text-link" id="release-archive" href="https://github.com/${__SOURCE_REPOSITORY__}/releases">${view.archive}</a>
    </div>
  </main>`

const languageField = document.querySelector('#language')
languageField.value = graduationLanguage
languageField.setAttribute('aria-label', site.language)
languageField.addEventListener('change', () => {
  const url = new URL(location.href)
  url.searchParams.set('lang', languageField.value)
  rememberLanguage(languageField.value)
  location.replace(url)
})
