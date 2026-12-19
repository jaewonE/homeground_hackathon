import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import type { Issue } from '@/lib/validators'

const STYLE = {
  error: { cls: 'bg-danger-bg text-danger-fg', Icon: CircleAlert },
  warn: { cls: 'bg-warning-bg text-warning-fg', Icon: TriangleAlert },
  info: { cls: 'bg-info-bg text-info-fg', Icon: Info },
} as const

export function Banner({
  severity,
  children,
}: {
  severity: keyof typeof STYLE | 'ok'
  children: React.ReactNode
}) {
  const s =
    severity === 'ok'
      ? { cls: 'bg-success-bg text-success-fg', Icon: CircleCheck }
      : STYLE[severity]
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-[14px] leading-5 font-medium ${s.cls}`}
    >
      <s.Icon className='mt-px size-4 shrink-0' />
      <span>{children}</span>
    </div>
  )
}

export function IssueList({ issues }: { issues: Issue[] }) {
  if (!issues.length)
    return <Banner severity='ok'>검증 결과 이상이 없습니다</Banner>
  return (
    <ul className='flex flex-col gap-2'>
      {issues.map((i) => (
        <li key={i.code}>
          <Banner severity={i.severity}>{i.message}</Banner>
        </li>
      ))}
    </ul>
  )
}
