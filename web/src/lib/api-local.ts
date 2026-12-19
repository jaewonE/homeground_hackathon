// 서버 없이 시연할 때 쓰는 로컬 모드(VITE_API_MODE=local). 시드 데이터 + localStorage로 동작한다.
// 기본은 api.ts 의 서버 연결 모드다.
import { buildSeed } from '@/data/seed'
import type {
  MaintLog,
  MaintPlan,
  Reservation,
  Settings,
  Store,
  Trip,
  Vehicle,
} from './types'
import { odoAt, reservationConflict } from './validators'

const KEY = 'bus-session2-v1'

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as Store
  } catch {
    /* ignore */
  }
  return buildSeed()
}

let store: Store = load()
const persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(store))
  } catch {
    /* 저장 공간 초과 시 메모리에만 유지 */
  }
}
const nid = (p: string) =>
  `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
const now = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export class ApiError extends Error {}

export const localApi = {
  // ── 차량 ──
  async vehicles(): Promise<Vehicle[]> {
    return [...store.vehicles]
  },
  async addVehicle(v: Omit<Vehicle, 'id'>): Promise<Vehicle> {
    const plate = v.plate.trim()
    if (!plate || !v.model.trim())
      throw new ApiError('차량 번호와 차종을 입력하세요')
    if (store.vehicles.some((x) => x.plate === plate))
      throw new ApiError('이미 등록된 차량 번호입니다')
    const nv = { ...v, plate, model: v.model.trim(), id: nid('V') }
    store = { ...store, vehicles: [...store.vehicles, nv] }
    persist()
    return nv
  },
  async updateVehicle(id: string, patch: Partial<Vehicle>): Promise<void> {
    if (
      patch.plate &&
      store.vehicles.some((x) => x.id !== id && x.plate === patch.plate!.trim())
    )
      throw new ApiError('이미 등록된 차량 번호입니다')
    store = {
      ...store,
      vehicles: store.vehicles.map((v) =>
        v.id === id ? { ...v, ...patch } : v
      ),
    }
    persist()
  },
  async removeVehicle(id: string): Promise<void> {
    if (store.trips.some((t) => t.vehicleId === id))
      throw new ApiError('운행 기록이 있는 차량은 삭제할 수 없습니다')
    if (
      store.reservations.some(
        (r) => r.vehicleId === id && r.status === 'active'
      )
    )
      throw new ApiError('예약이 남아 있는 차량은 삭제할 수 없습니다')
    store = {
      ...store,
      vehicles: store.vehicles.filter((v) => v.id !== id),
      maintPlans: store.maintPlans.filter((p) => p.vehicleId !== id),
      maintLogs: store.maintLogs.filter((l) => l.vehicleId !== id),
    }
    persist()
  },

  // ── 운행 기록 ──
  async trips(): Promise<Trip[]> {
    return [...store.trips].sort((a, b) => b.startAt.localeCompare(a.startAt))
  },
  async trip(id: string): Promise<Trip | undefined> {
    return store.trips.find((t) => t.id === id)
  },
  async addTrip(t: Omit<Trip, 'id' | 'createdAt'>): Promise<Trip> {
    const nt: Trip = { ...t, id: nid('T'), createdAt: now() }
    store = { ...store, trips: [...store.trips, nt] }
    persist()
    return nt
  },
  async updateTrip(id: string, patch: Partial<Trip>): Promise<void> {
    store = {
      ...store,
      trips: store.trips.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }
    persist()
  },
  async confirmTrip(id: string, by: string): Promise<void> {
    await localApi.updateTrip(id, { confirmation: { by, at: now() } })
  },
  async unconfirmTrip(id: string): Promise<void> {
    store = {
      ...store,
      trips: store.trips.map((t) => {
        if (t.id !== id) return t
        const { confirmation: _c, ...rest } = t
        void _c
        return rest
      }),
    }
    persist()
  },
  async removeTrip(id: string): Promise<void> {
    store = { ...store, trips: store.trips.filter((t) => t.id !== id) }
    persist()
  },

  // ── 예약 ──
  async reservations(): Promise<Reservation[]> {
    return [...store.reservations].sort((a, b) =>
      a.startAt.localeCompare(b.startAt)
    )
  },
  async reserve(
    r: Omit<Reservation, 'id' | 'status' | 'createdAt'>
  ): Promise<Reservation> {
    validateReservation(r)
    const c = reservationConflict(store.reservations, r)
    if (c)
      throw new ApiError(
        `이미 예약된 시간입니다 (${c.employee} · ${c.startAt.replace('T', ' ')} ~ ${c.endAt.replace('T', ' ')})`
      )
    const nr: Reservation = {
      ...r,
      id: nid('R'),
      status: 'active',
      createdAt: now(),
    }
    store = { ...store, reservations: [...store.reservations, nr] }
    persist()
    return nr
  },
  async changeReservation(
    id: string,
    patch: Pick<Reservation, 'vehicleId' | 'startAt' | 'endAt' | 'purpose'>
  ): Promise<void> {
    validateReservation(patch)
    const c = reservationConflict(store.reservations, patch, id)
    if (c)
      throw new ApiError(
        `이미 예약된 시간입니다 (${c.employee} · ${c.startAt.replace('T', ' ')} ~ ${c.endAt.replace('T', ' ')})`
      )
    store = {
      ...store,
      reservations: store.reservations.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      ),
    }
    persist()
  },
  async cancelReservation(id: string): Promise<void> {
    store = {
      ...store,
      reservations: store.reservations.map((r) =>
        r.id === id ? { ...r, status: 'cancelled' } : r
      ),
    }
    persist()
  },

  // ── 정비 ──
  async maintPlans(): Promise<MaintPlan[]> {
    return [...store.maintPlans]
  },
  async maintLogs(): Promise<MaintLog[]> {
    return [...store.maintLogs]
  },
  async setInterval(planId: string, intervalKm: number): Promise<void> {
    if (!(intervalKm > 0)) throw new ApiError('교체 주기는 0보다 커야 합니다')
    store = {
      ...store,
      maintPlans: store.maintPlans.map((p) =>
        p.id === planId ? { ...p, intervalKm } : p
      ),
    }
    persist()
  },
  async addPlan(
    vehicleId: string,
    item: string,
    intervalKm: number
  ): Promise<void> {
    if (!item.trim() || !(intervalKm > 0))
      throw new ApiError('항목과 교체 주기를 입력하세요')
    if (
      store.maintPlans.some(
        (p) => p.vehicleId === vehicleId && p.item === item.trim()
      )
    )
      throw new ApiError('이미 있는 항목입니다')
    store = {
      ...store,
      maintPlans: [
        ...store.maintPlans,
        { id: nid('MP'), vehicleId, item: item.trim(), intervalKm },
      ],
    }
    persist()
  },
  /** 교체 날짜를 입력하면 그 시점의 누적거리를 기준으로 초기화한다 */
  async replaceItem(
    vehicleId: string,
    item: string,
    date: string,
    note: string,
    odoOverride?: number
  ): Promise<void> {
    if (!date) throw new ApiError('교체 날짜를 입력하세요')
    const odo = odoOverride ?? odoAt(vehicleId, date, store.trips)
    const log: MaintLog = { id: nid('ML'), vehicleId, item, date, odo, note }
    store = { ...store, maintLogs: [...store.maintLogs, log] }
    persist()
  },

  // ── 설정 ──
  async settings(): Promise<Settings> {
    return store.settings
  },
  async setUnitPrice(unitPrice: number): Promise<void> {
    if (!(unitPrice >= 0)) throw new ApiError('단가를 확인하세요')
    store = { ...store, settings: { ...store.settings, unitPrice } }
    persist()
  },

  async reset(): Promise<void> {
    localStorage.removeItem(KEY)
    store = buildSeed()
  },
}

function validateReservation(r: {
  vehicleId: string
  startAt: string
  endAt: string
}) {
  const v = store.vehicles.find((x) => x.id === r.vehicleId)
  if (!v || v.kind !== 'corporate')
    throw new ApiError('예약할 법인차량을 선택하세요')
  if (!r.startAt || !r.endAt)
    throw new ApiError('예약 시작·종료 시각을 입력하세요')
  if (r.endAt <= r.startAt)
    throw new ApiError('종료 시각은 시작 시각보다 늦어야 합니다')
}
