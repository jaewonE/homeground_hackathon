import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { km, won } from '@/lib/format'
import { useTrips, useVehicles } from '@/lib/hooks'
import { validDistance } from '@/lib/validators'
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
import { Field } from '@/components/form'

export const Route = createFileRoute('/admin/stats')({ component: Stats })

function Stats() {
  const vehicles = useVehicles()
  const trips = useTrips()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const data = useMemo(() => {
    const inRange = trips.filter(
      (t) =>
        (!from || t.startAt.slice(0, 10) >= from) &&
        (!to || t.startAt.slice(0, 10) <= to)
    )
    return vehicles.map((v) => {
      const ts = inRange.filter((t) => t.vehicleId === v.id)
      const users = new Map<
        string,
        { n: number; first: string; last: string }
      >()
      for (const t of ts) {
        const u = users.get(t.employee) ?? {
          n: 0,
          first: t.startAt,
          last: t.startAt,
        }
        u.n++
        if (t.startAt < u.first) u.first = t.startAt
        if (t.startAt > u.last) u.last = t.startAt
        users.set(t.employee, u)
      }
      const fuelTrips = ts.filter(
        (t) => t.fuel.liters != null || t.fuel.amount != null
      )
      const by = (c: '법인' | '개인') =>
        fuelTrips
          .filter((t) => t.fuel.card === c)
          .reduce((a, t) => a + (t.fuel.amount ?? 0), 0)
      const dates = ts.map((t) => t.startAt.slice(0, 10)).sort()
      return {
        v,
        count: ts.length,
        dist: ts.reduce((a, t) => a + validDistance(t), 0),
        users: [...users.entries()].sort((a, b) => b[1].n - a[1].n),
        period: dates.length ? `${dates[0]} ~ ${dates[dates.length - 1]}` : '-',
        liters: fuelTrips.reduce((a, t) => a + (t.fuel.liters ?? 0), 0),
        amount: fuelTrips.reduce((a, t) => a + (t.fuel.amount ?? 0), 0),
        corp: by('법인'),
        pers: by('개인'),
        noCard: fuelTrips.filter((t) => !t.fuel.card).length,
      }
    })
  }, [trips, vehicles, from, to])

  const sum = data.reduce(
    (a, d) => ({
      dist: a.dist + d.dist,
      count: a.count + d.count,
      liters: a.liters + d.liters,
      amount: a.amount + d.amount,
    }),
    { dist: 0, count: 0, liters: 0, amount: 0 }
  )
  const corp = data.filter((d) => d.v.kind === 'corporate')
  const chart = corp.map((d) => ({ name: d.v.plate, 운행거리: d.dist }))
  const chartFuel = corp.map((d) => ({
    name: d.v.plate,
    법인카드: d.corp,
    개인카드: d.pers,
  }))
  const axis = { fontSize: 13, fill: '#526174' }

  return (
    <>
      <PageHeader title='운영 현황'>
        <Field label='시작'>
          <Input
            type='date'
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field label='끝'>
          <Input
            type='date'
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
      </PageHeader>
      <div className='flex flex-col gap-6'>
        <section className='glass'>
          <dl className='grid grid-cols-2 gap-y-5 md:grid-cols-4 md:divide-x md:divide-border'>
            {[
              ['총 운행거리', `${km(sum.dist)}`, 'km'],
              ['이용 횟수', `${sum.count}`, '회'],
              ['총 주유량', `${sum.liters.toFixed(1)}`, 'L'],
              ['총 주유금액', `${won(sum.amount)}`, '원'],
            ].map(([k, v, u]) => (
              <div key={k} className='px-6 first:pl-0 md:last:pr-0'>
                <dt className='text-[14px] text-muted-foreground'>{k}</dt>
                <dd className='tabular text-[30px] leading-9 font-semibold text-title'>
                  {v}
                  <span className='ml-1 text-base font-medium text-muted-foreground'>
                    {u}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <div className='grid gap-6 lg:grid-cols-2'>
          <section className='glass'>
            <SectionHeader title='차량별 운행거리' />
            <div className='h-64'>
              <ResponsiveContainer>
                <BarChart data={chart} margin={{ left: -8, right: 8 }}>
                  <CartesianGrid
                    strokeDasharray='3 3'
                    vertical={false}
                    stroke='#BFD3F6'
                  />
                  <XAxis
                    dataKey='name'
                    interval={0}
                    tick={axis}
                    tickLine={false}
                    axisLine={{ stroke: '#BFD3F6' }}
                  />
                  <YAxis
                    tick={axis}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => Number(v).toLocaleString()}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(0,59,144,0.06)' }}
                    formatter={(v) => `${Number(v).toLocaleString()} km`}
                  />
                  <Bar
                    dataKey='운행거리'
                    fill='#003B90'
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className='glass'>
            <SectionHeader title='차량별 주유금액 · 결제수단' />
            <div className='h-64'>
              <ResponsiveContainer>
                <BarChart data={chartFuel} margin={{ left: -8, right: 8 }}>
                  <CartesianGrid
                    strokeDasharray='3 3'
                    vertical={false}
                    stroke='#BFD3F6'
                  />
                  <XAxis
                    dataKey='name'
                    interval={0}
                    tick={axis}
                    tickLine={false}
                    axisLine={{ stroke: '#BFD3F6' }}
                  />
                  <YAxis
                    tick={axis}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `${Number(v) / 10000}만`}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(0,59,144,0.06)' }}
                    formatter={(v) => `${Number(v).toLocaleString()}원`}
                  />
                  <Legend iconType='square' wrapperStyle={{ fontSize: 13 }} />
                  <Bar
                    dataKey='법인카드'
                    stackId='f'
                    fill='#003B90'
                    maxBarSize={44}
                  />
                  <Bar
                    dataKey='개인카드'
                    stackId='f'
                    fill='#38BDF8'
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        <section className='glass'>
          <SectionHeader title='차량별 현황' />
          {data.every((d) => d.count === 0) ? (
            <Empty>해당 기간의 운행이 없습니다</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>차량</TableHead>
                  <TableHead className='text-right'>이용 빈도</TableHead>
                  <TableHead className='text-right'>운행거리(km)</TableHead>
                  <TableHead>이용자 (횟수)</TableHead>
                  <TableHead>이용기간</TableHead>
                  <TableHead className='text-right'>주유량(L)</TableHead>
                  <TableHead className='text-right'>주유금액(원)</TableHead>
                  <TableHead className='text-right'>법인카드</TableHead>
                  <TableHead className='text-right'>개인카드</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data
                  .filter((d) => d.count > 0)
                  .map((d) => (
                    <TableRow key={d.v.id}>
                      <TableCell className='font-medium text-title'>
                        {d.v.plate}{' '}
                        <span className='text-muted-foreground'>
                          {d.v.model}
                        </span>{' '}
                        <span className='text-[12px] text-muted-foreground'>
                          {d.v.kind === 'corporate' ? '법인' : '개인'}
                        </span>
                      </TableCell>
                      <TableCell className='tabular text-right'>
                        {d.count}회
                      </TableCell>
                      <TableCell className='tabular text-right font-semibold text-title'>
                        {km(d.dist)}
                      </TableCell>
                      <TableCell className='text-[14px]'>
                        {d.users.map(([n, u]) => `${n}(${u.n})`).join(', ')}
                      </TableCell>
                      <TableCell className='tabular text-[14px]'>
                        {d.period}
                      </TableCell>
                      <TableCell className='tabular text-right'>
                        {d.liters ? d.liters.toFixed(1) : '-'}
                      </TableCell>
                      <TableCell className='tabular text-right'>
                        {d.amount ? won(d.amount) : '-'}
                      </TableCell>
                      <TableCell className='tabular text-right'>
                        {d.corp ? won(d.corp) : '-'}
                      </TableCell>
                      <TableCell className='tabular text-right'>
                        {d.pers ? won(d.pers) : '-'}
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
