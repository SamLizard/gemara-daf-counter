export function nativeShareData(
  api: Navigator, link: Required<Pick<ShareData, 'title' | 'text' | 'url'>>, png: Blob | undefined, filename: string,
): ShareData {
  if (png && typeof File === 'function' && typeof api.canShare === 'function') {
    try {
      const files = [new File([png], filename, { type: 'image/png' })]
      // Some platforms accept a file with text but reject a separate URL field.
      for (const data of [
        { ...link, files },
        { text: `${link.text}\n${link.url}`, files },
      ]) {
        if (api.canShare(data)) return data
      }
    } catch (error) {
      console.warn('Could not check file sharing support; sharing the link instead', error)
    }
  }
  return link
}
