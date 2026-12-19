import { readTakenAt } from './exif'
import { nowLocal } from './format'
import type { OdoReading } from './types'

export interface OdoResult {
  odo: number | null
  confidence: number
  reason: string | null
  elapsedMs: number
}

/** 계기판 사진을 로컬 OCR 서버(/api/odo)로 보내 누적 주행거리(ODO)를 읽는다. 외부 AI API는 쓰지 않는다. */
export async function readOdo(blob: Blob): Promise<OdoResult> {
  const form = new FormData()
  form.append('file', blob, 'dashboard.jpg')
  let res: Response
  try {
    res = await fetch('/api/odo', { method: 'POST', body: form })
  } catch {
    throw new Error('OCR 서버에 연결할 수 없습니다 (server/run.sh 실행 확인)')
  }
  if (!res.ok) throw new Error(`AI 분석 실패 (${res.status})`)
  return (await res.json()) as OdoResult
}

export async function readOdoFromUrl(url: string): Promise<OdoResult> {
  const r = await fetch(url)
  if (!r.ok) throw new Error('사진을 불러오지 못했습니다')
  return readOdo(await r.blob())
}

/** 같은 사진 재사용 탐지용 해시 */
export async function hashBlob(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer()
  const h = await crypto.subtle.digest('SHA-256', buf)
  return Array.from(new Uint8Array(h))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** 저장 공간을 아끼려고 긴 변 1100px JPEG 로 줄인 data URL */
export async function toThumb(file: Blob, max = 1100): Promise<string> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s)
  c.height = Math.round(bmp.height * s)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.78)
}

export const emptyReading = (): OdoReading => ({
  photo: null,
  photoHash: null,
  aiValue: null,
  aiConfidence: null,
  finalValue: null,
  takenAt: null,
  uploadedAt: null,
})

/** 사진 한 장 → 썸네일·해시·촬영시각·AI 인식값까지 채운 OdoReading. 인식 실패는 finalValue=null(0km 저장 금지). */
export async function readingFromPhoto(
  file: File
): Promise<{ reading: OdoReading; result: OdoResult }> {
  const [photo, photoHash, takenAt] = await Promise.all([
    toThumb(file),
    hashBlob(file),
    readTakenAt(file),
  ])
  const result = await readOdo(file)
  return {
    result,
    reading: {
      photo,
      photoHash,
      aiValue: result.odo,
      aiConfidence: result.odo == null ? null : result.confidence,
      aiAt: nowLocal(),
      finalValue: result.odo,
      takenAt,
      uploadedAt: nowLocal(),
    },
  }
}
