export const won = (n: number | null | undefined) =>
  n == null ? '-' : n.toLocaleString('ko-KR')
export const km = (n: number | null | undefined) =>
  n == null ? '-' : `${n.toLocaleString('ko-KR')}`

/** 'YYYY-MM-DDTHH:mm' → 'YYYY-MM-DD HH:mm' */
export const dt = (s: string | null | undefined) =>
  s ? s.replace('T', ' ').slice(0, 16) : '-'
export const dateOnly = (s: string) => s.slice(0, 10)
export const nowLocal = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
export const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : '오류가 발생했습니다'
