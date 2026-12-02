export const graduationReleases = [
  { base: '0.15.3', tag: '1.0.0' },
  { base: '1.0.0', tag: '1.0.1' }
]

export function graduationDataPath(tag) {
  return 'data/release-photo-' + encodeURIComponent(tag) + '.json'
}
