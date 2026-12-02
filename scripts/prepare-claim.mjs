import { readFile } from 'node:fs/promises'
import { contributionIndex, normalizeLogin } from '../src/github.js'
import { readShareUrl } from '../src/share.js'

const [username, link, snapshotPath] = process.argv.slice(2)
let login = normalizeLogin(username || '')
if (!login || !link) throw new Error('Usage: npm run launch:claim -- <github-login> <shared-figure-url> [snapshot-path]')
const url = new URL(link)
const shared = readShareUrl(url.hash)
if (!shared?.login || shared.login.toLowerCase() !== login.toLowerCase()) {
  throw new Error('The figure link must include the matching GitHub login')
}
if (snapshotPath) {
  const repository = process.env.SOURCE_REPOSITORY || 'langgenius/dify'
  const index = contributionIndex(JSON.parse(await readFile(snapshotPath, 'utf8')), repository)
  const record = index?.complete === true && index.contributors[login.toLowerCase()]
  if (url.origin !== 'https://contributor.langgenius.app' || url.pathname !== '/' || url.username || url.password) {
    throw new Error('The figure link must be on the production plaza homepage')
  }
  if (typeof record?.login !== 'string' || normalizeLogin(record.login) !== record.login || record.login.toLowerCase() !== login.toLowerCase()) {
    throw new Error('The GitHub login is missing from the complete contribution snapshot')
  }
  login = record.login
}
console.log(`INSERT INTO public_claims (login, figure) VALUES ('${login}', '${JSON.stringify(shared.figure)}')\nON CONFLICT(login) DO UPDATE SET figure = excluded.figure;`)
