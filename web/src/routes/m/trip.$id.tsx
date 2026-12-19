import { useEffect, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { HQ_NAME } from '@/data/master'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { dt, errMsg, nowLocal } from '@/lib/format'
import { useRefresh, useSettings, useTrips, useVehicles } from '@/lib/hooks'
import { fmtKm } from '@/lib/routes'
import type { Extra, Fuel, OdoReading, Trip } from '@/lib/types'
import { analyzeTrip, tripDistance, worst } from '@/lib/validators'
import { Button } from '@/components/ui/button'
import { confirmAsk } from '@/components/confirm'
import { IssueList } from '@/components/issue-list'
import {
  MField,
  MInput,
  MSection,
  MSelect,
  MTitle,
  OdoCapture,
  TripSteps,
} from '@/components/mobile'
import { TripStateBadge } from '@/components/status-badge'

export const Route = createFileRoute('/m/trip/$id')({ component: TripPage })

const num = (v: string) => (v === '' ? 0 : Math.max(0, +v))

function TripPage() {
  const { id } = Route.useParams()
  const trips = useTrips()
  const stored = trips.find((t) => t.id === id)
  if (!stored)
    return (
      <div className='py-16 text-center text-muted-foreground'>
        운행 기록을 찾을 수 없습니다
      </div>
    )
  return <Body key={stored.id + (stored.endAt ?? 'open')} trip={stored} />
}

function Body({ trip }: { trip: Trip }) {
  const trips = useTrips()
  const vehicles = useVehicles()
  const { unitPrice } = useSettings()
  const refresh = useRefresh()
  const navigate = useNavigate()
  const v = vehicles.find((x) => x.id === trip.vehicleId)
  const isOpen = !trip.endAt

  const [end, setEnd] = useState<OdoReading>(trip.end)
  const [fuel, setFuel] = useState<Fuel>(trip.fuel)
  const [extra, setExtra] = useState<Extra>(trip.extra)
  const [destination, setDestination] = useState(trip.destination)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const draft: Trip = {
    ...trip,
    destination,
    end,
    fuel,
    extra,
    endAt: trip.endAt ?? (end.finalValue != null ? nowLocal() : null),
  }
  const dist = tripDistance(draft)
  const issues = analyzeTrip(draft, trips).filter(
    (i) => i.code !== 'open' && !i.code.endsWith('-taken')
  )
  const blocking =
    end.finalValue != null &&
    trip.start.finalValue != null &&
    end.finalValue < trip.start.finalValue

  async function finish() {
    if (!end.photo) return toast.error('도착 계기판 사진을 찍어 주세요')
    if (end.finalValue == null)
      return toast.error('계기판 누적거리를 입력하세요')
    if (blocking)
      return toast.error('도착 거리가 출발 거리보다 작습니다. 값을 확인하세요')
    setSaving(true)
    try {
      await api.updateTrip(trip.id, {
        destination: destination.trim(),
        end,
        fuel,
        extra,
        endAt: nowLocal(),
      })
      await refresh()
      toast.success('운행을 종료했습니다')
      const place = destination.trim()
      const back =
        place &&
        place !== HQ_NAME &&
        (await confirmAsk({
          title: '본사로 복귀하시나요?',
          body: `${place}에서 ${HQ_NAME}까지, 같은 차량으로 복귀 운행을 이어서 기록합니다.`,
          action: '복귀 운행 시작',
          cancel: '아니요',
        }))
      if (back)
        navigate({
          to: '/m',
          search: {
            vehicleId: trip.vehicleId,
            origin: place,
            destination: HQ_NAME,
            tripType: trip.tripType,
            project: trip.project,
          },
        })
      else navigate({ to: '/m/history' })
    } catch (e) {
      toast.error(errMsg(e))
    } finally {
      setSaving(false)
    }
  }

  async function saveCosts() {
    setSaving(true)
    try {
      await api.updateTrip(trip.id, { fuel, extra })
      await refresh()
      toast.success('저장했습니다')
    } catch (e) {
      toast.error(errMsg(e))
    } finally {
      setSaving(false)
    }
  }

  async function cancelStart() {
    if (
      !(await confirmAsk({
        title: '출발 기록을 취소할까요?',
        body: '입력한 내용이 삭제됩니다.',
        action: '출발 취소',
        danger: true,
      }))
    )
      return
    await api.removeTrip(trip.id)
    await refresh()
    toast.success('출발 기록을 취소했습니다')
    navigate({ to: '/m' })
  }

  const costs = (
    <MSection title={isOpen ? '4. 비용 (선택)' : '비용'}>
      <div className='grid grid-cols-2 gap-3'>
        <MField label='주유량(L)'>
          <MInput
            type='number'
            inputMode='decimal'
            value={fuel.liters ?? ''}
            onChange={(e) =>
              setFuel({
                ...fuel,
                liters: e.target.value === '' ? null : +e.target.value,
              })
            }
          />
        </MField>
        <MField label='주유금액(원)'>
          <MInput
            type='number'
            inputMode='numeric'
            value={fuel.amount ?? ''}
            onChange={(e) =>
              setFuel({
                ...fuel,
                amount: e.target.value === '' ? null : +e.target.value,
              })
            }
          />
        </MField>
      </div>
      <MField label='결제수단'>
        <MSelect
          value={fuel.card ?? ''}
          onChange={(e) =>
            setFuel({
              ...fuel,
              card: (e.target.value || null) as Fuel['card'],
            })
          }
        >
          <option value=''>선택 안 함</option>
          <option value='법인'>법인카드</option>
          <option value='개인'>개인카드</option>
        </MSelect>
      </MField>
      <div className='grid grid-cols-2 gap-3'>
        <MField label='통행료(원)'>
          <MInput
            type='number'
            inputMode='numeric'
            value={extra.tollFee || ''}
            onChange={(e) =>
              setExtra({ ...extra, tollFee: num(e.target.value) })
            }
          />
        </MField>
        <MField label='주차비(원)'>
          <MInput
            type='number'
            inputMode='numeric'
            value={extra.parking || ''}
            onChange={(e) =>
              setExtra({ ...extra, parking: num(e.target.value) })
            }
          />
        </MField>
      </div>
    </MSection>
  )

  return (
    <>
      <Link
        to={isOpen ? '/m' : '/m/history'}
        className='flex items-center gap-1.5 pt-1 text-[15px] font-medium text-primary'
      >
        <ArrowLeft className='size-4' /> {isOpen ? '운행' : '내 기록'}
      </Link>
      <MTitle
        title={isOpen ? '도착 기록' : '운행 기록'}
        right={!isOpen && <TripStateBadge state={worst(issues)} />}
      />
      {isOpen && <TripSteps current={2} />}
      <MSection>
        <div className='text-xl font-semibold text-title'>
          {v?.plate} {v?.model}
        </div>
        <div className='text-muted-foreground'>
          {dt(trip.startAt)} 출발
          {trip.endAt ? ` → ${dt(trip.endAt).slice(11)} 도착` : ''}
        </div>
        <div className='flex items-baseline gap-2'>
          <span className='text-muted-foreground'>출발</span>
          <span className='tabular text-[22px] font-semibold text-title'>
            {trip.start.finalValue?.toLocaleString() ?? '확인 필요'}
          </span>
          <span className='text-muted-foreground'>km</span>
          {!isOpen && (
            <>
              <span className='ml-2 text-muted-foreground'>도착</span>
              <span className='tabular text-[22px] font-semibold text-title'>
                {trip.end.finalValue?.toLocaleString() ?? '-'}
              </span>
              <span className='text-muted-foreground'>km</span>
            </>
          )}
        </div>
      </MSection>

      {isOpen ? (
        <>
          <MSection title='1. 도착 계기판'>
            <OdoCapture title='계기판 사진' value={end} onChange={setEnd} />
            {dist != null && !blocking && (
              <div className='flex items-baseline gap-2'>
                <span className='text-muted-foreground'>이번 운행거리</span>
                <span className='tabular text-[28px] leading-9 font-semibold text-title'>
                  {dist.toLocaleString()}
                </span>
                <span className='text-muted-foreground'>km</span>
              </div>
            )}
            {trip.estimate && (
              <div className='text-[14px] text-muted-foreground'>
                출발 시 예상 경로 {fmtKm(trip.estimate.distanceMeters)} (참고용,
                공식 거리는 계기판 기준)
              </div>
            )}
            {issues.length > 0 && <IssueList issues={issues} />}
          </MSection>
          <MSection title='2. 목적지'>
            <MField label='목적지'>
              <MInput
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
              />
            </MField>
          </MSection>
          {costs}
          <Button
            className='h-[52px] text-base font-semibold'
            disabled={saving}
            onClick={finish}
          >
            운행 종료
          </Button>
          <Button
            variant='ghost'
            className='h-[52px] text-base font-semibold'
            onClick={cancelStart}
          >
            출발 기록 취소
          </Button>
        </>
      ) : (
        <>
          <MSection title='검증'>
            <div className='flex items-baseline gap-2'>
              <span className='text-muted-foreground'>운행거리</span>
              <span className='tabular text-[28px] leading-9 font-semibold text-title'>
                {dist?.toLocaleString() ?? '-'}
              </span>
              <span className='text-muted-foreground'>km</span>
              {trip.kind === 'personal' && dist != null && dist > 0 && (
                <span className='ml-auto text-muted-foreground'>
                  유류환산 {(dist * unitPrice).toLocaleString()}원
                </span>
              )}
            </div>
            <IssueList issues={issues} />
            {trip.confirmation && (
              <div className='text-[14px] text-muted-foreground'>
                관리자 확인 완료 · {trip.confirmation.by}{' '}
                {dt(trip.confirmation.at)}
              </div>
            )}
          </MSection>
          {costs}
          <Button
            variant='secondary'
            className='h-[52px] text-base font-semibold'
            disabled={saving}
            onClick={saveCosts}
          >
            비용 저장
          </Button>
        </>
      )}
    </>
  )
}
