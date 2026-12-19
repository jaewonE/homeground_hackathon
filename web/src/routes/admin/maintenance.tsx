import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { SERVICE_ITEMS } from '@/data/master'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { errMsg, km } from '@/lib/format'
import {
  useMaintLogs,
  useMaintPlans,
  useRefresh,
  useTrips,
  useVehicles,
} from '@/lib/hooks'
import { currentOdo, maintState } from '@/lib/validators'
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
import { Field, NativeSelect } from '@/components/form'
import { Banner } from '@/components/issue-list'
import { MaintBadge } from '@/components/status-badge'

export const Route = createFileRoute('/admin/maintenance')({
  component: Maintenance,
})

const today = () => new Date().toISOString().slice(0, 10)

function Maintenance() {
  const vehicles = useVehicles().filter((v) => v.kind === 'corporate')
  const plans = useMaintPlans()
  const logs = useMaintLogs()
  const trips = useTrips()
  const refresh = useRefresh()
  const [vid, setVid] = useState('')
  const [dates, setDates] = useState<Record<string, string>>({})
  const [intervals, setIntervals] = useState<Record<string, string>>({})
  const [newItem, setNewItem] = useState(SERVICE_ITEMS[0])
  const [newInterval, setNewInterval] = useState('10000')

  const states = useMemo(() => {
    const order = { over: 0, soon: 1, ok: 2 } as const
    return plans
      .filter((p) => !vid || p.vehicleId === vid)
      .map((p) => ({
        p,
        cur: currentOdo(p.vehicleId, trips),
        s: maintState(p, logs, currentOdo(p.vehicleId, trips)),
      }))
      .sort(
        (a, b) =>
          order[a.s.level] - order[b.s.level] || a.s.remaining - b.s.remaining
      )
  }, [plans, logs, trips, vid])
  const alerts = states.filter((x) => x.s.level !== 'ok')
  const vname = (id: string) => {
    const v = vehicles.find((x) => x.id === id)
    return v ? `${v.plate} · ${v.model}` : '-'
  }
  const run = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn()
      toast.success(ok)
      await refresh()
    } catch (e) {
      toast.error(errMsg(e))
    }
  }

  return (
    <>
      <PageHeader title='정비 관리'>
        <NativeSelect
          className='w-64'
          value={vid}
          onChange={(e) => setVid(e.target.value)}
        >
          <option value=''>전체 차량</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.plate} · {v.model}
            </option>
          ))}
        </NativeSelect>
      </PageHeader>
      <div className='flex flex-col gap-6'>
        <section className='glass'>
          <SectionHeader title='소모품 교체 현황' />

          {alerts.length > 0 && (
            <ul className='mb-5 flex flex-col gap-2'>
              {alerts.map(({ p, s }) => (
                <li key={p.id}>
                  <Banner severity={s.level === 'over' ? 'error' : 'warn'}>
                    {vname(p.vehicleId)} · {p.item} —{' '}
                    {s.level === 'over'
                      ? `교체 주기를 ${km(-s.remaining)}km 초과했습니다`
                      : `교체까지 ${km(s.remaining)}km 남았습니다`}
                  </Banner>
                </li>
              ))}
            </ul>
          )}

          {states.length === 0 ? (
            <Empty>정비 항목이 없습니다</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>차량</TableHead>
                  <TableHead>항목</TableHead>
                  <TableHead className='text-right'>교체 주기(km)</TableHead>
                  <TableHead>마지막 교체</TableHead>
                  <TableHead className='text-right'>현재 누적(km)</TableHead>
                  <TableHead className='min-w-[180px]'>
                    교체 주기 사용
                  </TableHead>
                  <TableHead className='text-right'>남은 거리(km)</TableHead>
                  <TableHead>상태</TableHead>
                  <TableHead>교체 날짜 입력 (누적거리 초기화)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {states.map(({ p, cur, s }) => (
                  <TableRow key={p.id}>
                    <TableCell className='font-medium text-title'>
                      {vname(p.vehicleId)}
                    </TableCell>
                    <TableCell>{p.item}</TableCell>
                    <TableCell>
                      <div className='flex items-center justify-end gap-1'>
                        <Input
                          className='h-8 w-24 text-right'
                          type='number'
                          value={intervals[p.id] ?? p.intervalKm}
                          onChange={(e) =>
                            setIntervals({
                              ...intervals,
                              [p.id]: e.target.value,
                            })
                          }
                          onBlur={() => {
                            const v = intervals[p.id]
                            if (v != null && Number(v) !== p.intervalKm)
                              run(
                                () => api.setInterval(p.id, Number(v)),
                                '교체 주기를 변경했습니다'
                              )
                          }}
                        />
                      </div>
                    </TableCell>
                    <TableCell className='tabular text-[14px]'>
                      {s.last ? `${s.last.date} · ${km(s.last.odo)}km` : '-'}
                    </TableCell>
                    <TableCell className='tabular text-right'>
                      {km(cur)}
                    </TableCell>
                    <TableCell>
                      <div className='flex items-center gap-3'>
                        <div className='h-2 w-28 overflow-hidden rounded-full bg-secondary'>
                          <div
                            className='h-full rounded-full'
                            style={{
                              width: `${Math.min(100, (s.used / p.intervalKm) * 100)}%`,
                              background:
                                s.level === 'over'
                                  ? '#DC2626'
                                  : s.level === 'soon'
                                    ? '#F59E0B'
                                    : '#003B90',
                            }}
                          />
                        </div>
                        <span className='tabular text-[14px] text-muted-foreground'>
                          {km(s.used)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell
                      className={`tabular text-right font-semibold ${s.remaining <= 0 ? 'text-danger-fg' : 'text-title'}`}
                    >
                      {km(s.remaining)}
                    </TableCell>
                    <TableCell>
                      <MaintBadge level={s.level} />
                    </TableCell>
                    <TableCell>
                      <div className='flex gap-2'>
                        <Input
                          className='h-8 w-40'
                          type='date'
                          value={dates[p.id] ?? today()}
                          onChange={(e) =>
                            setDates({ ...dates, [p.id]: e.target.value })
                          }
                        />
                        <Button
                          size='sm'
                          onClick={() =>
                            run(
                              () =>
                                api.replaceItem(
                                  p.vehicleId,
                                  p.item,
                                  dates[p.id] ?? today(),
                                  '정기 교체'
                                ),
                              `${p.item} 교체 이력을 저장하고 누적거리를 초기화했습니다`
                            )
                          }
                        >
                          교체 완료
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className='mt-5 flex flex-wrap items-end gap-3 border-t border-border pt-4'>
            <Field label='항목 추가' className='w-44'>
              <NativeSelect
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
              >
                {SERVICE_ITEMS.map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label='교체 주기(km)' className='w-36'>
              <Input
                type='number'
                value={newInterval}
                onChange={(e) => setNewInterval(e.target.value)}
              />
            </Field>
            <Button
              variant='secondary'
              disabled={!vid}
              title={vid ? '' : '차량을 선택하세요'}
              onClick={() =>
                run(
                  () => api.addPlan(vid, newItem, Number(newInterval)),
                  '정비 항목을 추가했습니다'
                )
              }
            >
              선택한 차량에 추가
            </Button>
          </div>
        </section>

        <section className='glass'>
          <SectionHeader title='정비 이력' />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>교체 날짜</TableHead>
                <TableHead>차량</TableHead>
                <TableHead>항목</TableHead>
                <TableHead className='text-right'>교체 시 누적(km)</TableHead>
                <TableHead>비고</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...logs]
                .filter((l) => !vid || l.vehicleId === vid)
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className='tabular'>{l.date}</TableCell>
                    <TableCell>{vname(l.vehicleId)}</TableCell>
                    <TableCell>{l.item}</TableCell>
                    <TableCell className='tabular text-right'>
                      {km(l.odo)}
                    </TableCell>
                    <TableCell>{l.note}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </section>
      </div>
    </>
  )
}
