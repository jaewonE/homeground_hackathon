import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { dt } from '@/lib/format'
import { useSettings, useTrips, useVehicles } from '@/lib/hooks'
import { useSession } from '@/lib/session'
import { analyzeTrip, tripDistance, worst } from '@/lib/validators'
import { Badge } from '@/components/ui/badge'
import { MSection, MTitle } from '@/components/mobile'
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
