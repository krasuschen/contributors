import { icon } from './icons.js'
import { languages } from './share.js'

const names = { en: 'English', 'zh-CN': '简体中文', ja: '日本語' }
const preferenceKey = 'dify-plaza-language'

export function languagePicker() {
  return `<label class="languages">${icon('globe', 17)}<select id="language" data-label="language">
    ${languages.map(code => `<option value="${code}" lang="${code}">${names[code]}</option>`).join('')}
  </select><i aria-hidden="true"></i></label>`
}

export function pageLanguage(url, fallback) {
  const requested = url.searchParams.get('lang')
  if (languages.includes(requested)) return requested
  try {
    const saved = localStorage.getItem(preferenceKey)
    if (languages.includes(saved)) return saved
  } catch { /* Storage can be disabled. The URL still carries the language. */ }
  return fallback
}

export function rememberLanguage(language) {
  try { localStorage.setItem(preferenceKey, language) } catch { /* URL navigation still works. */ }
}
