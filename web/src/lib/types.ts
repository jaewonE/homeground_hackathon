export type VehicleKind = 'corporate' | 'personal'

export interface Vehicle {
  id: string
  plate: string
  model: string
  kind: VehicleKind
  /** 개인차량 소유자(사원 이름). 법인차량은 없음 */
  owner?: string
}

/** 계기판 한 장에서 읽은 누적 주행거리. 원본 사진 / 최초 AI 값 / 최종 값을 따로 보관한다. */
export interface OdoReading {
  photo: string | null
  /** 사진 해시(같은 사진 재사용 탐지) */
  photoHash?: string | null
  /** 최초 AI 인식값. 인식 실패는 null (0으로 저장하지 않는다) */
  aiValue: number | null
  aiConfidence: number | null
  aiAt?: string
  /** 사용자가 확인·수정한 최종값. 아직 없으면 null */
  finalValue: number | null
  /** 사진 촬영 시각(개인차량 증빙). 확인 불가면 null → '미확인' */
  takenAt: string | null
  uploadedAt: string | null
}

export type CardKind = '법인' | '개인'

export interface Fuel {
  liters: number | null
  amount: number | null
  card: CardKind | null
}

export interface Extra {
  tollFee: number
  parking: number
  daily: number
  holiday: number
  other: number
}

export interface Confirmation {
  by: string
  at: string
}

export interface Trip {
  id: string
  vehicleId: string
  kind: VehicleKind
  employee: string
  dept: string
  /** YYYY-MM-DDTHH:mm */
  startAt: string
  endAt: string | null
  start: OdoReading
  end: OdoReading
  destination: string
  /** 개인차량 정산용 */
  origin: string
  via: string
  vendor: string
  tripType: string
  account: string
  project: string
  docNo: string
  memo: string
  fuel: Fuel
  extra: Extra
  /** 출발 시 확인한 예상 경로(참고용). 공식 거리는 계기판 ODO 차이 */
  estimate?: { distanceMeters: number; durationSeconds: number; toll: number }
  confirmation?: Confirmation
  createdAt: string
}

export interface Reservation {
  id: string
  vehicleId: string
  employee: string
  dept: string
  /** YYYY-MM-DDTHH:mm */
  startAt: string
  endAt: string
  purpose: string
  status: 'active' | 'cancelled'
  createdAt: string
}

export interface MaintPlan {
  id: string
  vehicleId: string
  item: string
  intervalKm: number
}

export interface MaintLog {
  id: string
  vehicleId: string
  item: string
  /** 교체 날짜 YYYY-MM-DD */
  date: string
  /** 교체 시점 누적거리 */
  odo: number
  note: string
}

export interface Settings {
  /** 개인차량 유류 환산 단가(원/km) */
  unitPrice: number
}

export interface Store {
  vehicles: Vehicle[]
  trips: Trip[]
  reservations: Reservation[]
  maintPlans: MaintPlan[]
  maintLogs: MaintLog[]
  settings: Settings
}
