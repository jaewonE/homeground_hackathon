import { useMemo, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { EMPLOYEES, PROJECTS, TRIP_TYPES } from '@/data/master'
import { ChevronRight, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { agoText, dt, errMsg, nowLocal } from '@/lib/format'
import { useRefresh, useTrips, useVehicles } from '@/lib/hooks'
import { emptyReading } from '@/lib/ocr'
import { estimateRoute, fmtKm, fmtMin, type RouteEstimate } from '@/lib/routes'
import { useSession } from '@/lib/session'
import type { OdoReading, Trip, VehicleKind } from '@/lib/types'
import { currentOdo, lastLocation, recentValues } from '@/lib/validators'
import { Button } from '@/components/ui/button'
import { Banner } from '@/components/issue-list'
import {
  MField,
  MInput,
  MSection,
  MSelect,
  MTitle,
  OdoCapture,
  Suggest,
  Segment,
  TripSteps,
} from '@/components/mobile'

/** 복귀 운행처럼 값이 미리 채워진 출발 화면을 열 때 쓰는 주소 값 */
interface Prefill {
  vehicleId?: string
  origin?: string
  destination?: string
  tripType?: string
  project?: string
}
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

export const Route = createFileRoute('/m/')({
  component: MobileHome,
  validateSearch: (s: Record<string, unknown>): Prefill => ({
    vehicleId: str(s.vehicleId),
    origin: str(s.origin),
    destination: str(s.destination),
    tripType: str(s.tripType),
    project: str(s.project),
  }),
})

const noFuel = { liters: null, amount: null, card: null }
const noExtra = { tollFee: 0, parking: 0, daily: 0, holiday: 0, other: 0 }

function MobileHome() {
  const name = useSession((s) => s.name)
  const trips = useTrips()
  const open = trips.find((t) => t.employee === name && !t.endAt)
  return open ? <Running trip={open} /> : <StartForm />
}

/** 운행 중인 기록이 있으면 새 운행 대신 도착 기록으로 안내 */
function Running({ trip }: { trip: Trip }) {
  const vehicles = useVehicles()
  const v = vehicles.find((x) => x.id === trip.vehicleId)
  return (
    <>
      <MTitle title='운행 중' />
      <TripSteps current={1} />
      <MSection>
        <div className='flex items-start justify-between gap-3'>
          <div>
            <div className='text-xl font-semibold text-title'>
              {v?.plate} {v?.model}
            </div>
            <div className='text-muted-foreground'>
              {dt(trip.startAt)} 출발 → {trip.destination || '목적지 미입력'}
            </div>
          </div>
        </div>
        <div className='flex items-baseline gap-2'>
          <span className='text-muted-foreground'>출발 계기판</span>
          <span className='tabular text-[28px] leading-9 font-semibold text-title'>
            {trip.start.finalValue?.toLocaleString() ?? '확인 필요'}
          </span>
          <span className='text-muted-foreground'>km</span>
        </div>
        <Button asChild className='h-[52px] text-base font-semibold'>
          <Link to='/m/trip/$id' params={{ id: trip.id }}>
            도착 기록하기 <ChevronRight />
          </Link>
        </Button>
      </MSection>
    </>
  )
}

function StartForm() {
  const { name } = useSession()
  const dept = EMPLOYEES.find((e) => e.name === name)?.dept ?? ''
  const vehicles = useVehicles()
  const trips = useTrips()
  const refresh = useRefresh()
  const navigate = useNavigate()

  const pre = Route.useSearch()
  const [kindSel, setKind] = useState<VehicleKind | null>(null)
  const [vehicleId, setVehicleId] = useState(pre.vehicleId ?? '')
  // 복귀 운행처럼 차량이 미리 정해져 있으면 그 차량의 종류를 따른다
  const kind: VehicleKind =
    kindSel ?? vehicles.find((v) => v.id === vehicleId)?.kind ?? 'corporate'
  const [start, setStart] = useState<OdoReading>(emptyReading())
  const [origin, setOrigin] = useState(pre.origin ?? '')
  const [destination, setDestination] = useState(pre.destination ?? '')
  const [tripType, setTripType] = useState(pre.tripType ?? TRIP_TYPES[0])
  const [project, setProject] = useState(pre.project ?? '')
  const [plate, setPlate] = useState('')
  const [model, setModel] = useState('')
  const [saving, setSaving] = useState(false)
  const [est, setEst] = useState<RouteEstimate | null>(null)
  const [estBusy, setEstBusy] = useState(false)
  const [estErr, setEstErr] = useState('')

  const list = vehicles.filter((v) =>
    kind === 'corporate' ? v.kind === 'corporate' : v.owner === name
  )
  const inUse = (id: string) =>
    trips.find((t) => t.vehicleId === id && !t.endAt)
  const cur = vehicleId ? currentOdo(vehicleId, trips) : 0
  const placeSet = useMemo(
    () => recentValues(trips, name, (t) => [t.destination, t.origin]),
    [trips, name]
  )
  const originSet = useMemo(() => {
    const here = vehicleId ? lastLocation(vehicleId, trips)?.place : undefined
    return here ? [here, ...placeSet.filter((p) => p !== here)] : placeSet
  }, [vehicleId, trips, placeSet])
  const destSet = useMemo(
    () => recentValues(trips, name, (t) => [t.destination]),
    [trips, name]
  )
  const projectSet = useMemo(
    () =>
      recentValues(trips, name, (t) => [t.project]).filter(
        (p) => PROJECTS.includes(p) && p !== '(해당 없음)'
      ),
    [trips, name]
  )
  const gap = useMemo(() => {
    const v = start.finalValue
    if (v == null || !cur) return null
    if (v < cur)
      return {
        sev: 'error' as const,
        msg: `직전 기록(${cur.toLocaleString()}km)보다 작습니다. 사진과 값을 다시 확인하세요`,
      }
    if (v !== cur && kind === 'corporate')
      return {
        sev: 'warn' as const,
        msg: `직전 도착 ODO(${cur.toLocaleString()}km)와 ${(v - cur).toLocaleString()}km 차이가 있습니다`,
      }
    return null
  }, [start.finalValue, cur, kind])

  async function addPersonal() {
    try {
      const v = await api.addVehicle({
        plate,
        model,
        kind: 'personal',
        owner: name,
      })
      setPlate('')
      setModel('')
      setVehicleId(v.id)
      await refresh()
      toast.success('개인차량을 등록했습니다')
    } catch (e) {
      toast.error(errMsg(e))
    }
  }

  const missing = !vehicleId
    ? '차량을 선택하세요'
    : !start.photo
      ? '출발 계기판 사진을 찍어 주세요'
      : start.finalValue == null
        ? '계기판 누적거리를 입력하세요'
        : !destination.trim()
          ? '목적지를 입력하세요'
          : ''

  async function checkRoute() {
    setEstBusy(true)
    setEstErr('')
    setEst(null)
    try {
      setEst(await estimateRoute(origin.trim(), destination.trim()))
    } catch (e) {
      setEstErr(errMsg(e))
    } finally {
      setEstBusy(false)
    }
  }

  async function submit() {
    if (missing) return toast.error(missing)
    setSaving(true)
    try {
      const t = await api.addTrip({
        vehicleId,
        kind,
        employee: name,
        dept,
        startAt: nowLocal(),
        endAt: null,
        start,
        end: emptyReading(),
        destination: destination.trim(),
        origin: origin.trim(),
        via: '',
        vendor: '',
        tripType,
        account: kind === 'personal' ? '여비교통비' : '',
        project: project === '(해당 없음)' ? '' : project,
        docNo: '',
        memo: '',
        fuel: noFuel,
        extra: noExtra,
        estimate: est
          ? {
              distanceMeters: est.distanceMeters,
              durationSeconds: est.durationSeconds,
              toll: est.toll,
            }
          : undefined,
      })
      await refresh()
      toast.success('운행을 시작했습니다. 안전운전하세요')
      navigate({ to: '/m/trip/$id', params: { id: t.id } })
    } catch (e) {
      toast.error(errMsg(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <MTitle title='운행 시작' />
      <TripSteps current={0} />
      <MSection title='1. 차량'>
        <Segment
          options={[
            { key: 'corporate', label: '법인차량' },
            { key: 'personal', label: '개인차량' },
          ]}
          value={kind}
          onChange={(k) => {
            setKind(k)
            setVehicleId('')
          }}
        />
        {list.length === 0 && kind === 'personal' && (
          <div className='text-muted-foreground'>
            등록된 개인차량이 없습니다. 아래에서 등록하세요.
          </div>
        )}
        <div className='flex flex-col gap-2'>
          {list.map((v) => {
            const busy = inUse(v.id)
            const on = vehicleId === v.id
            const loc = lastLocation(v.id, trips)
            return (
              <button
                key={v.id}
                type='button'
                disabled={!!busy}
                onClick={() => setVehicleId(v.id)}
                className={`flex min-h-[52px] items-center justify-between gap-3 rounded-xl border px-4 py-2 text-left transition-colors duration-150 disabled:opacity-55 ${
                  on
                    ? 'border-primary bg-primary/10'
                    : 'border-border bg-white/60'
                }`}
              >
                <span className='flex min-w-0 flex-col'>
                  <span className='flex items-baseline gap-2'>
                    <span className='text-base font-semibold text-title'>
                      {v.plate}
                    </span>
                    <span className='text-[14px] text-muted-foreground'>
                      {v.model}
                    </span>
                  </span>
                  {!busy && (
                    <span className='truncate text-[13px] text-muted-foreground'>
                      {loc
                        ? `현재 ${loc.place} · ${agoText(loc.at)}`
                        : '운행 기록 없음'}
                    </span>
                  )}
                </span>
                {busy && (
                  <span className='text-[13px] font-semibold text-danger-fg'>
                    {busy.employee} 운행 중
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {kind === 'personal' && (
          <div className='flex flex-col gap-3 border-t border-border pt-4'>
            <MField label='개인차량 등록'>
              <MInput
                placeholder='차량 번호 (예: 77마1234)'
                value={plate}
                onChange={(e) => setPlate(e.target.value)}
              />
            </MField>
            <MInput
              placeholder='차종 (예: 그랜저)'
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
            <Button
              variant='secondary'
              className='h-[52px] text-base font-semibold'
              disabled={!plate.trim() || !model.trim()}
              onClick={addPersonal}
            >
              <Plus /> 등록
            </Button>
          </div>
        )}
      </MSection>

      <MSection title='2. 출발 계기판'>
        {vehicleId && (
          <div className='flex items-baseline justify-between rounded-xl bg-secondary px-4 py-3'>
            <span className='text-[14px] text-muted-foreground'>
              직전 도착 계기판
            </span>
            <span className='text-base font-semibold text-title'>
              {cur ? `${cur.toLocaleString()}km` : '기록 없음'}
            </span>
          </div>
        )}
        <OdoCapture title='계기판 사진' value={start} onChange={setStart} />
        {gap && <Banner severity={gap.sev}>{gap.msg}</Banner>}
      </MSection>

      <MSection title='3. 운행 정보'>
        <MField label='출발지'>
          <MInput
            placeholder='주소 또는 장소명 (예: 오창)'
            value={origin}
            onChange={(e) => {
              setOrigin(e.target.value)
              setEst(null)
            }}
          />
          <Suggest
            items={originSet}
            value={origin}
            onPick={(v) => {
              setOrigin(v)
              setEst(null)
            }}
          />
        </MField>
        <MField label='목적지'>
          <MInput
            placeholder='주소 또는 장소명 (예: 용인 고객사)'
            value={destination}
            onChange={(e) => {
              setDestination(e.target.value)
              setEst(null)
            }}
          />
          <Suggest
            items={destSet}
            value={destination}
            onPick={(v) => {
              setDestination(v)
              setEst(null)
            }}
          />
        </MField>
        <Button
          variant='secondary'
          className='h-[52px] text-base font-semibold'
          disabled={!origin.trim() || !destination.trim() || estBusy}
          onClick={checkRoute}
        >
          {estBusy ? '경로 확인 중…' : '예상 경로 확인'}
        </Button>
        {est && (
          <Banner severity='info'>
            예상 {fmtKm(est.distanceMeters)} · {fmtMin(est.durationSeconds)}
            {est.toll > 0 ? ` · 통행료 ${est.toll.toLocaleString()}원` : ''}
            <span className='block opacity-80'>
              {est.origin.address} → {est.destination.address}
            </span>
          </Banner>
        )}
        {estErr && <Banner severity='warn'>{estErr}</Banner>}
        <MField label='구분'>
          <MSelect
            value={tripType}
            onChange={(e) => setTripType(e.target.value)}
          >
            {TRIP_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </MSelect>
        </MField>
        <MField label='프로젝트'>
          <MSelect value={project} onChange={(e) => setProject(e.target.value)}>
            <option value=''>선택 안 함</option>
            {projectSet.length > 0 && (
              <optgroup label='최근 사용'>
                {projectSet.map((p) => (
                  <option key={`r-${p}`}>{p}</option>
                ))}
              </optgroup>
            )}
            <optgroup label='전체'>
              {PROJECTS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </optgroup>
          </MSelect>
        </MField>
      </MSection>

      <Button
        className='h-[52px] text-base font-semibold'
        disabled={saving}
        onClick={submit}
        aria-disabled={!!missing}
      >
        운행 시작
      </Button>
      {missing && (
        <p className='-mt-2 text-center text-[14px] text-muted-foreground'>
          {missing}
        </p>
      )}
    </>
  )
}
