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

/** 두 시각(YYYY-MM-DDTHH:mm) 사이 길이. 24시간부터 일 단위로: '9시간', '2시간 30분', '1일 23시간' */
export function spanText(startAt: string, endAt: string): string | null {
  const a = new Date(startAt).getTime()
  const b = new Date(endAt).getTime()
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return null
  const mins = Math.round((b - a) / 60000)
  const d = Math.floor(mins / 1440)
  const h = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  const parts = [d && `${d}일`, h && `${h}시간`, m && `${m}분`].filter(Boolean)
  return parts.join(' ')
}

/** 지금 기준 경과 시간: '방금', '35분 전', '3시간 전', '2일 전' */
export function agoText(at: string, now = new Date()): string {
  const mins = Math.round((now.getTime() - new Date(at).getTime()) / 60000)
  if (Number.isNaN(mins)) return ''
  if (mins < 1) return '방금'
  if (mins < 60) return `${mins}분 전`
  if (mins < 1440) return `${Math.floor(mins / 60)}시간 전`
  return `${Math.floor(mins / 1440)}일 전`
}
