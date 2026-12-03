import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { initial } from '../src/selection.js'
import { makeShareUrl } from '../src/share.js'
import worker from '../src/worker.js'

const origin = 'https://contributor.langgenius.app'

function assertShare(markup, profileUrl, caption) {
  const link = markup.match(/<a\b[^>]*href="([^"]+)" target="_blank" rel="noopener noreferrer">/)
  assert.ok(link)
  const composer = new URL(link[1].replaceAll('&amp;', '&'))
  assert.equal(composer.protocol, 'https:')
  assert.equal(composer.pathname, '/intent/tweet')
  assert.equal(composer.searchParams.get('url'), profileUrl)
  assert.equal(composer.searchParams.get('text'), caption)
}

function assertImageCard(markup, imageUrl) {
  assert.ok(markup.includes('<meta name="twitter:card" content="summary_large_image">'))
  assert.ok(markup.includes(`<meta name="twitter:image" content="${imageUrl}">`))
  assert.ok(markup.includes(`<meta property="og:image" content="${imageUrl}">`))
  assert.ok(markup.includes('<meta property="og:image:width" content="1200">'))
  assert.ok(markup.includes('<meta property="og:image:height" content="630">'))
}

test('a verified contributor can publish and update a crawlable profile at one permanent address', async t => {
  const database = new DatabaseSync(':memory:')
  t.after(() => database.close())
  for (const filename of ['0001_public_claims.sql', '0003_contributor_profiles.sql']) {
    database.exec(await readFile(new URL(`../migrations/${filename}`, import.meta.url), 'utf8'))
  }
  const data = { repository: 'langgenius/dify', complete: true, contributors: {
    crafter: { login: 'crafter', kind: 'pull', ref: '42', date: '2024-01-10T08:00:00Z', title: '<script>Fix & test the studio</script>' },
    'craft-v2': { login: 'craft-v2', kind: 'commit', ref: 'cafebabedeadbeef', date: '2025-01-10T08:00:00Z', title: 'A renamed contributor' },
    legacy: { login: 'legacy', kind: 'issue', ref: '11', date: '2025-02-01T08:00:00Z', title: 'An earlier plaza publication' }
  } }
  const env = {
    PROFILE_HOST: 'contributor.langgenius.app', GITHUB_OAUTH_CLIENT_ID: 'test-app', GITHUB_OAUTH_CLIENT_SECRET: 'credential-for-the-test-only',
    DB: { prepare: sql => {
      const statement = database.prepare(sql)
      const bind = (...params) => {
        const values = params.map(value => value instanceof ArrayBuffer ? new Uint8Array(value) : value)
        return { first: () => statement.get(...values), all: () => ({ results: statement.all(...values) }) }
      }
      return { bind, ...bind() }
    } },
    ASSETS: { fetch: request => new URL(request.url).pathname === '/data/contributions.json' ? Response.json(data) : new Response(null, { status: 404 }) }
  }
  let user = { login: 'crafter', id: 100, type: 'User' }
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url === 'https://github.com/login/oauth/access_token') {
      assert.equal(init.body.get('client_id'), 'test-app')
      assert.equal(init.body.get('code_verifier').length, 43)
      return Response.json({ access_token: 'temporary' })
    }
    assert.equal(url, 'https://api.github.com/user')
    assert.equal(init.headers.Authorization, 'Bearer temporary')
    return Response.json(user)
  })
  const run = (path, init = {}, overrides = {}) => worker.fetch(new Request(new URL(path, origin), init), { ...env, ...overrides })
  const draft = makeShareUrl(origin, initial, 'different-login', 'ja').hash
  const start = `/api/github/start?${new URLSearchParams({ draft })}`
  async function signIn() {
    const flow = await run(start)
    const authorize = new URL(flow.headers.get('Location'))
    assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256')
    assert.equal(authorize.searchParams.has('scope'), false)
    const callback = `/api/github/callback?${new URLSearchParams({ code: 'github-code', state: authorize.searchParams.get('state') })}`
    const flowCookie = flow.headers.getSetCookie()[0].split(';')[0]
    const result = await run(callback, { headers: { Cookie: flowCookie } })
    assert.equal(result.headers.get('Referrer-Policy'), 'no-referrer')
    assert.equal(result.headers.get('Cache-Control'), 'no-store')
    assert.equal(result.headers.getSetCookie().length, 2)
    const location = new URL(result.headers.get('Location'))
    assert.equal(location.searchParams.get('publish'), 'ready')
    assert.equal(new URLSearchParams(location.hash.slice(1)).has('by'), false)
    const session = result.headers.getSetCookie().find(cookie => cookie.startsWith('__Host-dify_publisher='))
    assert.match(session, /; Secure; HttpOnly; SameSite=Lax$/)
    return session.split(';')[0]
  }
  const jpeg = await readFile(new URL('../public/brand/share-preview.jpg', import.meta.url))
  const publish = (cookie, selection = draft, requestOrigin = origin, body = jpeg) => run(`/api/profiles?${new URLSearchParams({ draft: selection })}`, {
    method: 'POST', headers: { Cookie: cookie, Origin: requestOrigin, 'Content-Type': 'image/jpeg' }, body
  })

  assert.equal((await publish('')).status, 401)
  assert.equal((await publish('__Host-dify_publisher=forged.token')).status, 401)
  assert.equal((await run('/api/github/callback?code=github-code&state=wrong')).status, 303)
  assert.equal(fetch.mock.callCount(), 0)
  const member = await signIn()
  assert.equal((await publish(member, draft, 'https://unrelated.example')).status, 403)
  assert.equal((await publish(member, draft, origin, new Uint8Array(150))).status, 400)
  const created = await publish(member)
  assert.equal(created.status, 200)
  const first = await created.json()
  assert.equal(first.slug, 'crafter')
  assert.equal(first.url, `${origin}/figures/crafter?lang=ja`)

  const publicPage = await run(first.url)
  const markup = await publicPage.text()
  assert.equal(publicPage.status, 200)
  assert.equal(publicPage.headers.get('X-Content-Type-Options'), 'nosniff')
  assert.match(publicPage.headers.get('Content-Security-Policy'), /(?:^|; )script-src 'self';/)
  assert.match(markup, /<html lang="ja">/)
  assert.match(markup, /<h1>@crafter の Dify フィギュア<\/h1>/)
  assert.match(markup, /rel="canonical" href="https:\/\/contributor.langgenius.app\/figures\/crafter\?lang=ja"/)
  assert.match(markup, /hreflang="zh-CN"/)
  assert.match(markup, /"@type":"ProfilePage"/)
  assert.match(markup, /https:\/\/github.com\/langgenius\/dify\/pull\/42/)
  assert.match(markup, /&lt;script&gt;Fix &amp; test the studio&lt;\/script&gt;/)
  assert.doesNotMatch(markup, /<script>Fix/)
  assert.match(markup, /data-view-controls role="group" aria-label="フィギュアの回転" hidden/)
  assert.match(markup, /aria-label="左に回転"[^>]+data-turn="-1"/)
  assert.match(markup, /aria-label="右に回転"[^>]+data-turn="1"/)
  assert.match(markup, /aria-controls="figure-preview" data-open-view[^>]* hidden>3D で見る<\/button>/)
  assert.match(markup, /<link rel="stylesheet" href="\/brand\/tokens.css">/)
  const imagePath = `/figures/crafter/${first.revision}.jpg`
  for (const [query, caption, attachmentLabel] of [
    ['', 'See crafter’s Dify figure and first contribution to the project.', 'Save image'],
    ['?lang=zh-CN', '来看看 crafter 的 Dify 小人和首次贡献。', '保存图片'],
    ['?lang=ja', 'Dify コントリビューター広場で、crafter さんのフィギュアと初めての貢献をチェック。', '画像を保存']
  ]) {
    const shareUrl = `${origin}/figures/crafter${query}`
    const card = await (await run(shareUrl, { headers: { 'User-Agent': 'Twitterbot' } })).text()
    assertShare(card, shareUrl, caption)
    assertImageCard(card, origin + imagePath)
    const attachment = card.match(/<a\b[^>]*download="dify-crafter.jpg"[^>]*>[\s\S]*?<\/a>/)
    assert.ok(attachment?.[0].includes(`href="${imagePath}"`))
    assert.ok(attachment[0].endsWith(`${attachmentLabel}</a>`))
  }
  const image = await run(imagePath, { headers: { 'User-Agent': 'Twitterbot' } })
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('Content-Type'), 'image/jpeg')
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), jpeg)
  const imageHead = await run(imagePath, { method: 'HEAD' })
  assert.equal(imageHead.headers.get('Content-Type'), 'image/jpeg')
  assert.equal((await imageHead.arrayBuffer()).byteLength, 0)
  assert.match(await (await run('/sitemap.xml')).text(), /\/figures\/crafter<\/loc>/)
  assert.match(await (await run('/robots.txt')).text(), /Sitemap: .*\/sitemap.xml/)
  const missing = await run('/figures/unknown', { headers: { 'Accept-Language': 'en;q=0.4, ja-JP;q=0.8' } })
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('X-Robots-Tag'), 'noindex')
  assert.equal(missing.headers.get('Content-Language'), 'ja')
  assert.equal(missing.headers.get('Cache-Control'), 'no-store')
  const missingMarkup = await missing.text()
  assert.match(missingMarkup, /<h1>フィギュアが見つかりません<\/h1>/)
  assert.ok(missingMarkup.includes('href="/?lang=ja#plaza"'))
  const missingHead = await run('/figures/unknown?lang=zh-CN', { method: 'HEAD', headers: { 'Accept-Language': 'ja' } })
  assert.equal(missingHead.status, 404)
  assert.equal(missingHead.headers.get('Content-Language'), 'zh-CN')
  assert.equal(await missingHead.text(), '')
  const missingImage = await run('/figures/unknown/00000000-0000-0000-0000-000000000000.jpg')
  assert.equal(missingImage.status, 404)
  assert.equal(await missingImage.text(), '')

  user = { login: 'outsider', id: 200, type: 'User' }
  assert.equal((await publish(await signIn())).status, 403)
  user = { login: 'craft-v2', id: 100, type: 'User' }
  const updatedDraft = makeShareUrl(origin, { ...initial, hair: 1 }, user.login, 'en').hash
  const updated = await (await publish(await signIn(), updatedDraft)).json()
  assert.equal(updated.slug, first.slug)
  assert.notEqual(updated.revision, first.revision)

  const wildcardShareUrl = 'https://crafter.contributor.langgenius.app/?lang=ja'
  const wildcardCard = await run(wildcardShareUrl, { headers: { 'User-Agent': 'Twitterbot' } }, { PROFILE_SUBDOMAINS: 'true' })
  const wildcardMarkup = await wildcardCard.text()
  assertShare(wildcardMarkup, wildcardShareUrl, 'Dify コントリビューター広場で、craft-v2 さんのフィギュアと初めての貢献をチェック。')
  assertImageCard(wildcardMarkup, new URL(`/figures/crafter/${updated.revision}.jpg`, wildcardShareUrl).href)

  const roster = await (await run('/api/claims')).json()
  assert.equal(roster.length, 1)
  assert.equal(roster[0].login, 'craft-v2')
  assert.equal(roster[0].githubId, '100')
  assert.equal(roster[0].figure.hair, 1)

  database.prepare('INSERT INTO public_claims (login, figure) VALUES (?, ?)').run('legacy', JSON.stringify(initial))
  const legacyUrl = `${origin}/figures/legacy`
  const legacyPage = await run(legacyUrl)
  assert.equal(legacyPage.status, 200)
  const legacyMarkup = await legacyPage.text()
  const legacyStudio = makeShareUrl(origin, initial, 'legacy', 'en')
  assert.ok(legacyMarkup.includes(`<div class="figure-placeholder"><a class="profile-action secondary" href="/${legacyStudio.hash.replaceAll('&', '&amp;')}">Open in the 3D studio`))
  legacyStudio.searchParams.set('share', 'x')
  assert.ok(legacyMarkup.includes(`href="${(legacyStudio.pathname + legacyStudio.search + legacyStudio.hash).replaceAll('&', '&amp;')}"`))
  assertImageCard(legacyMarkup, `${origin}/brand/share-preview.jpg`)
  assert.doesNotMatch(legacyMarkup, / download=/)

  const settings = { PROFILE_SUBDOMAINS: 'true' }
  const moved = await run(first.url, {}, settings)
  assert.equal(moved.status, 308)
  assert.equal(moved.headers.get('Location'), 'https://crafter.contributor.langgenius.app/?lang=ja')
  const wildcardPage = await run(moved.headers.get('Location'), {}, settings)
  assert.equal(wildcardPage.status, 200)
  for (const page of [markup, wildcardMarkup]) {
    assert.ok(page.includes(`data-destination="release-plaza" href="${origin}/graduation.html?lang=ja"`))
    assert.ok(page.includes(`data-destination="release-photo" href="${origin}/graduation.html?lang=ja&amp;scene=photo"`))
    assert.ok(page.includes(`data-destination="release-premiere" href="${origin}/graduation.html?lang=ja&amp;scene=premiere"`))
    assert.ok(page.includes(`data-destination="release-relay" href="${origin}/graduation.html?lang=ja&amp;scene=relay"`))
    assert.ok(page.includes(`data-destination="reviews" href="${origin}/graduation.html?lang=ja&amp;review=list"`))
  }
  const policy = wildcardPage.headers.get('Content-Security-Policy').split('; ')
  for (const directive of ['script-src', 'style-src', 'connect-src']) {
    assert.ok(policy.includes(`${directive} 'self' ${origin}`), directive)
  }
  assert.ok(policy.includes(`img-src 'self' data: blob: ${origin}`))
  assert.ok(policy.includes("frame-ancestors 'none'"))
  const wildcardImage = await run(`https://crafter.contributor.langgenius.app/figures/crafter/${updated.revision}.jpg`, {}, settings)
  assert.deepEqual(Buffer.from(await wildcardImage.arrayBuffer()), jpeg)
  const missingWildcard = await run('https://unknown.contributor.langgenius.app/?lang=zh-CN', {}, settings)
  assert.equal(missingWildcard.status, 404)
  const wildcardRecovery = await missingWildcard.text()
  assert.match(wildcardRecovery, /<h1>找不到这个小人<\/h1>/)
  assert.ok(wildcardRecovery.includes(`href="${origin}/brand/tokens.css"`))
  assert.ok(wildcardRecovery.includes(`href="${origin}/?lang=zh-CN#lookup"`))
})
