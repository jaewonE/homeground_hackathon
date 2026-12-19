// 서버(FastAPI, server/app/data_api.py)의 데이터 API를 부른다.
// 서버 없이 시연하려면 VITE_API_MODE=local 로 실행하면 api-local.ts(localStorage)를 쓴다.
import { buildSeed } from '@/data/seed'
import { localApi } from './api-local'
import type {
  MaintLog,
  MaintPlan,
  Reservation,
  Settings,
  Trip,
  Vehicle,
} from './types'

export class ApiError extends Error {
  status: number
  constructor(message: string, status = 0) {
    super(message)
    this.status = status
  }
}

/** 서버가 비어 있으면 시연용 초기 데이터를 한 번 넣는다 */
let ready: Promise<void> | null = null
function ensureReady(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const m = await raw<{ seeded: boolean }>('GET', '/meta')
      if (!m.seeded) await raw('POST', '/seed', buildSeed())
    })().catch((e) => {
      ready = null
      throw e
    })
  }
  return ready
}

async function raw<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('서버에 연결하지 못했습니다. 잠시 후 다시 시도하세요')
  }
  if (!res.ok) {
    let msg = `요청에 실패했습니다 (${res.status})`
    try {
      const j = await res.json()
      if (typeof j.detail === 'string') msg = j.detail
      else if (Array.isArray(j.detail)) msg = '입력값을 확인하세요'
    } catch {
      /* 본문 없음 */
    }
    throw new ApiError(msg, res.status)
  }
  return (await res.json()) as T
}

async function http<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  await ensureReady()
  return raw<T>(method, path, body)
}

const remoteApi = {
  // ── 차량 ──
  vehicles: () => http<Vehicle[]>('GET', '/vehicles'),
  addVehicle: (v: Omit<Vehicle, 'id'>) => http<Vehicle>('POST', '/vehicles', v),
  async updateVehicle(id: string, patch: Partial<Vehicle>): Promise<void> {
    await http('PATCH', `/vehicles/${id}`, patch)
  },
  async removeVehicle(id: string): Promise<void> {
    await http('DELETE', `/vehicles/${id}`)
  },

  // ── 운행 기록 ──
  trips: () => http<Trip[]>('GET', '/trips'),
  async trip(id: string): Promise<Trip | undefined> {
    try {
      return await http<Trip>('GET', `/trips/${id}`)
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined
      throw e
    }
  },
  addTrip: (t: Omit<Trip, 'id' | 'createdAt'>) =>
    http<Trip>('POST', '/trips', t),
  async updateTrip(id: string, patch: Partial<Trip>): Promise<void> {
    await http('PATCH', `/trips/${id}`, patch)
  },
  async confirmTrip(id: string, by: string): Promise<void> {
    await http('POST', `/trips/${id}/confirmation`, { by })
  },
  async unconfirmTrip(id: string): Promise<void> {
    await http('DELETE', `/trips/${id}/confirmation`)
  },
  async removeTrip(id: string): Promise<void> {
    await http('DELETE', `/trips/${id}`)
  },

  // ── 예약 ──
  reservations: () => http<Reservation[]>('GET', '/reservations'),
  reserve: (r: Omit<Reservation, 'id' | 'status' | 'createdAt'>) =>
    http<Reservation>('POST', '/reservations', r),
  async changeReservation(
    id: string,
    patch: Pick<Reservation, 'vehicleId' | 'startAt' | 'endAt' | 'purpose'>
  ): Promise<void> {
    await http('PATCH', `/reservations/${id}`, patch)
  },
  async cancelReservation(id: string): Promise<void> {
    await http('POST', `/reservations/${id}/cancel`)
  },

  // ── 정비 ──
  maintPlans: () => http<MaintPlan[]>('GET', '/maint/plans'),
  maintLogs: () => http<MaintLog[]>('GET', '/maint/logs'),
  async setInterval(planId: string, intervalKm: number): Promise<void> {
    await http('PATCH', `/maint/plans/${planId}`, { intervalKm })
  },
  async addPlan(
    vehicleId: string,
    item: string,
    intervalKm: number
  ): Promise<void> {
    await http('POST', '/maint/plans', { vehicleId, item, intervalKm })
  },
  /** 교체 날짜를 입력하면 서버가 그 시점의 누적거리를 기준으로 초기화한다 */
  async replaceItem(
    vehicleId: string,
    item: string,
    date: string,
    note: string,
    odoOverride?: number
  ): Promise<void> {
    await http('POST', '/maint/logs', {
      vehicleId,
      item,
      date,
      note,
      odoOverride,
    })
  },

  // ── 설정 ──
  settings: () => http<Settings>('GET', '/settings'),
  async setUnitPrice(unitPrice: number): Promise<void> {
    await http('PUT', '/settings', { unitPrice })
  },

  async reset(): Promise<void> {
    await http('POST', '/reset')
    ready = null
    await ensureReady()
  },
}

export const api: typeof remoteApi =
  import.meta.env.VITE_API_MODE === 'local'
    ? (localApi as unknown as typeof remoteApi)
    : remoteApi
