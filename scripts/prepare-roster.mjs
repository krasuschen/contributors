import { readFile } from 'node:fs/promises'
import { contributionIndex } from '../src/github.js'
import { selectRoster } from '../src/roster.js'

const [snapshotPath] = process.argv.slice(2)
const repository = process.env.SOURCE_REPOSITORY || 'langgenius/dify'
const index = contributionIndex(JSON.parse(await readFile(snapshotPath, 'utf8')), repository)
if (index?.complete !== true) throw new Error('A complete contribution snapshot is required')

const timestamp = new Date(index.generatedAt).toISOString()
const contributors = selectRoster(index)
if (!contributors.length) throw new Error('The snapshot contains no eligible contributors')
const sqlText = value => `'${value.replaceAll("'", "''")}'`
console.log(`INSERT INTO plaza_roster (id, snapshot_at, contributors)
VALUES (1, ${sqlText(timestamp)}, ${sqlText(JSON.stringify(contributors))})
ON CONFLICT(id) DO UPDATE SET snapshot_at = excluded.snapshot_at, contributors = excluded.contributors
WHERE excluded.snapshot_at > plaza_roster.snapshot_at;`)
