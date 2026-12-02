import { loadParts } from './meshy.js'
import { printableSTL } from './print.js'

self.onmessage = async ({ data }) => {
  try {
    await loadParts(data.base, data.figure).catch(() => 0)
    const bytes = printableSTL(data.figure)
    self.postMessage(bytes, [bytes])
  } catch {
    self.postMessage(null)
  }
}
