import { createFileRoute } from '@tanstack/react-router'
import { EMPLOYEES } from '@/data/master'
import { useSession } from '@/lib/session'
import { ReservationPanel } from '@/components/reservation-panel'

export const Route = createFileRoute('/employee/reservations')({
  component: Page,
})

function Page() {
  const name = useSession((s) => s.name)
  const dept = EMPLOYEES.find((e) => e.name === name)?.dept ?? ''
  return <ReservationPanel mode='employee' name={name} dept={dept} />
}
