import { useMemo, useState } from 'react'
import {
  createFileRoute,
  Outlet,
  useMatchRoute,
  useNavigate,
} from '@tanstack/react-router'
import { EMPLOYEES } from '@/data/master'
import { CheckCheck, Download, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { downloadCorporate, downloadPersonal } from '@/lib/excel'
import { errMsg, km, won } from '@/lib/format'
import { useRefresh, useSettings, useTrips, useVehicles } from '@/lib/hooks'
import { useSession } from '@/lib/session'
import type { Trip, VehicleKind } from '@/lib/types'
import {
  analyzeTrip,
  tripDistance,
  worst,
  type TripState,
} from '@/lib/validators'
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
import { Field, NativeSelect, Tabs2, Two } from '@/components/form'
import { PhotoThumb } from '@/components/image-dialog'
import {
  ConfirmBadge,
  KindBadge,
  TripStateBadge,
} from '@/components/status-badge'

export const Route = createFileRoute('/admin/trips')({ component: TripsLayout })

function TripsLayout() {
  const m = useMatchRoute()
  return m({ to: '/admin/trips/$id', fuzzy: true }) ? <Outlet /> : <TripList />
}

type KindTab = 'all' | VehicleKind
type StateTab = 'all' | TripState | 'unconfirmed'

const endLabel = (t: Trip) =>
  !t.endAt
    ? '미기록'
    : t.endAt.slice(0, 10) === t.startAt.slice(0, 10)
      ? t.endAt.slice(11, 16)
      : t.endAt.slice(5, 16).replace('T', ' ')

function TripList() {
  const trips = useTrips()
  const vehicles = useVehicles()
  const { unitPrice } = useSettings()
  const navigate = useNavigate()
  const refresh = useRefresh()
  const admin = useSession((s) => s.name)
  const [kind, setKind] = useState<KindTab>('all')
  const [st, setSt] = useState<StateTab>('all')
  const [vid, setVid] = useState('')
  const [user, setUser] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [q, setQ] = useState('')
  const [price, setPrice] = useState('')

  const rows = useMemo(
    () =>
      trips
        .map((t) => ({ t, issues: analyzeTrip(t, trips) }))
        .map((x) => ({ ...x, state: worst(x.issues) })),
    [trips]
  )
  const vOf = (id: string) => vehicles.find((v) => v.id === id)
  const users = [...new Set(trips.map((t) => t.employee))].sort()

  const base = rows.filter(
    ({ t }) =>
      (kind === 'all' || t.kind === kind) &&
      (!vid || t.vehicleId === vid) &&
      (!user || t.employee === user) &&
      (!from || t.startAt.slice(0, 10) >= from) &&
      (!to || t.startAt.slice(0, 10) <= to) &&
      (!q ||
        `${t.destination}${t.employee}${vOf(t.vehicleId)?.plate}${t.id}`
          .toLowerCase()
          .includes(q.toLowerCase()))
  )
  const count = (f: (r: (typeof rows)[number]) => boolean) =>
    base.filter(f).length
  const shown = base.filter((r) =>
    st === 'all'
      ? true
      : st === 'unconfirmed'
        ? !r.t.confirmation
        : r.state === st
  )
  const period = from || to ? `${from || ''}~${to || ''}` : ''

  const selVehicle = vid ? vOf(vid) : undefined
  const canCorp = selVehicle?.kind === 'corporate'
  const personalUsers = [
    ...new Set(
      shown.filter((r) => r.t.kind === 'personal').map((r) => r.t.employee)
    ),
  ]
  const canPersonal = personalUsers.length === 1

  return (
    <>
      <PageHeader title='운행 기록'>
        <Button
          variant='secondary'
          onClick={async () => {
            const ok = shown.filter(
              (r) => r.state === 'ok' && !r.t.confirmation
            )
            for (const r of ok) await api.confirmTrip(r.t.id, admin)
            toast.success(`정상 기록 ${ok.length}건을 확인 처리했습니다`)
            await refresh()
          }}
        >
          <CheckCheck /> 정상 기록 일괄 확인
        </Button>
        <Button
          variant='secondary'
          disabled={!canPersonal}
          title={
            canPersonal
              ? ''
              : '개인차량 사용자 한 명을 선택하면 내려받을 수 있습니다'
          }
          onClick={async () => {
            try {
              const w = personalUsers[0]
              const dept = EMPLOYEES.find((e) => e.name === w)?.dept ?? ''
              const r = await downloadPersonal(
                shown.map((x) => x.t).filter((t) => t.kind === 'personal'),
                { dept, writer: w, unitPrice },
                period
              )
              toast.success(
                `개인차량 경비 정산서를 내려받았습니다 (${r.count}건${r.skipped ? ` · 거리 오류 ${r.skipped}건 제외` : ''})`
              )
            } catch (e) {
              toast.error(errMsg(e))
            }
          }}
        >
          <Download /> 개인 정산서
        </Button>
        <Button
          disabled={!canCorp}
          title={
            canCorp ? '' : '법인차량 한 대를 선택하면 내려받을 수 있습니다'
          }
          onClick={async () => {
            try {
              await downloadCorporate(
                selVehicle!,
                shown.map((r) => r.t),
                period
              )
              toast.success('법인차량 운행기록부를 내려받았습니다')
            } catch (e) {
              toast.error(errMsg(e))
            }
          }}
        >
          <Download /> 법인 운행기록부
        </Button>
      </PageHeader>

      <section className='glass'>
        <div className='mb-5 grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-3 xl:grid-cols-[1.3fr_1fr_1fr_1fr_1.2fr_1.2fr]'>
          <Field label='차량'>
            <NativeSelect value={vid} onChange={(e) => setVid(e.target.value)}>
              <option value=''>전체</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  [{v.kind === 'corporate' ? '법인' : '개인'}] {v.plate} ·{' '}
                  {v.model}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label='사용자'>
            <NativeSelect
              value={user}
              onChange={(e) => setUser(e.target.value)}
            >
              <option value=''>전체</option>
              {users.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label='기간 시작'>
            <Input
              type='date'
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label='기간 끝'>
            <Input
              type='date'
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
          <Field label='검색'>
            <Input
              placeholder='목적지 · 사용자 · 번호'
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </Field>
          <Field label='개인차량 단가(원/km)'>
            <div className='flex gap-2'>
              <Input
                type='number'
                value={price || String(unitPrice)}
                onChange={(e) => setPrice(e.target.value)}
              />
              <Button
                variant='secondary'
                onClick={async () => {
                  try {
                    await api.setUnitPrice(Number(price || unitPrice))
                    toast.success('단가를 변경했습니다')
                    await refresh()
                  } catch (e) {
                    toast.error(errMsg(e))
                  }
                }}
              >
                적용
              </Button>
            </div>
          </Field>
        </div>

        <div className='mb-4 flex flex-wrap items-center gap-3'>
          <Tabs2<KindTab>
            value={kind}
            onChange={setKind}
            tabs={[
              { key: 'all', label: '전체' },
              { key: 'corporate', label: '법인차량' },
              { key: 'personal', label: '개인차량' },
            ]}
          />
          <Tabs2<StateTab>
            value={st}
            onChange={setSt}
            tabs={[
              { key: 'all', label: '전체', count: base.length },
              {
                key: 'error',
                label: '이상 기록',
                count: count((r) => r.state === 'error'),
              },
              {
                key: 'warn',
                label: '확인 필요',
                count: count((r) => r.state === 'warn'),
              },
              {
                key: 'unconfirmed',
                label: '관리자 미확인',
                count: count((r) => !r.t.confirmation),
              },
              {
                key: 'ok',
                label: '정상',
                count: count((r) => r.state === 'ok'),
              },
            ]}
          />
        </div>

        {shown.length === 0 ? (
          <Empty>조건에 맞는 운행 기록이 없습니다</Empty>
        ) : (
          <Table scroll>
            <TableHeader>
              <TableRow>
                <TableHead>계기판</TableHead>
                <TableHead>번호</TableHead>
                <TableHead>차량</TableHead>
                <TableHead>사용자</TableHead>
                <TableHead>운행 일시</TableHead>
                <TableHead className='text-right'>ODO 출발 / 도착</TableHead>
                <TableHead className='text-right'>거리(km)</TableHead>
                <TableHead>목적지</TableHead>
                <TableHead>주유</TableHead>
                <TableHead>검증</TableHead>
                <TableHead>관리자 확인</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map(({ t, issues, state }) => {
                const v = vOf(t.vehicleId)
                const d = tripDistance(t)
                const edited = issues.some((i) => i.code.endsWith('-edited'))
                const fuel = t.fuel.liters != null || t.fuel.amount != null
                return (
                  <TableRow
                    key={t.id}
                    className='cursor-pointer'
                    onClick={() =>
                      navigate({ to: '/admin/trips/$id', params: { id: t.id } })
                    }
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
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
                    <TableCell>
                      <div className='flex flex-col items-start gap-1'>
                        <span className='tabular font-medium text-title'>
                          {t.id}
                        </span>
                        <KindBadge kind={t.kind} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <Two a={v?.plate} b={v?.model} />
                    </TableCell>
                    <TableCell>
                      <Two a={t.employee} b={t.dept} />
                    </TableCell>
                    <TableCell className='tabular'>
                      <Two
                        a={t.startAt.slice(0, 16).replace('T', ' ')}
                        b={`→ ${endLabel(t)}`}
                      />
                    </TableCell>
                    <TableCell className='tabular'>
                      <Two
                        right
                        a={km(t.start.finalValue)}
                        b={km(t.end.finalValue)}
                      />
                    </TableCell>
                    <TableCell
                      className={`tabular text-right font-semibold ${d != null && d < 0 ? 'text-danger-fg' : 'text-title'}`}
                    >
                      <span className='inline-flex items-center justify-end gap-1.5'>
                        {edited && (
                          <Pencil
                            className='size-3.5 text-warning-fg'
                            aria-label='AI 인식값과 최종값이 다름'
                          />
                        )}
                        {d == null ? '-' : d.toLocaleString()}
                      </span>
                    </TableCell>
                    <TableCell>{t.destination}</TableCell>
                    <TableCell className='tabular'>
                      {fuel ? (
                        <Two
                          a={`${t.fuel.liters ?? '-'}L · ${won(t.fuel.amount)}원`}
                          b={t.fuel.card ? `${t.fuel.card}카드` : '카드 미구분'}
                        />
                      ) : (
                        <span className='text-muted-foreground'>-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className='flex flex-col items-start gap-1'>
                        <TripStateBadge state={state} />
                        {issues.length > 0 && (
                          <span className='text-[13px] text-muted-foreground'>
                            {issues.length}건
                          </span>
                        )}
                      </div>
                    </TableCell>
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
    </>
  )
}
