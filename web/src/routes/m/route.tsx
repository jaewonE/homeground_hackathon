import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { useSession } from '@/lib/session'
import { MobileShell } from '@/components/mobile'

export const Route = createFileRoute('/m')({
  beforeLoad: ({ location }) => {
    const onLogin = location.pathname.replace(/\/$/, '') === '/m/login'
    if (!onLogin && useSession.getState().role !== 'employee')
      throw redirect({ to: '/m/login' })
  },
  component: MobileLayout,
})

function MobileLayout() {
  const role = useSession((s) => s.role)
  return role === 'employee' ? (
    <MobileShell>
      <Outlet />
    </MobileShell>
  ) : (
    <Outlet />
  )
}
