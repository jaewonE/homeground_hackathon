import * as React from 'react'
import { ChevronDown } from 'lucide-react'
import { spanText } from '@/lib/format'
import { cn } from '@/lib/utils'

export function NativeSelect({
  className,
  ...props
}: React.ComponentProps<'select'>) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <select
        className={cn(
          'h-10 w-full min-w-0 appearance-none rounded-xl border border-input bg-white/70 pr-9 pl-3 text-[14px] transition-[box-shadow,border-color] duration-150 outline-none',
          'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:bg-secondary disabled:text-muted-foreground'
        )}
        {...props}
      />
      <ChevronDown className='pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground' />
    </div>
  )
}

export function Field({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className='text-base leading-6 font-medium text-title'>
        {label}
      </span>
      {children}
    </label>
  )
}

export function Tabs2<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string; count?: number }[]
  value: T
  onChange: (k: T) => void
}) {
  return (
    <div className='inline-flex flex-wrap gap-1 rounded-xl border border-border bg-muted p-1'>
      {tabs.map((t) => (
        <button
          key={t.key}
          type='button'
          onClick={() => onChange(t.key)}
          className={`rounded-[9px] px-3 py-1.5 text-[13px] font-semibold transition-colors duration-150 ${
            value === t.key
              ? 'bg-primary text-white'
              : 'text-title hover:bg-secondary'
          }`}
        >
          {t.label}
          {t.count != null && (
            <span className='tabular ml-1.5 opacity-80'>{t.count}</span>
          )}
        </button>
      ))}
    </div>
  )
}

/** 두 줄 셀: 위는 값, 아래는 보조 정보 */
export function Two({
  a,
  b,
  right,
}: {
  a: React.ReactNode
  b?: React.ReactNode
  right?: boolean
}) {
  return (
    <div className={cn('leading-5', right && 'text-right')}>
      <div className='font-medium text-title'>{a}</div>
      {b != null && b !== '' && (
        <div className='text-[14px] text-muted-foreground'>{b}</div>
      )}
    </div>
  )
}

/** 시작·종료 입력 사이에 보여 주는 이용 시간 */
export function SpanHint({
  startAt,
  endAt,
}: {
  startAt: string
  endAt: string
}) {
  if (!startAt || !endAt) return null
  const t = spanText(startAt, endAt)
  return (
    <div
      className={`flex items-center gap-2 text-[14px] font-semibold ${t ? 'text-primary' : 'text-danger-fg'}`}
      role='status'
    >
      <span className='h-px flex-1 bg-border' />
      {t ? `이용 시간 ${t}` : '종료는 시작보다 늦어야 합니다'}
      <span className='h-px flex-1 bg-border' />
    </div>
  )
}
