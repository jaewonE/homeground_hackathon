import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { EMPLOYEES } from '@/data/master'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { dt, errMsg, spanText } from '@/lib/format'
import { useRefresh, useReservations, useVehicles } from '@/lib/hooks'
import { useSession } from '@/lib/session'
import { overlaps } from '@/lib/validators'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { confirmAsk } from '@/components/confirm'
import { SpanHint } from '@/components/form'
import { MField, MInput, MSection, MTitle } from '@/components/mobile'

export const Route = createFileRoute('/m/reservations')({
  component: Reservations,
})

const pad = (n: number) => String(n).padStart(2, '0')
function tomorrow(h: number) {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(h)}:00`
}

function Reservations() {
  const name = useSession((s) => s.name)
  const dept = EMPLOYEES.find((e) => e.name === name)?.dept ?? ''
  const vehicles = useVehicles().filter((v) => v.kind === 'corporate')
  const all = useReservations()
  const refresh = useRefresh()

  const [startAt, setStartAt] = useState(tomorrow(9))
  const [endAt, setEndAt] = useState(tomorrow(18))
  const [vehicleId, setVehicleId] = useState('')
  const [purpose, setPurpose] = useState('')

  const active = all.filter((r) => r.status === 'active')
  const validRange = !!startAt && !!endAt && endAt > startAt
  const availability = useMemo(
    () =>
      vehicles.map((v) => ({
        v,
        hit: validRange
          ? active.find(
              (r) =>
                r.vehicleId === v.id &&
                overlaps(r.startAt, r.endAt, startAt, endAt)
            )
          : undefined,
      })),
    [vehicles, active, startAt, endAt, validRange]
  )
  const mine = active.filter(
    (r) =>
      r.employee === name && r.endAt >= new Date().toISOString().slice(0, 16)
  )

  async function submit() {
    try {
      if (!vehicleId) throw new Error('차량을 선택하세요')
      await api.reserve({
        vehicleId,
        employee: name,
        dept,
        startAt,
        endAt,
        purpose,
      })
      toast.success('예약을 등록했습니다')
      setPurpose('')
      setVehicleId('')
      await refresh()
    } catch (e) {
      toast.error(errMsg(e))
    }
  }

  const plate = (id: string) => {
    const v = vehicles.find((x) => x.id === id)
    return v ? `${v.plate} ${v.model}` : id
  }

  return (
    <>
      <MTitle title='법인차량 예약' />
      <MSection title='예약 등록'>
        <MField label='시작'>
          <MInput
            type='datetime-local'
            value={startAt}
            onChange={(e) => setStartAt(e.target.value)}
          />
        </MField>
        <SpanHint startAt={startAt} endAt={endAt} />
        <MField label='종료'>
          <MInput
            type='datetime-local'
            value={endAt}
            onChange={(e) => setEndAt(e.target.value)}
          />
        </MField>
        <div>
          <div className='mb-1.5 text-base leading-6 font-medium text-title'>
            차량 · 이 시간대 예약 가능 여부
          </div>
          <div className='flex flex-col gap-2'>
            {availability.map(({ v, hit }) => (
              <button
                key={v.id}
                type='button'
                disabled={!!hit}
                onClick={() => setVehicleId(v.id)}
                className={`flex h-[52px] items-center justify-between rounded-xl border px-4 text-left transition-colors duration-150 disabled:opacity-60 ${
                  vehicleId === v.id
                    ? 'border-primary bg-primary/10'
                    : 'border-border bg-white/60'
                }`}
              >
                <span className='flex items-baseline gap-2'>
                  <span className='text-base font-semibold text-title'>
                    {v.plate}
                  </span>
                  <span className='text-[14px] text-muted-foreground'>
                    {v.model}
                  </span>
                </span>
                {hit ? (
                  <Badge variant='danger'>{hit.employee} 예약중</Badge>
                ) : (
                  <Badge variant='success'>예약 가능</Badge>
                )}
              </button>
            ))}
          </div>
        </div>
        <MField label='사용 목적'>
          <MInput
            placeholder='예: 고객사 방문(오창)'
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
          />
        </MField>
        <Button className='h-[52px] text-base font-semibold' onClick={submit}>
          예약하기
        </Button>
      </MSection>

      <MSection title='내 예약'>
        {mine.length === 0 ? (
          <div className='text-muted-foreground'>예정된 예약이 없습니다</div>
        ) : (
          <ul className='flex flex-col divide-y divide-border'>
            {mine.map((r) => (
              <li
                key={r.id}
                className='flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0'
              >
                <div className='min-w-0'>
                  <div className='font-semibold text-title'>
                    {plate(r.vehicleId)}
                  </div>
                  <div className='tabular text-[14px] text-muted-foreground'>
                    {dt(r.startAt)} → {dt(r.endAt).slice(5)} ·{' '}
                    {spanText(r.startAt, r.endAt) ?? '-'}
                  </div>
                  {r.purpose && (
                    <div className='truncate text-[14px]'>{r.purpose}</div>
                  )}
                </div>
                <Button
                  variant='outline'
                  className='h-11'
                  onClick={async () => {
                    if (
                      !(await confirmAsk({
                        title: `${plate(r.vehicleId)} 예약을 취소할까요?`,
                        action: '예약 취소',
                        danger: true,
                      }))
                    )
                      return
                    await api.cancelReservation(r.id)
                    toast.success('예약을 취소했습니다')
                    await refresh()
                  }}
                >
                  취소
                </Button>
              </li>
            ))}
          </ul>
        )}
      </MSection>
    </>
  )
}
