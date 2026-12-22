export function hasWebGL2() {
  try {
    const c = document.createElement('canvas').getContext('webgl2')
    const ok = !!c && !!(c.getExtension('EXT_color_buffer_float') || c.getExtension('EXT_color_buffer_half_float'))
    c?.getExtension('WEBGL_lose_context')?.loseContext()
    return ok
  } catch { return false }
}

interface DownloadsApi { save(f: { filename: string; data: Blob }): Promise<unknown> }
/** Save a PNG. Uses the host's download service when the app is embedded in Claude, a normal download elsewhere. */
export async function savePng(blob: Blob, name: string): Promise<boolean> {
  const host = (window as unknown as { claude?: { use?: (n: string) => Promise<DownloadsApi | null> } }).claude
  if (host?.use) {
    const d = await Promise.race([host.use('downloads'), new Promise<null>((r) => setTimeout(() => r(null), 4000))])
    if (!d) return false
    await d.save({ filename: name, data: blob })
    return true
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return true
}
export async function toggleFullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
