import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { useSession } from '@/lib/session'
import { AppShell } from '@/components/app-shell'

export const Route = createFileRoute('/admin')({
  beforeLoad: () => {
    if (useSession.getState().role !== 'admin') throw redirect({ to: '/' })
  },
  component: () => (
    <AppShell
      nav={[
        { to: '/admin', label: '차량 목록', exact: true },
        { to: '/admin/trips', label: '운행 기록' },
        { to: '/admin/reservations', label: '예약' },
        { to: '/admin/maintenance', label: '정비 관리' },
        { to: '/admin/stats', label: '운영 현황' },
      ]}
    >
      <Outlet />
    </AppShell>
  ),
})
