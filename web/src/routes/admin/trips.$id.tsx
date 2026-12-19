import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ACCOUNTS, PROJECTS, TRIP_TYPES } from '@/data/master'
import { ArrowLeft, Camera, Check, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { dt, errMsg, km, nowLocal, won } from '@/lib/format'
import { useRefresh, useSettings, useTrips, useVehicles } from '@/lib/hooks'
import { hashBlob, readOdo, toThumb } from '@/lib/ocr'
import { useSession } from '@/lib/session'
import type { OdoReading, Trip } from '@/lib/types'
import { analyzeTrip, tripDistance, worst } from '@/lib/validators'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/app-shell'
import { confirmAsk } from '@/components/confirm'
import { Field, NativeSelect } from '@/components/form'
import { PhotoThumb } from '@/components/image-dialog'
import { IssueList } from '@/components/issue-list'
import {
  ConfirmBadge,
  KindBadge,
  TripStateBadge,
} from '@/components/status-badge'

export const Route = createFileRoute('/admin/trips/$id')({
  component: TripDetail,
})

const num = (v: string) => (v === '' ? null : Number(v))

function TripDetail() {
  const { id } = Route.useParams()
  const { data: stored } = useQuery({
    queryKey: ['trip', id],
    queryFn: () => api.trip(id),
  })
  const trips = useTrips()
  const vehicles = useVehicles()
  const { unitPrice } = useSettings()
  const refresh = useRefresh()
  const navigate = useNavigate()
  const admin = useSession((s) => s.name)
  const [t, setT] = useState<Trip | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => {
    if (stored) setT(structuredClone(stored))
  }, [stored])
  if (!t || !stored) return <div className='glass mt-2'>불러오는 중…</div>

  const v = vehicles.find((x) => x.id === t.vehicleId)
  const issues = analyzeTrip(
    t,
    trips.map((x) => (x.id === t.id ? t : x))
  )
  const dist = tripDistance(t)
  const dirty = JSON.stringify(t) !== JSON.stringify(stored)
  const set = <K extends keyof Trip>(k: K, val: Trip[K]) =>
    setT({ ...t, [k]: val })
  const setReading = (k: 'start' | 'end', patch: Partial<OdoReading>) =>
    setT({ ...t, [k]: { ...t[k], ...patch } })

  async function upload(k: 'start' | 'end', file: File) {
    setBusy(k)
    try {
      const [photo, photoHash] = await Promise.all([
        toThumb(file),
        hashBlob(file),
      ])
      const res = await readOdo(file)
      setT(
        (cur) =>
          cur && {
            ...cur,
            [k]: {
              ...cur[k],
              photo,
              photoHash,
              aiValue: res.odo,
              aiConfidence: res.odo == null ? null : res.confidence,
              aiAt: nowLocal(),
              finalValue: res.odo, // 인식 실패는 null — 0km 로 저장하지 않는다
              uploadedAt: nowLocal(),
            },
          }
      )
      if (res.odo == null)
        toast.warning(
          '계기판 값을 읽지 못했습니다. 재촬영하거나 직접 입력하세요'
        )
      else
        toast.success(
          `AI 인식: ${res.odo.toLocaleString()}km (신뢰도 ${Math.round(res.confidence * 100)}%, ${res.elapsedMs}ms)`
        )
    } catch (e) {
      toast.error(errMsg(e))
    } finally {
      setBusy(null)
    }
  }

  async function save() {
    await api.updateTrip(t!.id, t!)
    toast.success('저장했습니다')
    await refresh()
  }

  const readingCard = (k: 'start' | 'end', title: string) => {
    const r = t[k]
    const changed =
      r.aiValue != null && r.finalValue != null && r.aiValue !== r.finalValue
    return (
      <div className='flex min-w-0 flex-col gap-4'>
        <div className='flex items-center gap-3'>
          <h3 className='text-lg'>{title}</h3>
          {changed && <Badge variant='warning'>수정됨</Badge>}
        </div>
        <div className='flex flex-wrap gap-5'>
          <PhotoThumb
            src={r.photo}
            title={`${title} 계기판 원본`}
            className='h-[150px] w-[200px]'
            contain
          />
          <dl className='grid min-w-[220px] flex-1 grid-cols-[auto_1fr] content-start gap-x-4 gap-y-2 text-[15px]'>
            <dt className='text-muted-foreground'>최초 AI 인식값</dt>
            <dd className='tabular font-semibold text-title'>
              {r.aiValue == null ? (
                <span className='text-warning-fg'>인식 실패 · 확인 필요</span>
              ) : (
                `${km(r.aiValue)} km`
              )}
              {r.aiConfidence != null && (
                <span className='ml-2 text-[13px] font-normal text-muted-foreground'>
                  신뢰도 {Math.round(r.aiConfidence * 100)}%
                </span>
              )}
            </dd>
            <dt className='text-muted-foreground'>최종 입력값</dt>
            <dd
              className={`tabular font-semibold ${changed ? 'text-warning-fg' : 'text-title'}`}
            >
              {r.finalValue == null ? '-' : `${km(r.finalValue)} km`}
            </dd>
            {t.kind === 'personal' && (
              <>
                <dt className='text-muted-foreground'>사진 촬영 시각</dt>
                <dd>
                  {r.takenAt ? (
                    dt(r.takenAt)
                  ) : (
                    <Badge variant='neutral'>미확인</Badge>
                  )}
                </dd>
                <dt className='text-muted-foreground'>업로드 시각</dt>
                <dd className='tabular'>{dt(r.uploadedAt)}</dd>
              </>
            )}
          </dl>
        </div>
        <div className='flex items-end gap-3'>
          <Field label='최종값 직접 수정 (km)' className='flex-1'>
            <Input
              type='number'
              value={r.finalValue ?? ''}
              onChange={(e) =>
                setReading(k, { finalValue: num(e.target.value) })
              }
            />
          </Field>
          <label>
            <input
              type='file'
              accept='image/*'
              capture='environment'
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) upload(k, f)
                e.target.value = ''
              }}
            />
            <span className='inline-flex h-[38px] cursor-pointer items-center gap-2 rounded-xl bg-secondary px-[14px] text-[14px] font-[650] text-title transition-colors duration-150 hover:bg-border'>
              <Camera className='size-4' />
              {busy === k ? 'AI 분석 중…' : '사진 올리고 AI 분석'}
            </span>
          </label>
        </div>
      </div>
    )
  }

  return (
    <div className='flex flex-col gap-6'>
      <div>
        <Link
          to='/admin/trips'
          className='mt-2 inline-flex items-center gap-1.5 text-[15px] font-medium text-primary hover:underline'
        >
          <ArrowLeft className='size-4' /> 운행 기록
        </Link>
        <PageHeader
          title={`${v?.plate ?? ''} ${v?.model ?? ''}`}
          sub={
            <>
              <span className='tabular text-[15px] text-muted-foreground'>
                {t.id}
              </span>
              <KindBadge kind={t.kind} />
              <TripStateBadge state={worst(issues)} />
              <ConfirmBadge confirmed={!!stored.confirmation} />
              {stored.confirmation && (
                <span className='text-[14px] text-muted-foreground'>
                  {stored.confirmation.by} · {dt(stored.confirmation.at)}
                </span>
              )}
            </>
          }
        >
          <Button
            variant='destructive'
            onClick={async () => {
              if (
                !(await confirmAsk({
                  title: '이 운행 기록을 삭제할까요?',
                  body: '삭제하면 되돌릴 수 없습니다.',
                  action: '삭제',
                  danger: true,
                }))
              )
                return
              await api.removeTrip(t.id)
              await refresh()
              navigate({ to: '/admin/trips' })
            }}
          >
            <Trash2 /> 삭제
          </Button>
          {stored.confirmation ? (
            <Button
              variant='secondary'
              onClick={async () => {
                await api.unconfirmTrip(t.id)
                await refresh()
              }}
            >
              확인 취소
            </Button>
          ) : (
            <Button
              variant='secondary'
              onClick={async () => {
                await api.confirmTrip(t.id, admin)
                toast.success('관리자 확인 처리했습니다')
                await refresh()
              }}
            >
              <Check /> 관리자 확인
            </Button>
          )}
          <Button disabled={!dirty} onClick={save}>
            저장
          </Button>
        </PageHeader>
      </div>

      <section className='glass flex flex-col gap-6'>
        <IssueList issues={issues} />
        <div className='grid gap-8 lg:grid-cols-2 lg:gap-0 lg:divide-x lg:divide-border'>
          <div className='lg:pr-8'>{readingCard('start', '출발')}</div>
          <div className='lg:pl-8'>{readingCard('end', '도착')}</div>
        </div>
        <div className='flex flex-wrap items-baseline gap-x-10 gap-y-1 border-t border-border pt-4'>
          <span className='text-[15px] text-muted-foreground'>
            운행거리{' '}
            <b
              className={`tabular ml-2 text-[30px] leading-9 font-semibold ${dist != null && dist < 0 ? 'text-danger-fg' : 'text-title'}`}
            >
              {dist == null ? '-' : `${dist.toLocaleString()} km`}
            </b>
          </span>
          {t.kind === 'personal' && dist != null && dist > 0 && (
            <span className='text-[15px] text-muted-foreground'>
              유류환산{' '}
              <b className='tabular ml-2 text-[24px] leading-8 font-semibold text-title'>
                {won(Math.round(dist * unitPrice))}원
              </b>
              <span className='ml-2 text-[14px]'>
                ({dist.toLocaleString()} × {unitPrice})
              </span>
            </span>
          )}
        </div>
      </section>

      <section className='glass'>
        <h2 className='mb-4 text-xl'>운행 정보</h2>
        <div className='grid grid-cols-2 gap-4 md:grid-cols-4'>
          <Field label='출발 일시'>
            <Input
              type='datetime-local'
              value={t.startAt}
              onChange={(e) => set('startAt', e.target.value)}
            />
          </Field>
          <Field label='도착 일시'>
            <Input
              type='datetime-local'
              value={t.endAt ?? ''}
              onChange={(e) => set('endAt', e.target.value || null)}
            />
          </Field>
          <Field label='사용자'>
            <Input value={`${t.employee} · ${t.dept}`} disabled />
          </Field>
          <Field label='프로젝트'>
            <NativeSelect
              value={t.project}
              onChange={(e) => set('project', e.target.value)}
            >
              {[...new Set([t.project, ...PROJECTS])]
                .filter(Boolean)
                .map((p) => (
                  <option key={p}>{p}</option>
                ))}
            </NativeSelect>
          </Field>
          <Field label='목적지' className='md:col-span-2'>
            <Input
              value={t.destination}
              onChange={(e) => set('destination', e.target.value)}
            />
          </Field>
          <Field label='주유량 (L)'>
            <Input
              type='number'
              step='0.1'
              value={t.fuel.liters ?? ''}
              onChange={(e) =>
                set('fuel', { ...t.fuel, liters: num(e.target.value) })
              }
            />
          </Field>
          <Field label='주유 금액 (원)'>
            <Input
              type='number'
              value={t.fuel.amount ?? ''}
              onChange={(e) =>
                set('fuel', { ...t.fuel, amount: num(e.target.value) })
              }
            />
          </Field>
          <Field label='카드 구분'>
            <NativeSelect
              value={t.fuel.card ?? ''}
              onChange={(e) =>
                set('fuel', {
                  ...t.fuel,
                  card: (e.target.value || null) as Trip['fuel']['card'],
                })
              }
            >
              <option value=''>-</option>
              <option>법인</option>
              <option>개인</option>
            </NativeSelect>
          </Field>
        </div>

        {t.kind === 'personal' && (
          <>
            <h3 className='mt-6 mb-3 text-lg'>개인차량 정산 항목</h3>
            <div className='grid grid-cols-2 gap-4 md:grid-cols-4'>
              <Field label='외근/출장'>
                <NativeSelect
                  value={t.tripType}
                  onChange={(e) => set('tripType', e.target.value)}
                >
                  {TRIP_TYPES.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label='계정과목'>
                <NativeSelect
                  value={t.account}
                  onChange={(e) => set('account', e.target.value)}
                >
                  {ACCOUNTS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label='업체명'>
                <Input
                  value={t.vendor}
                  onChange={(e) => set('vendor', e.target.value)}
                />
              </Field>
              <Field label='업무 문서번호'>
                <Input
                  value={t.docNo}
                  onChange={(e) => set('docNo', e.target.value)}
                />
              </Field>
              <Field label='출발지'>
                <Input
                  value={t.origin}
                  onChange={(e) => set('origin', e.target.value)}
                />
              </Field>
              <Field label='경유지'>
                <Input
                  value={t.via}
                  onChange={(e) => set('via', e.target.value)}
                />
              </Field>
              <Field label='적요' className='md:col-span-2'>
                <Input
                  value={t.memo}
                  onChange={(e) => set('memo', e.target.value)}
                />
              </Field>
              {(
                [
                  ['tollFee', '통행요금'],
                  ['parking', '주차요금'],
                  ['daily', '일비'],
                  ['holiday', '휴일 근무'],
                  ['other', '기타'],
                ] as const
              ).map(([k, label]) => (
                <Field key={k} label={`${label} (원)`}>
                  <Input
                    type='number'
                    value={t.extra[k] || ''}
                    onChange={(e) =>
                      set('extra', {
                        ...t.extra,
                        [k]: Number(e.target.value) || 0,
                      })
                    }
                  />
                </Field>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
