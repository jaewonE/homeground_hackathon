import { createFileRoute } from '@tanstack/react-router'
import { useSession } from '@/lib/session'
import { ReservationPanel } from '@/components/reservation-panel'

export const Route = createFileRoute('/admin/reservations')({
  component: () => (
    <ReservationPanel
      mode='admin'
      name={useSession.getState().name}
      dept='경영지원팀'
    />
  ),
})
