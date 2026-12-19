import { Link, useNavigate } from '@tanstack/react-router'
import { CarFront } from 'lucide-react'
import { useSession } from '@/lib/session'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

export interface NavItem {
  to: string
  label: string
  exact?: boolean
}

export function AppShell({
  nav,
  children,
}: {
  nav: NavItem[]
  children: React.ReactNode
}) {
  const { role, name, logout } = useSession()
  const navigate = useNavigate()
  return (
    <div className='min-h-svh'>
      <header className='mx-auto flex min-h-16 w-full max-w-[1800px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 sm:px-6 lg:px-8'>
        <Link
          to='/'
          className='flex items-center gap-2.5'
          aria-label='처음 화면'
        >
          <span className='flex size-9 items-center justify-center rounded-xl bg-primary text-white'>
            <CarFront className='size-5' />
          </span>
          <span className='text-xl font-semibold tracking-[-0.02em] text-title'>
            법인차량 운행일지
          </span>
        </Link>
        <nav className='-mx-1 flex max-w-full items-center gap-1 overflow-x-auto px-1'>
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.exact }}
              className='shrink-0 rounded-full px-4 py-1.5 text-[15px] font-medium whitespace-nowrap text-title transition-colors duration-150 hover:bg-secondary'
              activeProps={{
                className: 'bg-primary !text-white font-bold hover:!bg-primary',
              }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className='ml-auto flex items-center gap-3'>
          <span className='flex items-center gap-2 text-[15px]'>
            <Badge variant='info'>{role === 'admin' ? '관리자' : '사원'}</Badge>
            <span className='font-medium text-title'>{name}</span>
          </span>
          <Button
            variant='secondary'
            onClick={() => {
              logout()
              navigate({ to: '/' })
            }}
          >
            역할 변경
          </Button>
        </div>
      </header>
      <main className='page-fade mx-auto w-full max-w-[1800px] px-4 pb-16 sm:px-6 lg:px-8'>
        {children}
      </main>
    </div>
  )
}

/** 화면 맨 위 제목(30px)과 오른쪽 작업 버튼 */
export function PageHeader({
  title,
  children,
  sub,
}: {
  title: string
  children?: React.ReactNode
  sub?: React.ReactNode
}) {
  return (
    <div className='mt-3 mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3'>
      <div className='min-w-0'>
        <h1 className='text-[30px] leading-[38px]'>{title}</h1>
        {sub && (
          <div className='mt-1.5 flex flex-wrap items-center gap-2'>{sub}</div>
        )}
      </div>
      {children && (
        <div className='flex flex-wrap items-center gap-3'>{children}</div>
      )}
    </div>
  )
}

export function SectionHeader({
  title,
  children,
}: {
  title: string
  children?: React.ReactNode
}) {
  return (
    <div className='mb-4 flex flex-wrap items-center justify-between gap-3'>
      <h2 className='text-xl'>{title}</h2>
      <div className='flex flex-wrap items-center gap-3'>{children}</div>
    </div>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className='py-8 text-center text-muted-foreground'>{children}</div>
  )
}
