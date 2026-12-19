import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { useSession } from '@/lib/session'
import { AppShell } from '@/components/app-shell'

export const Route = createFileRoute('/employee')({
  beforeLoad: () => {
    if (useSession.getState().role !== 'employee') throw redirect({ to: '/' })
  },
  component: () => (
    <AppShell
      nav={[
        { to: '/employee', label: '개인차량 기록', exact: true },
        { to: '/employee/reservations', label: '법인차량 예약' },
      ]}
    >
      <Outlet />
    </AppShell>
  ),
})
