const releaseScenes = ['plaza', 'photo', 'premiere', 'relay', 'aquarium']

export function releaseScene(query, legacyPhoto = false) {
  const scene = query.get('scene')
  if (releaseScenes.includes(scene)) return scene
  return legacyPhoto ? 'photo' : 'plaza'
}

export function setReleaseDestination(query, destination) {
  if (destination === 'reviews') {
    query.set('review', 'list')
    return
  }
  query.delete('review')
  if (destination === 'plaza') query.delete('scene')
  else query.set('scene', destination)
}
