/** JPEG EXIF에서 촬영 시각(DateTimeOriginal)을 읽어 'YYYY-MM-DDTHH:mm' 로 돌려준다. 없으면 null. */
export async function readTakenAt(file: Blob): Promise<string | null> {
  try {
    const buf = await file.slice(0, 256 * 1024).arrayBuffer()
    const v = new DataView(buf)
    if (v.getUint16(0) !== 0xffd8) return null // JPEG 아님(PNG 등)
    let p = 2
    while (p + 4 < v.byteLength) {
      const marker = v.getUint16(p)
      const len = v.getUint16(p + 2)
      if (marker === 0xffe1 && v.getUint32(p + 4) === 0x45786966) {
        return parseTiff(v, p + 10)
      }
      if ((marker & 0xff00) !== 0xff00) break
      p += 2 + len
    }
  } catch {
    /* 읽을 수 없으면 미확인 */
  }
  return null
}

function parseTiff(v: DataView, base: number): string | null {
  const little = v.getUint16(base) === 0x4949
  const u16 = (o: number) => v.getUint16(base + o, little)
  const u32 = (o: number) => v.getUint32(base + o, little)
  const str = (o: number, n: number) => {
    let s = ''
    for (let i = 0; i < n; i++) {
      const c = v.getUint8(base + o + i)
      if (c === 0) break
      s += String.fromCharCode(c)
    }
    return s
  }
  const readIfd = (off: number) => {
    const out = new Map<number, { type: number; count: number; at: number }>()
    const n = u16(off)
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12
      out.set(u16(e), { type: u16(e + 2), count: u32(e + 4), at: e + 8 })
    }
    return out
  }
  const ifd0 = readIfd(u32(4))
  const exifPtr = ifd0.get(0x8769)
  const sub = exifPtr ? readIfd(u32(exifPtr.at)) : null
  const tag = sub?.get(0x9003) ?? sub?.get(0x9004) ?? ifd0.get(0x0132)
  if (!tag || tag.count < 19) return null
  const s = str(u32(tag.at), tag.count) // 'YYYY:MM:DD HH:MM:SS'
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/.exec(s)
  if (!m || m[1] === '0000') return null
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`
}
