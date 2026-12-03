// 계산서 DOM을 PNG로 캡처해 공유(모바일 갤러리) 또는 다운로드(PC)
export async function saveNodeAsImage(el: HTMLElement | null, fileName: string): Promise<void> {
  if (!el) return
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready
    const { default: html2canvas } = await import('html2canvas')
    const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#fcfaf5', useCORS: true })
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, 'image/png'))
    if (!blob) return
    const file = new File([blob], fileName, { type: 'image/png' })
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean }
    if (nav.canShare && nav.canShare({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: '계산서' } as ShareData)
        return
      } catch {
        /* 공유 취소 → 다운로드로 */
      }
    }
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  } catch (e) {
    console.error('이미지 저장 실패', e)
    alert('이미지 저장에 실패했어요. 다시 시도해 주세요.')
  }
}
