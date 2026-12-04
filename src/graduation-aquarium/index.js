import { aquariumMessages } from './messages.js'
import { createAquariumStage } from './stage.js'
import { AQUARIUM_HEIGHT, AQUARIUM_WIDTH } from './metrics.js'

export function createAquarium(host, { language = 'en', onMember, onHouse }) {
  const copy = aquariumMessages[language] || aquariumMessages.en
  host.innerHTML = `<div class="aquarium-wrap">
    <canvas class="aquarium-stage" width="${AQUARIUM_WIDTH}" height="${AQUARIUM_HEIGHT}" aria-label="${copy.canvas}">${copy.canvas}</canvas>
    <canvas class="aquarium-hud" width="${AQUARIUM_WIDTH}" height="${AQUARIUM_HEIGHT}" aria-hidden="true"></canvas>
  </div>`
  const canvas = host.querySelector('.aquarium-stage') || host.querySelector('canvas')
  const hudCanvas = host.querySelector('.aquarium-hud')

  let stage = null
  let currentSnapshot = null
  let active = false
  let paused = false
  let selected = 0

  function syncPause() {
    stage?.setPaused(!active || paused)
  }

  return {
    show(context) {
      const { snapshot, atlas, logo, assetBase, claims } = context
      if (stage && currentSnapshot === snapshot) {
        stage.setAtlas(atlas)
        return
      }
      stage?.dispose()
      currentSnapshot = snapshot
      stage = createAquariumStage(canvas, atlas, snapshot, {
        hudCanvas, onMember, onHouse, logo, assetBase, claims
      })
      stage.select(selected, false)
      syncPause()
    },
    select(index, interactive = false) {
      selected = index
      stage?.select(index, interactive)
    },
    setActive(value) {
      active = value
      syncPause()
    },
    setPaused(value) {
      paused = value
      syncPause()
    },
    dispose() {
      stage?.dispose()
      stage = null
      currentSnapshot = null
      host.innerHTML = ''
    }
  }
}
