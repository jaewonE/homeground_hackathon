import type {
  MaintLog,
  MaintPlan,
  OdoReading,
  Reservation,
  Trip,
} from './types'

export type Severity = 'error' | 'warn' | 'info'
export interface Issue {
  code: string
  severity: Severity
  message: string
}

/** 'YYYY-MM-DDTHH:mm' 두 구간이 겹치는지 */
export const overlaps = (aS: string, aE: string, bS: string, bE: string) =>
  aS < bE && bS < aE

export const finalOdo = (r: OdoReading) => r.finalValue

export function tripDistance(t: Trip): number | null {
  const a = t.start.finalValue
  const b = t.end.finalValue
  if (a == null || b == null) return null
  return b - a
}

/** 서버 계산 거리 — 역전·미기록이면 0 이하로 표시하지 않는다(정산·합계 제외용) */
export const validDistance = (t: Trip) => {
  const d = tripDistance(t)
  return d != null && d > 0 ? d : 0
}

const label = (k: 'start' | 'end') => (k === 'start' ? '출발' : '도착')

export function analyzeTrip(t: Trip, all: Trip[]): Issue[] {
  const out: Issue[] = []
  const dist = tripDistance(t)

  for (const k of ['start', 'end'] as const) {
    const r = t[k]
    if (k === 'end' && !t.endAt && r.finalValue == null) continue
    if (r.finalValue == null) {
      out.push({
        code: `${k}-missing`,
        severity: 'warn',
        message: `${label(k)} 계기판 값 확인 필요${r.aiValue == null ? ' (AI가 읽지 못함 · 재촬영 또는 직접 입력)' : ''}`,
      })
    } else if (r.aiValue != null && r.aiValue !== r.finalValue) {
      out.push({
        code: `${k}-edited`,
        severity: 'info',
        message: `${label(k)} ODO 수정됨: AI ${r.aiValue.toLocaleString()} → 최종 ${r.finalValue.toLocaleString()}`,
      })
    } else if (r.aiValue == null && r.finalValue != null) {
      out.push({
        code: `${k}-manual`,
        severity: 'info',
        message: `${label(k)} ODO 직접 입력 (AI 인식 실패)`,
      })
    }
    if (
      r.aiConfidence != null &&
      r.aiConfidence < 0.7 &&
      r.aiValue === r.finalValue
    ) {
      out.push({
        code: `${k}-lowconf`,
        severity: 'warn',
        message: `${label(k)} ODO AI 신뢰도 낮음 (${Math.round(r.aiConfidence * 100)}%) — 사진과 대조 필요`,
      })
    }
  }

  if (!t.endAt || t.end.finalValue == null) {
    out.push({
      code: 'open',
      severity: 'info',
      message: '운행 종료 미기록 (도착 정보 없음)',
    })
  }
  if (dist != null && dist < 0) {
    out.push({
      code: 'odo-reverse',
      severity: 'error',
      message: `거리 역전: 도착 ODO(${t.end.finalValue?.toLocaleString()})가 출발 ODO(${t.start.finalValue?.toLocaleString()})보다 작습니다. 재확인 요청`,
    })
  }
  if (t.endAt && t.endAt < t.startAt) {
    out.push({
      code: 'time-reverse',
      severity: 'error',
      message: '시간 오류: 출발 전에 도착한 것으로 기록되었습니다',
    })
  }
  if (t.start.photoHash && t.start.photoHash === t.end.photoHash) {
    out.push({
      code: 'same-photo',
      severity: 'error',
      message: '같은 사진을 출발·도착에 모두 사용했습니다 (0km 확인)',
    })
  } else if (dist === 0) {
    out.push({
      code: 'zero',
      severity: 'warn',
      message: '운행거리가 0km 입니다. 같은 사진 사용 여부를 확인하세요',
    })
  }
  const dup = all.find(
    (o) =>
      o.id !== t.id &&
      o.vehicleId === t.vehicleId &&
      o.start.finalValue === t.start.finalValue &&
      o.end.finalValue === t.end.finalValue &&
      o.startAt === t.startAt
  )
  if (dup)
    out.push({
      code: 'duplicate',
      severity: 'warn',
      message: `중복 가능성: ${dup.id} 와 출발·도착 ODO 및 시각이 같습니다`,
    })

  if (t.kind === 'corporate') {
    const prev = all
      .filter(
        (o) =>
          o.vehicleId === t.vehicleId &&
          o.id !== t.id &&
          o.startAt < t.startAt &&
          o.end.finalValue != null
      )
      .sort((a, b) => b.startAt.localeCompare(a.startAt))[0]
    if (
      prev &&
      t.start.finalValue != null &&
      prev.end.finalValue !== t.start.finalValue
    ) {
      out.push({
        code: 'chain-gap',
        severity: 'warn',
        message: `직전 도착 ODO(${prev.end.finalValue?.toLocaleString()})와 이번 출발 ODO(${t.start.finalValue.toLocaleString()})가 다릅니다`,
      })
    }
  } else {
    for (const k of ['start', 'end'] as const) {
      if (!t[k].takenAt && t[k].photo !== undefined) {
        out.push({
          code: `${k}-taken`,
          severity: 'info',
          message: `${label(k)} 사진 촬영 시각 미확인 (업로드 ${t[k].uploadedAt?.replace('T', ' ') ?? '-'} 와 구분)`,
        })
      }
    }
  }
  return out
}

export type TripState = 'error' | 'warn' | 'ok'
export function worst(issues: Issue[]): TripState {
  if (issues.some((i) => i.severity === 'error')) return 'error'
  if (issues.some((i) => i.severity === 'warn')) return 'warn'
  return 'ok'
}

/** 차량의 현재 누적거리(가장 큰 확인값) */
export function currentOdo(vehicleId: string, trips: Trip[]): number {
  let m = 0
  for (const t of trips) {
    if (t.vehicleId !== vehicleId) continue
    for (const v of [t.start.finalValue, t.end.finalValue])
      if (v != null && v > m) m = v
  }
  return m
}

/** 차량의 마지막 도착지와 도착 시각(종료된 운행 중 가장 늦은 것). 없으면 null */
export function lastLocation(
  vehicleId: string,
  trips: Trip[]
): { place: string; at: string } | null {
  let best: Trip | null = null
  for (const t of trips) {
    if (t.vehicleId !== vehicleId || !t.endAt || !t.destination) continue
    if (!best || t.endAt > best.endAt!) best = t
  }
  return best ? { place: best.destination, at: best.endAt! } : null
}

/** 내가 최근에 쓴 값(최신 순, 중복 제거). pick으로 trip에서 값을 고른다 */
export function recentValues(
  trips: Trip[],
  employee: string,
  pick: (t: Trip) => string[],
  limit = 20
): string[] {
  const out: string[] = []
  const mine = trips
    .filter((t) => t.employee === employee)
    .sort((a, b) => b.startAt.localeCompare(a.startAt))
  for (const t of mine)
    for (const raw of pick(t)) {
      const v = raw.trim()
      if (v && !out.includes(v)) out.push(v)
      if (out.length >= limit) return out
    }
  return out
}

/** 날짜(YYYY-MM-DD) 시점의 누적거리: 그 날짜 이하에 시작한 운행 중 가장 큰 값 */
export function odoAt(vehicleId: string, date: string, trips: Trip[]): number {
  let m = 0
  for (const t of trips) {
    if (t.vehicleId !== vehicleId || t.startAt.slice(0, 10) > date) continue
    for (const v of [t.start.finalValue, t.end.finalValue])
      if (v != null && v > m) m = v
  }
  return m
}

export type MaintLevel = 'ok' | 'soon' | 'over'
export interface MaintState {
  plan: MaintPlan
  last: MaintLog | null
  used: number
  remaining: number
  level: MaintLevel
}

export function maintState(
  plan: MaintPlan,
  logs: MaintLog[],
  cur: number
): MaintState {
  const last =
    logs
      .filter((l) => l.vehicleId === plan.vehicleId && l.item === plan.item)
      .sort((a, b) => b.date.localeCompare(a.date) || b.odo - a.odo)[0] ?? null
  const used = Math.max(0, cur - (last?.odo ?? 0))
  const remaining = plan.intervalKm - used
  const level: MaintLevel =
    remaining <= 0
      ? 'over'
      : remaining <= Math.max(500, plan.intervalKm * 0.1)
        ? 'soon'
        : 'ok'
  return { plan, last, used, remaining, level }
}

export function reservationConflict(
  list: Reservation[],
  r: { vehicleId: string; startAt: string; endAt: string },
  ignoreId?: string
) {
  return list.find(
    (o) =>
      o.status === 'active' &&
      o.id !== ignoreId &&
      o.vehicleId === r.vehicleId &&
      overlaps(o.startAt, o.endAt, r.startAt, r.endAt)
  )
}
