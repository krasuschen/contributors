import { normalizeLogin } from '../src/github.js'
import { readShareUrl } from '../src/share.js'

const [username, link] = process.argv.slice(2)
const login = normalizeLogin(username || '')
if (!login || !link) throw new Error('Usage: npm run launch:claim -- <github-login> <shared-figure-url>')
const shared = readShareUrl(new URL(link).hash)
if (!shared?.login || shared.login.toLowerCase() !== login.toLowerCase()) {
  throw new Error('The figure link must include the matching GitHub login')
}
console.log(`INSERT INTO public_claims (login, figure) VALUES ('${login}', '${JSON.stringify(shared.figure)}')\nON CONFLICT(login) DO UPDATE SET figure = excluded.figure;`)
