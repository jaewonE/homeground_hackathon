import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { dt, errMsg, spanText } from '@/lib/format'
import { useRefresh, useReservations, useVehicles } from '@/lib/hooks'
import type { Reservation } from '@/lib/types'
import { overlaps } from '@/lib/validators'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Empty, PageHeader, SectionHeader } from '@/components/app-shell'
import { confirmAsk } from '@/components/confirm'
import { Field, NativeSelect, SpanHint, Two } from '@/components/form'

const tomorrow = (h: number) => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(h)}:00`
}

/** 사원: 예약 조회·등록·변경·취소(본인 것). 관리자: 차량별 현황 조회·모든 예약 취소. */
export function ReservationPanel({
  mode,
  name,
  dept,
}: {
  mode: 'employee' | 'admin'
  name: string
  dept: string
}) {
  const vehicles = useVehicles().filter((v) => v.kind === 'corporate')
  const all = useReservations()
  const refresh = useRefresh()
  const [vehicleId, setVehicleId] = useState('')
  const [startAt, setStartAt] = useState(tomorrow(9))
  const [endAt, setEndAt] = useState(tomorrow(18))
  const [purpose, setPurpose] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [fv, setFv] = useState('')
  const [showCancelled, setShowCancelled] = useState(false)

  const active = all.filter((r) => r.status === 'active')
  const plate = (id: string) => {
    const v = vehicles.find((x) => x.id === id)
    return v ? `${v.plate} · ${v.model}` : '-'
  }

  // 입력한 시간대의 차량별 예약 가능 여부
  const availability = useMemo(
    () =>
      vehicles.map((v) => {
        const hit =
          startAt && endAt && endAt > startAt
            ? active.find(
                (r) =>
                  r.vehicleId === v.id &&
                  overlaps(r.startAt, r.endAt, startAt, endAt)
              )
            : undefined
        return { v, hit }
      }),
    [vehicles, active, startAt, endAt]
  )

  async function submit() {
    try {
      if (!vehicleId) throw new Error('차량을 선택하세요')
      if (editing) {
        await api.changeReservation(editing, {
          vehicleId,
          startAt,
          endAt,
          purpose,
        })
        toast.success('예약을 변경했습니다')
      } else {
        await api.reserve({
          vehicleId,
          employee: name,
          dept,
          startAt,
          endAt,
          purpose,
        })
        toast.success('예약을 등록했습니다')
      }
      setEditing(null)
      setPurpose('')
      await refresh()
    } catch (e) {
      toast.error(errMsg(e))
    }
  }

  const shown = all.filter(
    (r) =>
      (showCancelled || r.status === 'active') &&
      (!fv || r.vehicleId === fv) &&
      (mode === 'admin' || true)
  )
  const canEdit = (r: Reservation) =>
    r.status === 'active' && (mode === 'admin' || r.employee === name)

  return (
    <>
      <PageHeader title={mode === 'admin' ? '예약' : '법인차량 예약'} />
      <div
        className={`grid gap-6 ${mode === 'employee' ? 'lg:grid-cols-[400px_minmax(0,1fr)]' : ''}`}
      >
        {mode === 'employee' && (
          <section className='glass flex flex-col gap-4 self-start'>
            <h2 className='text-xl'>{editing ? '예약 변경' : '예약 등록'}</h2>
            <Field label='시작'>
              <Input
                type='datetime-local'
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
              />
            </Field>
            <SpanHint startAt={startAt} endAt={endAt} />
            <Field label='종료'>
              <Input
                type='datetime-local'
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
              />
            </Field>
            <div>
              <div className='mb-1.5 text-base leading-6 font-medium text-title'>
                차량 · 이 시간대 예약 가능 여부
              </div>
              <div className='flex flex-col gap-2'>
                {availability.map(({ v, hit }) => (
                  <button
                    key={v.id}
                    type='button'
                    disabled={!!hit && hit.id !== editing}
                    onClick={() => setVehicleId(v.id)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-[14px] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
                      vehicleId === v.id
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-white/60 hover:bg-secondary'
                    }`}
                  >
                    <span className='font-medium text-title'>
                      {v.plate} · {v.model}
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
            <Field label='사용 목적'>
              <Input
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder='예: 고객사 방문(오창)'
              />
            </Field>
            <div className='flex gap-2'>
              <Button className='flex-1' onClick={submit}>
                {editing ? '변경 저장' : '예약하기'}
              </Button>
              {editing && (
                <Button
                  variant='secondary'
                  onClick={() => {
                    setEditing(null)
                    setPurpose('')
                  }}
                >
                  취소
                </Button>
              )}
            </div>
          </section>
        )}

        <section className='glass'>
          <SectionHeader
            title={mode === 'admin' ? '차량별 예약 현황' : '예약 현황'}
          >
            <label className='flex items-center gap-2 text-[14px] text-muted-foreground'>
              <input
                type='checkbox'
                checked={showCancelled}
                onChange={(e) => setShowCancelled(e.target.checked)}
              />{' '}
              취소 내역 포함
            </label>
            <NativeSelect
              className='w-56'
              value={fv}
              onChange={(e) => setFv(e.target.value)}
            >
              <option value=''>전체 차량</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate} · {v.model}
                </option>
              ))}
            </NativeSelect>
          </SectionHeader>
          {shown.length === 0 ? (
            <Empty>예약이 없습니다</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>차량</TableHead>
                  <TableHead>예약 시간</TableHead>
                  <TableHead>예약자</TableHead>
                  <TableHead>사용 목적</TableHead>
                  <TableHead>상태</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((r) => (
                  <TableRow
                    key={r.id}
                    className={r.status === 'cancelled' ? 'opacity-55' : ''}
                  >
                    <TableCell className='font-medium text-title'>
                      {plate(r.vehicleId)}
                    </TableCell>
                    <TableCell className='tabular'>
                      <Two
                        a={dt(r.startAt)}
                        b={`→ ${r.endAt.slice(0, 10) === r.startAt.slice(0, 10) ? r.endAt.slice(11, 16) : dt(r.endAt)} · ${spanText(r.startAt, r.endAt) ?? '-'}`}
                      />
                    </TableCell>
                    <TableCell>
                      {r.employee}{' '}
                      <span className='text-muted-foreground'>· {r.dept}</span>
                      {r.employee === name && mode === 'employee' && (
                        <Badge variant='info' className='ml-2'>
                          내 예약
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{r.purpose || '-'}</TableCell>
                    <TableCell>
                      {r.status === 'active' ? (
                        <Badge variant='success'>예약</Badge>
                      ) : (
                        <Badge variant='neutral'>취소됨</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className='flex justify-end gap-2'>
                        {canEdit(r) && mode === 'employee' && (
                          <Button
                            size='sm'
                            variant='secondary'
                            onClick={() => {
                              setEditing(r.id)
                              setVehicleId(r.vehicleId)
                              setStartAt(r.startAt)
                              setEndAt(r.endAt)
                              setPurpose(r.purpose)
                              window.scrollTo({ top: 0, behavior: 'smooth' })
                            }}
                          >
                            변경
                          </Button>
                        )}
                        {canEdit(r) && (
                          <Button
                            size='sm'
                            variant='outline'
                            onClick={async () => {
                              if (
                                !(await confirmAsk({
                                  title: `${plate(r.vehicleId)} ${dt(r.startAt)} 예약을 취소할까요?`,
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
                            예약 취소
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      </div>
    </>
  )
}
