import { colorFamilies, styles } from './options.js'

export const counts = Object.fromEntries(Object.entries(styles).map(([part, options]) => [part, options.length]))
export const parts = Object.keys(counts)
const basePalettes = {
  skin: ['#f8ceaa', '#ecab80', '#c7835e', '#a26448', '#754732', '#f3b19b'],
  dye: ['#29253f', '#634035', '#873f32', '#ded0f7', '#263d73', '#e99343'],
  outfit: ['#0033ff', '#e34077', '#8057e4', '#248574', '#eb9b22', '#f2f2ff', '#30374d', '#ec6756']
}
export const overrideColorFields = Object.keys(colorFamilies)
export const palettes = {
  ...basePalettes,
  ...Object.fromEntries(overrideColorFields.map(key => [key, [null, ...basePalettes[colorFamilies[key]]]]))
}
export const legacyFields = [...parts, ...Object.keys(basePalettes)]
export const fields = [...legacyFields, ...overrideColorFields]
export const initial = { ...Object.fromEntries(fields.map(key => [key, 0])), skin: 1 }

export function normalizeFigure(value) {
  return Object.fromEntries(fields.map(key => {
    const upper = counts[key] || palettes[key].length
    return [key, Number.isInteger(value?.[key]) && value[key] >= 0 && value[key] < upper ? value[key] : initial[key]]
  }))
}

export function randomFigure(random = Math.random, { independentColors = true } = {}) {
  return { ...initial, ...Object.fromEntries((independentColors ? fields : legacyFields).map(key => [key, Math.floor(random() * (counts[key] || palettes[key].length))])) }
}
