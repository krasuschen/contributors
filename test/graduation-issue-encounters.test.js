import assert from 'node:assert/strict'
import test from 'node:test'
import { featuredIssue, issueEncounter, sameIssues, uniqueIssues } from '../src/graduation-issue-links.js'
import { tossPullRequest } from '../src/graduation-delivery-art.js'
import { sceneMessages } from '../src/graduation-scene-messages.js'

const issue = (number, ...labels) => ({ repository: 'langgenius/dify', number, labels })

test('actual issue labels select the prop and completed state selects the stomp', () => {
  const bug = issue(1, '🌊 feat:workflow', '🐞 bug')
  const feature = issue(2, 'type:feature-request')
  const perf = issue(3, '💪 enhancement')
  assert.equal(issueEncounter(bug), 'bug')
  assert.equal(issueEncounter({ ...bug, completed: true }), 'stomp')
  for (const value of ['feat:webapp', '🤖 feat:agent', 'feature request']) assert.equal(issueEncounter(issue(2, value)), 'feature')
  for (const value of ['opt', 'performance', 'type:optimization', 'refactor']) assert.equal(issueEncounter(issue(3, value)), 'tune')
  const unmarked = issue(4, 'debug', 'review: high', 'ci-performance-experiment')
  assert.equal(issueEncounter(unmarked), undefined)
  assert.equal(featuredIssue([unmarked]), unmarked)
  const links = [unmarked, bug, feature, perf]
  assert.deepEqual([0, 1, 2, 3].map(turn => featuredIssue(links, turn)), [bug, feature, perf, bug])
  const merged = uniqueIssues([{ ...bug, labels: undefined, title: 'Example' }, bug])
  assert.equal(merged[0].title, 'Example')
  assert.equal(sameIssues(merged, uniqueIssues(merged)), true)
  assert.equal(sameIssues([bug], [{ ...bug, completed: true }]), false)
  assert.equal(sameIssues([bug], [issue(1)]), false)
  for (const language of Object.values(sceneMessages)) {
    for (const kind of ['bug', 'stomp', 'feature', 'tune']) assert.ok(language.issueActions[kind])
  }
})

test('a completed bug makes its author hop and each replay tags the issue actually animated', () => {
  const labels = []
  const ctx = new Proxy({
    canvas: { width: 1200 }, measureText: text => ({ width: text.length * 8 }),
    fillText: text => labels.push(text)
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  const issues = [{ ...issue(22, 'bug'), completed: true }, issue(23, 'feat:webapp')]
  const person = { x: 210, feet: 320, h: 65 }
  for (const turn of [0, 1]) {
    const art = tossPullRequest(ctx, { number: 100, issues }, person, [500, 255], null, 1, 'langgenius/dify', turn)
    art.advance(.3)
    assert.equal(art.hop > 0, turn === 0)
    art.paint()
    assert.equal(labels.at(-1), 'Issue #' + issues[turn].number + ' +1')
    assert.equal(art.advance(.7), true)
    assert.equal(art.hop, 0)
  }
})
