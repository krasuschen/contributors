import { icon } from './icons.js'
import { languages } from './share.js'

const copy = {
  en: {
    plaza: 'Contributor Plaza', lookup: 'Look up a contribution',
    page: ['Page not found', 'Check the link, or head back to the Contributor Plaza.'],
    profile: ['Figure not found', 'Try another profile or browse the published figures in the Plaza.'],
    unavailable: ['Page temporarily unavailable', 'Try this page again in a moment, or head back to the Contributor Plaza.']
  },
  'zh-CN': {
    plaza: '贡献者广场', lookup: '查找首次贡献',
    page: ['找不到这个页面', '可以检查一下链接，也可以回到贡献者广场。'],
    profile: ['找不到这个小人', '可以试试其他个人主页，或去广场看看已发布的小人。'],
    unavailable: ['页面暂时打不开', '可以稍后再试，或先回到贡献者广场。']
  },
  ja: {
    plaza: 'コントリビューター広場', lookup: '最初の貢献を探す',
    page: ['ページが見つかりません', 'リンクをご確認いただくか、コントリビューター広場へお戻りください。'],
    profile: ['フィギュアが見つかりません', '別のプロフィールを開くか、広場で公開中のフィギュアを探せます。'],
    unavailable: ['一時的にページを開けません', '少し時間をおいて再度お試しいただくか、コントリビューター広場へお戻りください。']
  }
}

function languageFor(request, url) {
  const requested = url.searchParams.get('lang')
  if (languages.includes(requested)) return requested
  const matches = (request.headers.get('Accept-Language') || '').split(',').map(preference => {
    const [tag, ...parameters] = preference.toLowerCase().trim().split(';')
    const base = tag.split('-', 1)[0]
    const weight = parameters.map(parameter => parameter.trim()).find(parameter => parameter.startsWith('q='))
    return { language: base === 'zh' ? 'zh-CN' : base, weight: weight ? Number(weight.slice(2)) : 1 }
  }).filter(({ language, weight }) => languages.includes(language) && weight > 0 && weight <= 1)
  matches.sort((a, b) => b.weight - a.weight)
  return matches[0]?.language ?? 'en'
}

export function recoveryPage(request, url, { origin = url.origin, kind = 'page' } = {}) {
  const language = languageFor(request, url)
  const strings = copy[language]
  const [title, detail] = strings[kind] ?? strings.page
  const status = kind === 'unavailable' ? 503 : 404
  const hubOrigin = origin === url.origin ? '' : origin
  const hub = hubOrigin + '/' + (language === 'en' ? '' : `?lang=${language}`)
  const asset = path => `${hubOrigin}/brand/${path}`
  const body = `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${title} · Dify</title>
<link rel="icon" href="${asset('mark.svg')}" type="image/svg+xml">
<link rel="stylesheet" href="${asset('tokens.css')}"><link rel="stylesheet" href="${asset('profile.css')}">
</head>
<body>
<header class="profile-header"><div class="profile-shell header-inner">
  <a class="brand" href="${hub}"><img src="${asset('dify.svg')}" alt="Dify" width="48"><span>${strings.plaza}</span></a>
</div></header>
<main class="profile-shell recovery-layout">
  <div class="recovery-copy">
    <p class="recovery-code">${status}</p>
    <h1>${title}</h1>
    <p class="recovery-detail">${detail}</p>
    <div class="profile-actions">
      <a class="profile-action primary" href="${hub}#plaza">${strings.plaza}${icon('right', 17)}</a>
      <a class="profile-action secondary" href="${hub}#lookup">${strings.lookup}</a>
    </div>
  </div>
  <img class="recovery-art" src="${asset('studio-hero-640.webp')}" srcset="${asset('studio-hero-640.webp')} 640w, ${asset('studio-hero.webp')} 1120w" sizes="(max-width: 760px) calc(100vw - 32px), 52vw" width="640" height="514" alt="">
</main>
</body></html>`
  return new Response(request.method === 'HEAD' ? null : body, { status, headers: {
    'Cache-Control': 'no-store', 'Content-Type': 'text/html; charset=utf-8', 'Content-Language': language,
    'Vary': 'Accept-Language', 'X-Robots-Tag': 'noindex'
  } })
}
