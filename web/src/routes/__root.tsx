import { type QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { Toaster } from '@/components/ui/sonner'
import { ConfirmHost } from '@/components/confirm'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    component: () => (
      <>
        <Outlet />
        <ConfirmHost />
        <Toaster duration={3000} mobileOffset={{ bottom: 88 }} />
      </>
    ),
    notFoundComponent: () => (
      <div className='p-16 text-center text-muted-foreground'>
        페이지를 찾을 수 없습니다
      </div>
    ),
  }
)
