import { contributionUrl } from './github.js'
import { icon } from './icons.js'
import { imageHeight, imageWidth, profileHost, profileUrl, publicImage, publicProfile, readIndex, validSlug } from './profiles.js'
import { recoveryPage } from './recovery-page.js'
import { languages, makeShareUrl, xIntent } from './share.js'
import { siteNavigation } from './site-navigation.js'

const copy = {
  en: {
    title: login => `@${login}’s Dify figure`, description: login => `See @${login}’s 3D figure and first public contribution to Dify.`,
    caption: login => `See ${login}’s Dify figure and first contribution to the project.`,
    plaza: 'Contributor Plaza', first: 'First contribution', contributor: 'Contributor', issue: 'Issue', pull: 'Pull request', commit: 'Commit',
    studio: 'Open in the 3D studio', github: 'GitHub profile', share: 'Share on X', image: 'Save image', view: 'View in 3D', language: 'Language',
    photo: 'Show image', close: 'Close 3D preview', loading: 'Loading 3D preview…', rotation: 'Rotate figure', left: 'Rotate left', right: 'Rotate right', webgl: 'Enable WebGL to view this figure in 3D.', skip: 'Skip to profile'
  },
  'zh-CN': {
    title: login => `@${login} 的 Dify 小人`, description: login => `看看 @${login} 的 3D 小人和第一次为 Dify 做出的公开贡献。`,
    caption: login => `来看看 ${login} 的 Dify 小人和首次贡献。`,
    plaza: '贡献者广场', first: '首次贡献', contributor: '贡献者', issue: '议题', pull: '拉取请求', commit: '提交',
    studio: '在捏人工作室打开', github: 'GitHub 主页', share: '分享到 X', image: '保存图片', view: '查看 3D 小人', language: '语言',
    photo: '显示图片', close: '关闭 3D 预览', loading: '正在加载 3D 预览…', rotation: '旋转小人', left: '向左转', right: '向右转', webgl: '请在浏览器中启用 WebGL，再查看 3D 小人。', skip: '跳到个人主页正文'
  },
  ja: {
    title: login => `@${login} の Dify フィギュア`, description: login => `@${login} の 3D フィギュアと、Dify への最初の公開コントリビューションを紹介します。`,
    caption: login => `Dify コントリビューター広場で、${login} さんのフィギュアと初めての貢献をチェック。`,
    plaza: 'コントリビューター広場', first: '最初の貢献', contributor: 'コントリビューター', issue: 'Issue', pull: 'プルリクエスト', commit: 'コミット',
    studio: '3D スタジオで開く', github: 'GitHub プロフィール', share: 'X でシェア', image: '画像を保存', view: '3D で見る', language: '言語',
    photo: '画像を表示', close: '3D 表示を閉じる', loading: '3D プレビューを読み込み中…', rotation: 'フィギュアの回転', left: '左に回転', right: '右に回転', webgl: '3D で見るには WebGL を有効にしてください。', skip: 'プロフィール本文へ移動'
  }
}
const labels = { en: 'English', 'zh-CN': '简体中文', ja: '日本語' }
const locale = { en: 'en_US', 'zh-CN': 'zh_CN', ja: 'ja_JP' }
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const html = value => String(value).replace(/[&<>"']/g, character => entities[character])
const headers = { 'Cache-Control': 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' }
const missing = request => new Response(request.method === 'HEAD' ? null : 'Not found', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } })

function response(request, data, type) {
  return new Response(request.method === 'HEAD' ? null : data, { headers: { ...headers, 'Content-Type': `${type}; charset=utf-8` } })
}

function page(request, env, origin, language, profile) {
  const { login, slug, figure, contribution, revision, updated_at: updatedAt } = profile
  const strings = copy[language]
  const title = strings.title(login)
  const description = strings.description(login)
  const href = lang => profileUrl(env, origin, slug, lang).href
  const canonical = href(language)
  const source = contributionUrl(contribution.repository, contribution)
  const imagePath = revision ? `/figures/${slug}/${revision}.jpg` : '/brand/share-preview.jpg'
  const image = new URL(imagePath, revision ? canonical : origin).href
  const studio = makeShareUrl(origin, figure, login, language).href
  const hub = new URL(request.url).origin === origin ? '' : origin
  const draft = new URL(studio).hash
  const studioLink = html(`${hub}/${draft}`)
  const share = revision
    ? `<a class="profile-action secondary" href="${html(xIntent(strings.caption(login), canonical))}" target="_blank" rel="noopener noreferrer">${icon('brandX', 15)}${strings.share}</a><a class="profile-action secondary" href="${html(imagePath)}" download="${html(`dify-${login}.jpg`)}">${icon('download', 17)}${strings.image}</a>`
    : `<a class="profile-action secondary" href="${html(`${hub}/?share=x${draft}`)}">${icon('brandX', 15)}${strings.share}</a>`
  const github = `https://github.com/${login}`
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(contribution.date))
  const ref = contribution.kind === 'commit' ? contribution.ref.slice(0, 7) : `#${contribution.ref}`
  const structured = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'ProfilePage', name: title, url: canonical, inLanguage: language,
    description, dateModified: new Date(`${updatedAt.replace(' ', 'T')}Z`).toISOString(),
    mainEntity: { '@type': 'Person', name: login, alternateName: `@${login}`, sameAs: github, ...(revision ? { image } : {}) },
    subjectOf: { '@type': 'CreativeWork', name: contribution.title, url: source, dateCreated: contribution.date }
  }).replaceAll('<', '\\u003c')
  return response(request, `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${html(title)}</title><meta name="description" content="${html(description)}">
<link rel="canonical" href="${html(canonical)}">
${[...languages, 'x-default'].map(lang => `<link rel="alternate" hreflang="${lang}" href="${html(href(lang === 'x-default' ? 'en' : lang))}">`).join('\n')}
<meta property="og:type" content="profile"><meta property="og:site_name" content="Dify Contributor Plaza">
<meta property="og:locale" content="${locale[language]}"><meta property="og:title" content="${html(title)}">
<meta property="og:description" content="${html(description)}"><meta property="og:url" content="${html(canonical)}">
<meta property="og:image" content="${html(image)}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="${imageWidth}"><meta property="og:image:height" content="${imageHeight}"><meta property="og:image:alt" content="${html(title)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${html(title)}"><meta name="twitter:description" content="${html(description)}"><meta name="twitter:image" content="${html(image)}"><meta name="twitter:image:alt" content="${html(title)}">
<link rel="icon" href="${hub}/brand/mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="${hub}/brand/tokens.css"><link rel="stylesheet" href="${hub}/brand/profile.css"><link rel="stylesheet" href="${hub}/brand/site-navigation.css">
<script type="module" src="${hub}/assets/profile-viewer.js" crossorigin></script>
<script type="application/ld+json">${structured}</script>
</head>
<body>
<a class="profile-skip" href="#profile-content">${strings.skip}</a>
<header class="profile-header">
  <div class="profile-shell header-inner">
    <a class="brand" href="${hub}/?lang=${language}"><img src="${hub}/brand/dify.svg" alt="Dify" width="51"><span>${strings.plaza}</span></a>
    ${siteNavigation({ language, url: new URL(request.url), hubUrl: new URL('/', origin) })}
    <nav class="profile-languages" aria-label="${strings.language}">${languages.map(lang => `<a lang="${lang}" href="${html(href(lang))}"${lang === language ? ' aria-current="page"' : ''}>${labels[lang]}</a>`).join(' ')}</nav>
  </div>
</header>
<main class="profile-shell profile-layout" id="profile-content" tabindex="-1">
  <div class="profile-identity">
    <h1${login.length > 22 ? ' class="long-handle"' : ''}>${html(title)}</h1>
    <div class="profile-meta">
      ${contribution.number ? `<p class="number">${strings.contributor} #${new Intl.NumberFormat(language).format(contribution.number)}</p>` : ''}
      <a class="profile-github" href="${html(github)}">${icon('github', 17)}${strings.github}</a>
    </div>
  </div>
  <figure class="profile-figure">
    <div class="figure-viewport" id="figure-preview" data-figure="${html(draft)}">
      ${revision ? `<img src="${html(imagePath)}" alt="${html(title)}" width="${imageWidth}" height="${imageHeight}" fetchpriority="high">` : ''}
      <div class="figure-placeholder"${revision ? ' hidden' : ''}><a class="profile-action secondary" href="${studioLink}">${strings.studio}${icon('right', 17)}</a></div>
      <div class="view-controls" data-view-controls role="group" aria-label="${strings.rotation}" hidden>
        <button type="button" aria-label="${strings.left}" title="${strings.left}" data-turn="-1">${icon('left', 19)}</button>
        <button type="button" aria-label="${strings.right}" title="${strings.right}" data-turn="1">${icon('right', 19)}</button>
      </div>
    </div>
    <p class="view-status" data-view-status="${strings.webgl}" role="status"></p>
    <figcaption class="profile-actions figure-actions">
      <button class="profile-action figure-toggle" type="button" aria-controls="figure-preview" data-open-view data-photo-label="${strings.photo}" data-close-label="${strings.close}" data-loading-label="${strings.loading}" hidden>${strings.view}</button>
      <div class="profile-actions figure-share">${share}</div>
    </figcaption>
  </figure>
  <div class="profile-details">
    <section class="contribution" aria-labelledby="first">
      <h2 id="first">${strings.first}</h2>
      <p class="record-type"><span>${html(contribution.repository)}</span><span class="record-ref">${strings[contribution.kind]} <code>${html(ref)}</code></span></p>
      <a class="record-title" href="${html(source)}"><span>${html(contribution.title)}</span>${icon('right', 18)}</a>
      <time datetime="${html(contribution.date)}">${html(date)}</time>
    </section>
    <div class="profile-actions"><a class="profile-action primary" href="${studioLink}">${strings.studio}${icon('right', 17)}</a></div>
  </div>
</main>
</body></html>`, 'text/html')
}

async function sitemap(request, env, url, origin) {
  const [{ results: profiles }, { results: legacy }] = await Promise.all([
    env.DB.prepare('SELECT slug, updated_at FROM contributor_profiles ORDER BY slug').all(),
    env.DB.prepare('SELECT login, published_at AS updated_at FROM public_claims WHERE NOT EXISTS (SELECT 1 FROM contributor_profiles WHERE login = public_claims.login OR slug = public_claims.login)').all()
  ])
  const index = legacy.length ? await readIndex(env, url) : null
  const entries = legacy.filter(({ login }) => index && Object.hasOwn(index.contributors, login.toLowerCase()))
    .map(row => ({ ...row, slug: row.login.toLowerCase() }))
  const locations = [...profiles, ...entries].map(row => `<url><loc>${html(profileUrl(env, origin, row.slug).href)}</loc><lastmod>${html(row.updated_at.slice(0, 10))}</lastmod></url>`)
  return response(request, `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/</loc></url>${locations.join('')}</urlset>`, 'application/xml')
}

export async function profilePage(request, env, url) {
  const host = profileHost(env)
  const subdomain = host && url.hostname.endsWith(`.${host}`) ? url.hostname.slice(0, -host.length - 1) : ''
  const origin = subdomain ? `https://${host}` : url.origin
  const language = languages.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'en'
  if (!subdomain && !/^\/(?:figures(?:\/|$)|robots\.txt$|sitemap\.xml$)/.test(url.pathname)) return null
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  if (url.pathname === '/robots.txt') return response(request, `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`, 'text/plain')
  if (url.pathname === '/sitemap.xml' && !subdomain) return sitemap(request, env, url, origin)
  const image = url.pathname.match(/^\/figures\/([a-z0-9-]+)\/([a-f0-9-]{36})\.jpg$/)
  if (image && (!subdomain || subdomain === image[1]) && validSlug(image[1])) return publicImage(request, env, image[1], image[2])
  const documentPath = !url.pathname.startsWith('/api/') && !/\.[^/]+\/?$/.test(url.pathname)
  const notFound = () => documentPath ? recoveryPage(request, url, { origin, kind: 'profile' }) : missing(request)
  const slug = (subdomain && url.pathname === '/' ? subdomain : !subdomain && url.pathname.match(/^\/figures\/([a-z0-9-]+)\/?$/i)?.[1]) || ''
  if (!validSlug(slug.toLowerCase())) return notFound()
  const profile = await publicProfile(env, url, slug.toLowerCase())
  if (!profile) return notFound()
  const canonical = profileUrl(env, origin, profile.slug, language)
  if (url.origin !== canonical.origin || url.pathname !== canonical.pathname) return Response.redirect(canonical, 308)
  return page(request, env, origin, language, profile)
}
