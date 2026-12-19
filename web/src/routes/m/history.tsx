import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { EMPLOYEES } from '@/data/master'
import { ChevronRight, Download } from 'lucide-react'
import { toast } from 'sonner'
import { downloadPersonal } from '@/lib/excel'
import { dt, errMsg, nowLocal } from '@/lib/format'
import { useSettings, useTrips, useVehicles } from '@/lib/hooks'
import { useSession } from '@/lib/session'
import { analyzeTrip, tripDistance, worst } from '@/lib/validators'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { MField, MInput, MSection, MTitle } from '@/components/mobile'
import { KindBadge, TripStateBadge } from '@/components/status-badge'

export const Route = createFileRoute('/m/history')({ component: History })

function History() {
  const name = useSession((s) => s.name)
  const all = useTrips()
  const vehicles = useVehicles()
  const { unitPrice } = useSettings()
  const mine = all.filter((t) => t.employee === name)
  const pers = mine.filter((t) => t.kind === 'personal')
  const persKm = pers.reduce((s, t) => s + (tripDistance(t) ?? 0), 0)
  const dept = EMPLOYEES.find((e) => e.name === name)?.dept ?? ''
  const [ym, setYm] = useState(nowLocal().slice(0, 7))
  const [busy, setBusy] = useState(false)
  const exportRows = pers.filter((t) => !ym || t.startAt.startsWith(ym))

  async function exportExcel() {
    setBusy(true)
    try {
      const r = await downloadPersonal(
        exportRows,
        { dept, writer: name, unitPrice },
        ym
      )
      toast.success(
        `엑셀을 내려받았습니다 (${r.count}건${r.skipped ? ` · 거리 오류 ${r.skipped}건 제외` : ''})`
      )
    } catch (e) {
      toast.error(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <MTitle title='내 기록' />
      <MSection>
        <div className='grid grid-cols-3 divide-x divide-border text-center'>
          <Stat label='운행 건수' value={`${mine.length}`} unit='건' />
          <Stat
            label='개인차량 거리'
            value={persKm.toLocaleString()}
            unit='km'
          />
          <Stat
            label='유류환산'
            value={(persKm * unitPrice).toLocaleString()}
            unit='원'
          />
        </div>
      </MSection>
      <MSection title='개인차량 정산서'>
        <MField label='월'>
          <MInput
            type='month'
            value={ym}
            onChange={(e) => setYm(e.target.value)}
          />
        </MField>
        <Button
          className='h-[52px] text-base font-semibold'
          disabled={!exportRows.length || busy}
          onClick={exportExcel}
        >
          <Download />
          {exportRows.length
            ? `엑셀 내려받기 (${exportRows.length}건)`
            : '해당 월 개인차량 기록 없음'}
        </Button>
      </MSection>
      {mine.length === 0 ? (
        <div className='py-16 text-center text-muted-foreground'>
          아직 운행 기록이 없습니다
        </div>
      ) : (
        <ul className='flex flex-col gap-3'>
          {mine.map((t) => {
            const v = vehicles.find((x) => x.id === t.vehicleId)
            const st = worst(analyzeTrip(t, all))
            const d = tripDistance(t)
            return (
              <li key={t.id}>
                <Link
                  to='/m/trip/$id'
                  params={{ id: t.id }}
                  className='glass flex items-center gap-3 !p-4'
                >
                  <div className='min-w-0 flex-1'>
                    <div className='flex flex-wrap items-center gap-1.5'>
                      <span className='text-base font-semibold text-title'>
                        {v?.plate}
                      </span>
                      <KindBadge kind={t.kind} />
                      {!t.endAt ? (
                        <Badge variant='info'>운행 중</Badge>
                      ) : (
                        <TripStateBadge state={st} />
                      )}
                    </div>
                    <div className='mt-1 truncate text-[14px] text-muted-foreground'>
                      {dt(t.startAt)} · {t.origin ? `${t.origin} → ` : ''}
                      {t.destination || '-'}
                    </div>
                  </div>
                  <div className='text-right'>
                    <div className='tabular text-xl font-semibold text-title'>
                      {d != null ? d.toLocaleString() : '-'}
                    </div>
                    <div className='text-[13px] text-muted-foreground'>km</div>
                  </div>
                  <ChevronRight className='size-4 text-muted-foreground' />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

function Stat({
  label,
  value,
  unit,
}: {
  label: string
  value: string
  unit: string
}) {
  return (
    <div className='px-1'>
      <div className='text-[13px] text-muted-foreground'>{label}</div>
      <div className='whitespace-nowrap'>
        <span className='tabular text-lg font-semibold text-title'>
          {value}
        </span>
        <span className='ml-0.5 text-[13px] text-muted-foreground'>{unit}</span>
      </div>
    </div>
  )
}
