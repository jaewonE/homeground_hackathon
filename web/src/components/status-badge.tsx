import type { VehicleKind } from '@/lib/types'
import type { MaintLevel, TripState } from '@/lib/validators'
import { Badge } from '@/components/ui/badge'

const STATE: Record<
  TripState,
  { label: string; variant: 'success' | 'warning' | 'danger' }
> = {
  ok: { label: '정상', variant: 'success' },
  warn: { label: '확인 필요', variant: 'warning' },
  error: { label: '이상 기록', variant: 'danger' },
}
export const STATE_LABEL: Record<TripState, string> = {
  ok: '정상',
  warn: '확인 필요',
  error: '이상 기록',
}

export function TripStateBadge({ state }: { state: TripState }) {
  const m = STATE[state]
  return <Badge variant={m.variant}>{m.label}</Badge>
}

export function ConfirmBadge({ confirmed }: { confirmed: boolean }) {
  return (
    <Badge variant={confirmed ? 'success' : 'neutral'}>
      {confirmed ? '확인' : '미확인'}
    </Badge>
  )
}

export function KindBadge({ kind }: { kind: VehicleKind }) {
  return (
    <Badge variant={kind === 'corporate' ? 'info' : 'neutral'}>
      {kind === 'corporate' ? '법인' : '개인'}
    </Badge>
  )
}

const MAINT: Record<
  MaintLevel,
  { label: string; variant: 'success' | 'warning' | 'danger' }
> = {
  ok: { label: '정상', variant: 'success' },
  soon: { label: '교체 임박', variant: 'warning' },
  over: { label: '교체 필요', variant: 'danger' },
}
export function MaintBadge({ level }: { level: MaintLevel }) {
  const m = MAINT[level]
  return <Badge variant={m.variant}>{m.label}</Badge>
}
