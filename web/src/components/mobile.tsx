import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import {
  CalendarDays,
  Camera,
  CarFront,
  ClipboardList,
  LogOut,
  RefreshCw,
  Route as RouteIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { errMsg } from '@/lib/format'
import { readingFromPhoto } from '@/lib/ocr'
import { useSession } from '@/lib/session'
import type { OdoReading } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

const TABS = [
  { to: '/m', label: '운행', Icon: RouteIcon, exact: true },
  { to: '/m/reservations', label: '예약', Icon: CalendarDays },
  { to: '/m/history', label: '내 기록', Icon: ClipboardList },
]

/** 휴대폰 폭(최대 480px) 화면 틀: 상단 바 + 하단 탭 */
export function MobileShell({ children }: { children: React.ReactNode }) {
  const { name, logout } = useSession()
  const navigate = useNavigate()
  const path = useLocation({ select: (l) => l.pathname })
  const active = (t: (typeof TABS)[number]) =>
    t.exact
      ? path === t.to || path === `${t.to}/` || path.startsWith('/m/trip')
      : path.startsWith(t.to)
  return (
    <div className='mx-auto flex min-h-svh w-full max-w-[640px] flex-col'>
      <header className='sticky top-0 z-20 flex h-14 items-center gap-2.5 bg-background px-5'>
        <span className='flex size-8 items-center justify-center rounded-[10px] bg-primary text-white'>
          <CarFront className='size-[18px]' />
        </span>
        <span className='text-lg font-semibold tracking-[-0.02em] text-title'>
          운행일지
        </span>
        <span className='ml-auto flex items-center gap-2 text-[15px]'>
          <Badge variant='info'>사원</Badge>
          <span className='font-medium text-title'>{name}</span>
          <button
            type='button'
            aria-label='로그아웃'
            className='flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary'
            onClick={() => {
              logout()
              navigate({ to: '/m/login' })
            }}
          >
            <LogOut className='size-[18px]' />
          </button>
        </span>
      </header>
      <main className='page-fade flex flex-1 flex-col gap-6 px-5 pt-2 pb-28'>
        {children}
      </main>
      <nav className='fixed inset-x-0 bottom-0 z-20 border-t border-white/80 bg-white/20 pb-[env(safe-area-inset-bottom)] shadow-[0_-9px_20px_rgba(33,102,203,0.08)] backdrop-blur-[20px]'>
        <div className='mx-auto grid max-w-[640px] grid-cols-3'>
          {TABS.map((t) => {
            const on = active(t)
            return (
              <Link
                key={t.to}
                to={t.to}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-[13px] font-semibold ${on ? 'text-primary' : 'text-muted-foreground'}`}
              >
                <span
                  className={`flex h-7 w-14 items-center justify-center rounded-full transition-colors duration-150 ${on ? 'bg-secondary text-primary' : ''}`}
                >
                  <t.Icon className='size-[22px]' />
                </span>
                {t.label}
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

export function MTitle({
  title,
  right,
}: {
  title: string
  right?: React.ReactNode
}) {
  return (
    <div className='flex items-center justify-between gap-3 pt-1'>
      <h1 className='text-[26px] leading-9'>{title}</h1>
      {right}
    </div>
  )
}

/** 구역 하나 = 패널 하나(패널 안에 패널을 넣지 않는다) */
export function MSection({
  title,
  children,
}: {
  title?: string
  children: React.ReactNode
}) {
  return (
    <section className='glass flex flex-col gap-4 !p-5'>
      {title && <h2 className='text-lg'>{title}</h2>}
      {children}
    </section>
  )
}

export function MField({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label className='flex min-w-0 flex-col gap-1.5'>
      <span className='text-base leading-6 font-medium text-title'>
        {label}
      </span>
      {children}
    </label>
  )
}

/** 모바일용 큰 입력창(높이 48) */
export const mInput = 'h-14 px-4 text-base'

export function MInput(props: React.ComponentProps<typeof Input>) {
  return <Input {...props} className={`${mInput} ${props.className ?? ''}`} />
}

export function MSelect({
  className,
  ...props
}: React.ComponentProps<'select'>) {
  return (
    <select
      {...props}
      className={`h-14 w-full min-w-0 rounded-xl border border-input bg-white/70 px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 ${className ?? ''}`}
    />
  )
}

/** 운행 진행 단계: 출발 기록 → 운행 중 → 도착 기록 */
export function TripSteps({ current }: { current: 0 | 1 | 2 }) {
  const steps = ['출발 기록', '운행 중', '도착 기록']
  return (
    <ol className='flex items-center gap-2' aria-label='운행 단계'>
      {steps.map((label, i) => {
        const done = i < current
        const on = i === current
        return (
          <li key={label} className='flex flex-1 flex-col gap-1.5'>
            <span
              className={`h-1.5 rounded-full ${done || on ? 'bg-primary' : 'bg-border'} ${on ? 'opacity-100' : done ? 'opacity-45' : ''}`}
            />
            <span
              className={`text-[13px] ${on ? 'font-bold text-primary' : 'font-medium text-muted-foreground'}`}
            >
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** 큰 두 갈래 선택(법인/개인 등) */
export function Segment<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[]
  value: T
  onChange: (k: T) => void
}) {
  return (
    <div
      className='grid gap-1 rounded-xl border border-border bg-muted p-1'
      style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}
    >
      {options.map((o) => (
        <button
          key={o.key}
          type='button'
          onClick={() => onChange(o.key)}
          className={`h-11 rounded-[9px] text-[15px] font-semibold transition-colors duration-150 ${
            value === o.key ? 'bg-primary text-white' : 'text-title'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/**
 * 계기판 사진 → AI 누적거리 인식 → 값 확인·수정.
 * 인식 실패는 빈 값으로 두고(0km 저장 금지) 재촬영·직접 입력을 안내한다.
 */
export function OdoCapture({
  title,
  value,
  onChange,
}: {
  title: string
  value: OdoReading
  onChange: (r: OdoReading) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const { reading, result } = await readingFromPhoto(file)
      onChange(reading)
      if (result.odo == null)
        toast.warning(
          '계기판 값을 읽지 못했습니다. 다시 찍거나 직접 입력하세요'
        )
    } catch (e) {
      toast.error(errMsg(e))
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }

  const failed = value.photo && value.aiValue == null
  const edited =
    value.aiValue != null &&
    value.finalValue != null &&
    value.aiValue !== value.finalValue

  return (
    <div className='flex flex-col gap-3'>
      <input
        ref={ref}
        type='file'
        accept='image/*'
        className='hidden'
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <div className='flex items-center justify-between'>
        <span className='text-base font-medium text-title'>{title}</span>
        {value.photo && (
          <button
            type='button'
            disabled={busy}
            onClick={() => ref.current?.click()}
            className='flex items-center gap-1.5 text-[14px] font-semibold text-primary disabled:opacity-50'
          >
            <RefreshCw className='size-4' /> 다시 촬영
          </button>
        )}
      </div>
      {value.photo ? (
        <img
          src={value.photo}
          alt={title}
          className='h-48 w-full rounded-xl border border-border bg-muted object-contain'
        />
      ) : (
        <button
          type='button'
          disabled={busy}
          onClick={() => ref.current?.click()}
          className='flex h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-primary/50 bg-white/50 text-primary disabled:opacity-60'
        >
          <Camera className='size-8' />
          <span className='text-base font-semibold'>계기판 사진 촬영</span>
          <span className='px-6 text-center text-[13px] leading-5 text-muted-foreground'>
            계기판 전체가 보이게, 빛 반사 없이 찍어 주세요
          </span>
        </button>
      )}
      {busy && (
        <div className='text-[14px] font-medium text-primary'>
          AI가 계기판을 읽는 중…
        </div>
      )}
      {value.photo && !busy && (
        <div className='flex flex-wrap items-center gap-2 text-[14px]'>
          {failed ? (
            <Badge variant='warning'>AI 인식 실패 · 확인 필요</Badge>
          ) : (
            <>
              <Badge variant='success'>
                AI 인식 {value.aiValue?.toLocaleString()}km
              </Badge>
              {value.aiConfidence != null && (
                <span className='text-muted-foreground'>
                  신뢰도 {Math.round(value.aiConfidence * 100)}%
                </span>
              )}
            </>
          )}
          {edited && <Badge variant='warning'>수정됨</Badge>}
        </div>
      )}
      {value.photo && (
        <MField label='계기판 누적거리(km)'>
          <MInput
            type='number'
            inputMode='numeric'
            placeholder='숫자만 입력'
            value={value.finalValue ?? ''}
            onChange={(e) =>
              onChange({
                ...value,
                finalValue: e.target.value === '' ? null : +e.target.value,
              })
            }
          />
        </MField>
      )}
    </div>
  )
}

/** 입력 칸 아래 추천 목록: 글자가 들어 있는 최근 값만 보여 주고, 누르면 채운다 */
export function Suggest({
  items,
  value,
  onPick,
}: {
  items: string[]
  value: string
  onPick: (v: string) => void
}) {
  const q = value.trim().toLowerCase()
  const shown = items
    .filter((i) => i !== value.trim() && (!q || i.toLowerCase().includes(q)))
    .slice(0, 4)
  if (!shown.length) return null
  return (
    <div className='flex flex-wrap gap-2' aria-label='최근 사용'>
      {shown.map((i) => (
        <button
          key={i}
          type='button'
          onClick={() => onPick(i)}
          className='h-10 max-w-full truncate rounded-xl border border-border bg-white/60 px-3 text-[14px] font-medium text-title transition-colors duration-150 active:bg-secondary'
        >
          {i}
        </button>
      ))}
    </div>
  )
}
