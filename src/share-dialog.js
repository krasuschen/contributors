import { saveFile, xIntent } from './share.js'
import { keepDialogFocus } from './dialog-focus.js'
import './share-dialog.css'

export function createShareDialog(dialog, track) {
  keepDialogFocus(dialog)
  const media = dialog.querySelector('.figure-share-media')
  const preview = dialog.querySelector('#share-figure-image')
  const caption = dialog.querySelector('#share-caption')
  const attach = dialog.querySelector('#share-attach-help')
  const composer = dialog.querySelector('#share-composer')
  const composerLabel = composer.querySelector('span')
  const download = dialog.querySelector('#share-download')
  const native = dialog.querySelector('#share-native')
  const retry = dialog.querySelector('#share-retry')
  const status = dialog.querySelector('#share-form-status')
  let current

  function hideImage(share) {
    if (share?.imageUrl) {
      URL.revokeObjectURL(share.imageUrl)
      share.imageUrl = share.file = undefined
    }
    preview.removeAttribute('src')
    preview.hidden = download.hidden = native.hidden = attach.hidden = true
  }

  async function loadImage(share) {
    const { strings } = share
    const retrying = document.activeElement === retry
    media.dataset.state = 'loading'
    media.setAttribute('aria-busy', 'true')
    retry.disabled = true
    status.textContent = strings.sharePreparing
    try {
      const blob = await share.image()
      if (current !== share || !dialog.open) return
      if (!(blob instanceof Blob) || !blob.size) throw new Error('Empty share image')
      share.file = new File([blob], share.name, { type: 'image/jpeg' })
      share.imageUrl = URL.createObjectURL(share.file)
      preview.src = share.imageUrl
      await preview.decode()
      if (current !== share || !dialog.open) return
      media.dataset.state = 'ready'
      media.setAttribute('aria-busy', 'false')
      preview.hidden = download.hidden = composer.hidden = false
      attach.hidden = Boolean(share.published)
      native.hidden = !(navigator.share && navigator.canShare?.({ files: [share.file], text: share.text }))
      composerLabel.textContent = strings.shareOpen
      if (retrying && (document.activeElement === retry || !dialog.contains(document.activeElement))) composer.focus()
      retry.hidden = true
      status.textContent = ''
    } catch {
      if (current !== share || !dialog.open) return
      hideImage(share)
      media.dataset.state = 'error'
      media.setAttribute('aria-busy', 'false')
      composerLabel.textContent = share.published ? strings.shareOpen : strings.shareLinkOnly
      composer.hidden = retry.hidden = retry.disabled = false
      status.textContent = strings.shareImageError
      if (retrying && !dialog.contains(document.activeElement)) retry.focus()
    }
  }

  dialog.addEventListener('close', () => {
    if (dialog.open) return
    hideImage(current)
    current = null
  })

  composer.addEventListener('click', () => { if (current) track(current.language) })
  download.addEventListener('click', () => {
    if (!current?.file) return
    saveFile(current.file, current.file.name)
    status.textContent = current.strings.shareImageSaved
  })
  native.addEventListener('click', async () => {
    const share = current
    if (!share?.file) return
    try {
      const handoff = navigator.share({ files: [share.file], text: share.text })
      track(share.language)
      await handoff
    } catch (error) {
      if (current === share && error.name !== 'AbortError') status.textContent = share.strings.shareNativeError
    }
  })
  retry.addEventListener('click', () => { if (current) void loadImage(current) })

  return ({ url, published, caption: text, language, strings, name, image }) => {
    hideImage(current)
    const share = { language, strings, published, name, image, text: `${text}\n\n${url.href}` }
    current = share
    preview.alt = strings.shareImage
    caption.textContent = text
    composer.href = xIntent(text, url)
    composerLabel.textContent = strings.shareOpen
    composer.hidden = !published
    retry.hidden = true
    if (!dialog.open) dialog.showModal()
    return loadImage(share)
  }
}
