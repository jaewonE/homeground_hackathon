import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { EMPLOYEES } from '@/data/master'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { downloadPersonal, totals } from '@/lib/excel'
import { errMsg, km, won } from '@/lib/format'
import { useSettings, useTrips, useVehicles } from '@/lib/hooks'
import { useSession } from '@/lib/session'
import { tripDistance, validDistance } from '@/lib/validators'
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
import { Empty, PageHeader } from '@/components/app-shell'
import { Field, NativeSelect, Two } from '@/components/form'
import { PhotoThumb } from '@/components/image-dialog'
import { ConfirmBadge } from '@/components/status-badge'

export const Route = createFileRoute('/employee/')({ component: MyRecords })

const hm = (s: string | null) => (s ? s.slice(11, 16) : '-')
const span = (s: string, e: string | null) =>
  e
    ? e.slice(0, 10) === s.slice(0, 10)
      ? hm(e)
      : e.slice(5, 16).replace('T', ' ')
    : '미기록'

function MyRecords() {
  const name = useSession((s) => s.name)
  const dept = EMPLOYEES.find((e) => e.name === name)?.dept ?? ''
  const trips = useTrips()
  const vehicles = useVehicles()
  const { unitPrice } = useSettings()
  const [ym, setYm] = useState('')
  const [vid, setVid] = useState('')

  const mine = useMemo(
    () => trips.filter((t) => t.kind === 'personal' && t.employee === name),
    [trips, name]
  )
  const myVehicles = vehicles.filter(
    (v) => v.kind === 'personal' && v.owner === name
  )
  const rows = mine.filter(
    (t) => (!ym || t.startAt.startsWith(ym)) && (!vid || t.vehicleId === vid)
  )
  const sum = totals(rows, unitPrice)
  const plate = (id: string) => vehicles.find((v) => v.id === id)

  return (
    <>
      <PageHeader title='개인차량 기록'>
        <Button
          disabled={!rows.length}
          onClick={async () => {
            try {
              const r = await downloadPersonal(
                rows,
                { dept, writer: name, unitPrice },
                ym
              )
              toast.success(
                `엑셀을 내려받았습니다 (${r.count}건${r.skipped ? ` · 거리 오류 ${r.skipped}건 제외` : ''})`
              )
            } catch (e) {
              toast.error(errMsg(e))
            }
          }}
        >
          <Download /> 엑셀 내려받기
        </Button>
      </PageHeader>

      <section className='glass'>
        <div className='mb-5 grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1fr)_auto]'>
          <div className='grid max-w-xl grid-cols-2 gap-3'>
            <Field label='월'>
              <Input
                type='month'
                value={ym}
                onChange={(e) => setYm(e.target.value)}
              />
            </Field>
            <Field label='차량'>
              <NativeSelect
                value={vid}
                onChange={(e) => setVid(e.target.value)}
              >
                <option value=''>전체</option>
                {myVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate} · {v.model}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <dl className='grid grid-cols-3 divide-x divide-border self-end'>
            {[
              ['기록', `${rows.length}건`],
              ['운행거리', `${km(sum.km)}km`],
              ['정산 합계', `${won(sum.amount)}원`],
            ].map(([k, v]) => (
              <div key={k} className='px-6 first:pl-0 last:pr-0'>
                <dt className='text-[14px] text-muted-foreground'>{k}</dt>
                <dd className='tabular text-[24px] leading-8 font-semibold text-title'>
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {rows.length === 0 ? (
          <Empty>등록된 개인차량 기록이 없습니다</Empty>
        ) : (
          <Table scroll>
            <TableHeader>
              <TableRow>
                <TableHead>계기판</TableHead>
                <TableHead>운행 일시</TableHead>
                <TableHead>차량 · 구분</TableHead>
                <TableHead>경로</TableHead>
                <TableHead className='text-right'>ODO 출발 / 도착</TableHead>
                <TableHead className='text-right'>거리(km)</TableHead>
                <TableHead className='text-right'>유류환산(원)</TableHead>
                <TableHead className='text-right'>추가 경비(원)</TableHead>
                <TableHead className='text-right'>합계(원)</TableHead>
                <TableHead>업무 문서번호</TableHead>
                <TableHead>상태</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((t) => {
                const d = validDistance(t)
                const fuel = Math.round(d * unitPrice)
                const e = t.extra
                const extra =
                  e.tollFee + e.parking + e.daily + e.holiday + e.other
                const raw = tripDistance(t)
                const v = plate(t.vehicleId)
                return (
                  <TableRow key={t.id}>
                    <TableCell>
                      <div className='flex gap-1.5'>
                        <PhotoThumb
                          src={t.start.photo}
                          title='출발 계기판'
                          className='h-[44px] w-[58px]'
                        />
                        <PhotoThumb
                          src={t.end.photo}
                          title='도착 계기판'
                          className='h-[44px] w-[58px]'
                        />
                      </div>
                    </TableCell>
                    <TableCell className='tabular'>
                      <Two
                        a={t.startAt.slice(0, 16).replace('T', ' ')}
                        b={`→ ${span(t.startAt, t.endAt)}`}
                      />
                    </TableCell>
                    <TableCell>
                      <Two
                        a={v?.plate}
                        b={[t.tripType, t.vendor].filter(Boolean).join(' · ')}
                      />
                    </TableCell>
                    <TableCell>
                      {[t.origin, t.via, t.destination]
                        .filter(Boolean)
                        .join(' → ')}
                    </TableCell>
                    <TableCell className='tabular'>
                      <Two
                        right
                        a={km(t.start.finalValue)}
                        b={km(t.end.finalValue)}
                      />
                    </TableCell>
                    <TableCell className='tabular text-right font-semibold text-title'>
                      {raw != null && raw < 0 ? (
                        <span className='text-danger-fg'>거리 오류</span>
                      ) : (
                        km(raw)
                      )}
                    </TableCell>
                    <TableCell className='tabular text-right'>
                      {won(fuel)}
                    </TableCell>
                    <TableCell
                      className='tabular text-right'
                      title={`통행 ${won(e.tollFee)} · 주차 ${won(e.parking)} · 일비 ${won(e.daily)} · 휴일 ${won(e.holiday)} · 기타 ${won(e.other)}`}
                    >
                      {extra ? won(extra) : '-'}
                    </TableCell>
                    <TableCell className='tabular text-right font-semibold text-title'>
                      {won(d ? fuel + extra : 0)}
                    </TableCell>
                    <TableCell>{t.docNo || '-'}</TableCell>
                    <TableCell>
                      <ConfirmBadge confirmed={!!t.confirmation} />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </section>
      <p className='mt-3 px-1 text-[14px] text-muted-foreground'>
        유류환산 단가 {won(unitPrice)}원/km · 엑셀은 제공된 개인차량 경비 정산서
        양식 그대로 내려받습니다
      </p>
    </>
  )
}
