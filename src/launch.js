export const milestones = { view: 1, lookup: 2, found: 4, completed: 8, xIntent: 16 }
export const launchChannels = ['x', 'discord', 'github']
export const launchSources = ['figure', 'direct', ...launchChannels]
export const launchCampaign = 'contributor_plaza_launch'

export function launchAttribution(url, shared) {
  const channel = url.searchParams.get('utm_source')
  const source = shared ? 'figure' : launchChannels.includes(channel) ? channel : 'direct'
  const campaign = url.searchParams.get('utm_campaign') === launchCampaign ? launchCampaign : ''
  return { source, campaign }
}

export function launchTracker(base, attribution) {
  const visit = navigator.globalPrivacyControl ? null : crypto.randomUUID?.()
  const endpoint = new URL('api/launch-events', base)
  let progress = 0
  return (milestone, language) => {
    const next = progress | milestones[milestone]
    if (!visit || next === progress) return
    progress = next
    void fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visit, ...attribution, language, progress }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true
    }).catch(() => {})
  }
}
