import { saveFile, xIntent } from './share.js'

export function createShareDialog(dialog, track) {
  const preview = dialog.querySelector('#share-figure-image')
  const caption = dialog.querySelector('#share-caption')
  const attach = dialog.querySelector('#share-attach-help')
  const composer = dialog.querySelector('#share-composer')
  const download = dialog.querySelector('#share-download')
  const native = dialog.querySelector('#share-native')
  const status = dialog.querySelector('#share-form-status')
  let current

  function clearImage() {
    if (current?.imageUrl) URL.revokeObjectURL(current.imageUrl)
    current = null
    preview.removeAttribute('src')
    preview.hidden = download.hidden = native.hidden = attach.hidden = true
  }

  dialog.addEventListener('close', () => {
    if (!dialog.open) clearImage()
  })

  composer.addEventListener('click', () => track(current.language))
  download.addEventListener('click', () => {
    saveFile(current.file, current.file.name)
    status.textContent = current.strings.shareImageSaved
  })
  native.addEventListener('click', async () => {
    const share = current
    try {
      const handoff = navigator.share({ files: [share.file], text: share.text })
      track(share.language)
      await handoff
    } catch (error) {
      if (current === share && error.name !== 'AbortError') status.textContent = share.strings.shareNativeError
    }
  })

  return async ({ url, published, caption: text, language, strings, name, image }) => {
    clearImage()
    const share = { language, strings, text: `${text}\n\n${url.href}` }
    current = share
    caption.textContent = text
    composer.href = xIntent(text, url)
    composer.hidden = !published
    status.textContent = strings.sharePreparing
    dialog.showModal()
    try {
      const blob = await image()
      if (current !== share || !dialog.open) return
      share.file = new File([blob], name, { type: 'image/jpeg' })
      share.imageUrl = URL.createObjectURL(share.file)
      preview.src = share.imageUrl
      preview.hidden = download.hidden = composer.hidden = false
      attach.hidden = Boolean(published)
      native.hidden = !(navigator.share && navigator.canShare?.({ files: [share.file], text: share.text }))
      status.textContent = ''
    } catch {
      if (current === share && dialog.open) status.textContent = strings.shareImageError
    }
  }
}
