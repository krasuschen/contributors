import { partColorFields } from './options.js'
import { palettes } from './selection.js'

export const rubber = '#f0ecff'
export const pupil = '#232039'
const extraColors = ['#242440', '#242440', '#ffd273', '#f6608f', '#b2c2ff', '#ffd273', '#63dac9']

function linearRgb(hex) {
  return hex.slice(1).match(/../g).map(pair => {
    const channel = Number.parseInt(pair, 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
}

function mixColors(first, second, ratio) {
  const target = linearRgb(second)
  const channels = linearRgb(first).map((source, index) => {
    const value = source * (1 - ratio) + target[index] * ratio
    const channel = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055
    return Math.round(channel * 255)
  })
  return `rgb(${channels.join(',')})`
}

export function partColor(figure, part, selected = figure[partColorFields[part]]) {
  const palette = palettes[partColorFields[part]][selected]
  if (palette) return palette
  const skin = palettes.skin[figure.skin]
  const outfit = palettes.outfit[figure.outfit]
  switch (part) {
    case 'eyes': return pupil
    case 'nose': return mixColors(skin, '#ef9e8b', 0.18)
    case 'mouth': return mixColors(skin, '#611e3e', 0.72)
    case 'ears': return skin
    case 'arms': return outfit
    case 'shoes': return figure.shoes === 1 ? mixColors(outfit, '#000000', 0.56) : [rubber, null, rubber, outfit, '#ffca62', rubber][figure.shoes]
    case 'extras': return extraColors[figure.extras]
  }
}
