// 시연용 목 데이터. 실제 법인차량 목록·조직도 API가 도착하면 api.ts 에서 교체한다.
import type {
  Fuel,
  MaintLog,
  MaintPlan,
  OdoReading,
  Reservation,
  Store,
  Trip,
  Vehicle,
} from '@/lib/types'
import { EMPLOYEES, PROJECTS } from './master'

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}
const pad = (n: number) => String(n).padStart(2, '0')
const fmt = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`

const VEHICLES: Vehicle[] = [
  { id: 'V1', plate: '195호6707', model: '카니발', kind: 'corporate' },
  { id: 'V2', plate: '12가3456', model: 'BMW i5', kind: 'corporate' },
  { id: 'V3', plate: '34나5678', model: '투싼', kind: 'corporate' },
  { id: 'V4', plate: '56다7890', model: 'MINI 일렉트릭', kind: 'corporate' },
  { id: 'V5', plate: '78라1234', model: '쏘렌토', kind: 'corporate' },
  { id: 'V6', plate: '90마5678', model: '아이오닉 6', kind: 'corporate' },
  {
    id: 'P1',
    plate: '77마1234',
    model: '그랜저',
    kind: 'personal',
    owner: '김민수',
  },
  {
    id: 'P2',
    plate: '88바5678',
    model: 'K5',
    kind: 'personal',
    owner: '이서연',
  },
  {
    id: 'P3',
    plate: '99사9012',
    model: '싼타페',
    kind: 'personal',
    owner: '박지훈',
  },
]

/** 마지막 운행의 출발 계기판 사진과 그 사진에서 AI가 읽은 값(서버 시험 결과와 같다) */
const LAST_PHOTO: Record<
  string,
  { photo: string; ai: number; conf: number; final: number }
> = {
  V2: { photo: '/dashboards/d1.jpg', ai: 30357, conf: 0.935, final: 30357 },
  V3: { photo: '/dashboards/d7.jpg', ai: 147963, conf: 0.779, final: 147963 },
  V4: { photo: '/dashboards/d6.jpg', ai: 4461, conf: 0.941, final: 4461 },
  V5: { photo: '/dashboards/d9.jpg', ai: 57472, conf: 0.99, final: 57472 },
  V6: { photo: '/dashboards/d12.jpg', ai: 50240, conf: 0.888, final: 50246 }, // 사용자가 수정한 예
}
const BASE_ODO: Record<string, number> = {
  V1: 54271,
  V2: 30357,
  V3: 147963,
  V4: 4461,
  V5: 57472,
  V6: 50246,
  P1: 82110,
  P2: 41980,
  P3: 66320,
}

const DEST = [
  '오창 LGES 공장',
  '아산 탕정',
  '용인 기흥',
  '천안 삼성디스플레이',
  '평택 고덕',
  '인천공항',
  '법천정밀(충주)',
  '화성 동탄',
  '수원 영통',
  '대전 LG화학',
  '양산 사업장',
  '서울 본사',
]
const VENDORS = [
  '(주)엘지에너지솔루션',
  '(주)범천정밀',
  '(주)한화',
  '(주)셀텍',
  '(주)일광캔테크',
  '본사',
]

const reading = (
  value: number | null,
  extra: Partial<OdoReading> = {}
): OdoReading => ({
  photo: null,
  photoHash: null,
  aiValue: value,
  aiConfidence: value == null ? null : 0.9,
  finalValue: value,
  takenAt: null,
  uploadedAt: null,
  ...extra,
})
const noFuel: Fuel = { liters: null, amount: null, card: null }
const noExtra = { tollFee: 0, parking: 0, daily: 0, holiday: 0, other: 0 }

function corporateTrips(): Trip[] {
  const trips: Trip[] = []
  const rand = rng(7)
  const anchor = new Date(2026, 11, 18, 18, 0) // 2026-12-18
  let n = 0
  for (const v of VEHICLES.filter((x) => x.kind === 'corporate')) {
    const count = v.id === 'V1' ? 14 : 7
    const dists: number[] = []
    for (let i = 0; i < count; i++) dists.push(8 + Math.floor(rand() * 190))
    // 마지막 운행의 출발 ODO = BASE_ODO, 앞쪽은 거꾸로 계산
    const starts: number[] = new Array(count)
    starts[count - 1] = LAST_PHOTO[v.id]?.final ?? BASE_ODO[v.id]
    for (let i = count - 2; i >= 0; i--) starts[i] = starts[i + 1] - dists[i]
    for (let i = 0; i < count; i++) {
      const daysBack =
        Math.round(((count - 1 - i) * 40) / count) + (i === count - 1 ? 0 : 1)
      const d = new Date(anchor)
      d.setDate(d.getDate() - daysBack)
      d.setHours(
        8 + Math.floor(rand() * 6),
        [0, 15, 30, 45][Math.floor(rand() * 4)]
      )
      const end = new Date(
        d.getTime() + (1 + Math.floor(rand() * 7)) * 3600_000
      )
      const emp = EMPLOYEES[Math.floor(rand() * EMPLOYEES.length)]
      const fueled = rand() < 0.25
      const liters = fueled ? Math.round((30 + rand() * 40) * 10) / 10 : null
      const isLast = i === count - 1
      const lp = isLast ? LAST_PHOTO[v.id] : undefined
      const t: Trip = {
        id: `T${String(++n).padStart(3, '0')}`,
        vehicleId: v.id,
        kind: 'corporate',
        employee: emp.name,
        dept: emp.dept,
        startAt: fmt(d),
        endAt: fmt(end),
        start: reading(
          starts[i],
          lp
            ? {
                photo: lp.photo,
                aiValue: lp.ai,
                aiConfidence: lp.conf,
                finalValue: lp.final,
              }
            : {}
        ),
        end: reading(starts[i] + dists[i]),
        destination: DEST[Math.floor(rand() * DEST.length)],
        origin: '',
        via: '',
        vendor: '',
        tripType: '',
        account: '',
        project: PROJECTS[Math.floor(rand() * PROJECTS.length)],
        docNo: '',
        memo: '',
        fuel: fueled
          ? {
              liters,
              amount: Math.round(((liters ?? 0) * 1680) / 1000) * 1000,
              card: rand() < 0.8 ? '법인' : '개인',
            }
          : noFuel,
        extra: noExtra,
        createdAt: fmt(end),
        confirmation:
          !isLast && i < count - 4 ? { by: '권다솔', at: fmt(end) } : undefined,
      }
      trips.push(t)
    }
  }

  // ── 이상 기록 시연용 ──
  const byV = (id: string) => trips.filter((t) => t.vehicleId === id)
  // 1) 도착 ODO < 출발 ODO (거리 역전)
  const rev = byV('V1')[8]
  rev.end.finalValue = (rev.start.finalValue ?? 0) - 30
  rev.end.aiValue = rev.end.finalValue
  // 2) 도착 시각이 출발보다 빠름
  const te = byV('V1')[10]
  te.endAt = fmt(new Date(new Date(te.startAt).getTime() - 3 * 3600_000))
  // 3) 같은 운행 중복 등록
  const dup = byV('V3')[3]
  trips.push({
    ...structuredClone(dup),
    id: `T${String(++n).padStart(3, '0')}`,
    createdAt: dup.createdAt.replace(/:\d\d$/, ':59'),
  })
  // 4) 같은 사진을 출발·도착에 사용 → 0km
  const zero = byV('V4')[2]
  zero.start.photoHash = zero.end.photoHash = 'seed-same-photo'
  zero.end.finalValue = zero.start.finalValue
  zero.end.aiValue = zero.start.aiValue
  // 5) 도착 미기록(운행 중)
  const open = byV('V5')[6]
  open.endAt = null
  open.end = reading(null)
  return trips
}

function personalTrips(startId: number): Trip[] {
  const trips: Trip[] = []
  const rand = rng(21)
  let n = startId
  const rows: [string, string, string, string][] = [
    ['용인', '오창', '용인', '국내출장'],
    ['용인', '', '오창', '국내출장'],
    ['오창', '', '용인', '국내출장'],
    ['서울', '', '화성', '외근'],
    ['용인', '평택', '용인', '외근'],
  ]
  for (const v of VEHICLES.filter((x) => x.kind === 'personal')) {
    const emp = EMPLOYEES.find((e) => e.name === v.owner)!
    let odo = BASE_ODO[v.id]
    for (let i = 0; i < 8; i++) {
      const [o, via, dst, tt] = rows[Math.floor(rand() * rows.length)]
      const dist = via
        ? 160 + Math.floor(rand() * 40)
        : 80 + Math.floor(rand() * 20)
      const d = new Date(2026, 11, 1 + i * 2 + Math.floor(rand() * 2), 8, 30)
      const e = new Date(d.getTime() + 9 * 3600_000)
      const weekend = d.getDay() === 0 || d.getDay() === 6
      const tk = i === 3 ? null : fmt(d) // 한 건은 촬영 시각 미확인
      trips.push({
        id: `T${String(++n).padStart(3, '0')}`,
        vehicleId: v.id,
        kind: 'personal',
        employee: emp.name,
        dept: emp.dept,
        startAt: fmt(d),
        endAt: fmt(e),
        start: reading(odo, { takenAt: tk, uploadedAt: fmt(d) }),
        end: reading(odo + dist, {
          takenAt: tk ? fmt(e) : null,
          uploadedAt: fmt(e),
        }),
        destination: dst,
        origin: o,
        via,
        vendor: VENDORS[Math.floor(rand() * VENDORS.length)],
        tripType: tt,
        account: '여비교통비',
        project: PROJECTS[0],
        docNo: `업무-2026-${String(100 + n).slice(-3)}`,
        memo: '',
        fuel: noFuel,
        extra: {
          tollFee: i % 3 === 0 ? 9000 : 0,
          parking: i % 4 === 0 ? 3000 : 0,
          daily: tt === '국내출장' ? 10000 : 0,
          holiday: weekend ? 50000 : 0,
          other: 0,
        },
        createdAt: fmt(e),
        confirmation: i < 5 ? { by: '권다솔', at: fmt(e) } : undefined,
      })
      odo += dist
    }
  }
  return trips
}

export function buildSeed(): Store {
  const corp = corporateTrips()
  const personal = personalTrips(corp.length)
  const trips = [...corp, ...personal]

  const latestOdo = (vid: string) => {
    const ts = trips
      .filter((t) => t.vehicleId === vid)
      .sort((a, b) => b.startAt.localeCompare(a.startAt))
    const t = ts[0]
    return t.end.finalValue ?? t.start.finalValue ?? 0
  }
  const plans: MaintPlan[] = []
  const logs: MaintLog[] = []
  const items: [string, number, number][] = [
    ['엔진오일', 10000, 0.93],
    ['타이어', 40000, 0.3],
    ['에어컨필터', 15000, 1.06],
  ]
  let pi = 0
  for (const v of VEHICLES.filter((x) => x.kind === 'corporate')) {
    const cur = latestOdo(v.id)
    for (const [item, interval, frac] of items) {
      const f = v.id === 'V1' || v.id === 'V2' ? frac : 0.2 + (pi % 5) * 0.15
      plans.push({
        id: `MP${++pi}`,
        vehicleId: v.id,
        item,
        intervalKm: interval,
      })
      logs.push({
        id: `ML${pi}`,
        vehicleId: v.id,
        item,
        date: '2026-06-10',
        odo: Math.max(0, Math.round(cur - interval * f)),
        note: '정기 교체',
      })
    }
  }

  const rsv: Reservation[] = [
    {
      id: 'R1',
      vehicleId: 'V1',
      employee: '이서연',
      dept: '영업팀',
      startAt: '2026-12-21T09:00',
      endAt: '2026-12-21T18:00',
      purpose: '고객사 방문(오창)',
      status: 'active',
      createdAt: '2026-12-18T10:00',
    },
    {
      id: 'R2',
      vehicleId: 'V1',
      employee: '최유진',
      dept: 'P&C팀',
      startAt: '2026-12-22T13:00',
      endAt: '2026-12-22T17:00',
      purpose: '기흥 출장',
      status: 'active',
      createdAt: '2026-12-18T11:30',
    },
    {
      id: 'R3',
      vehicleId: 'V2',
      employee: '김민수',
      dept: '설계팀',
      startAt: '2026-12-21T10:00',
      endAt: '2026-12-21T16:00',
      purpose: '설비 점검',
      status: 'active',
      createdAt: '2026-12-17T09:10',
    },
    {
      id: 'R4',
      vehicleId: 'V5',
      employee: '박지훈',
      dept: '생산관리팀',
      startAt: '2026-12-23T08:00',
      endAt: '2026-12-23T19:00',
      purpose: '양산 사업장 방문',
      status: 'active',
      createdAt: '2026-12-18T14:00',
    },
  ]

  return {
    vehicles: VEHICLES,
    trips,
    reservations: rsv,
    maintPlans: plans,
    maintLogs: logs,
    settings: { unitPrice: 190 },
  }
}
