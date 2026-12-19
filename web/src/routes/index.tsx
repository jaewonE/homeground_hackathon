import { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ADMINS, EMPLOYEES } from '@/data/master'
import { CarFront, ShieldCheck, UserRound } from 'lucide-react'
import { useSession } from '@/lib/session'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, NativeSelect } from '@/components/form'

export const Route = createFileRoute('/')({ component: Home })

function RoleIcon({ children }: { children: React.ReactNode }) {
  return (
    <span className='flex size-11 items-center justify-center rounded-full bg-secondary text-primary'>
      {children}
    </span>
  )
}

function Home() {
  const login = useSession((s) => s.login)
  const navigate = useNavigate()
  const [who, setWho] = useState(EMPLOYEES[0].name)
  const admin = ADMINS[0]

  return (
    <div className='page-fade mx-auto flex min-h-svh w-full max-w-[880px] flex-col justify-center gap-10 px-4 py-16'>
      <div className='flex items-center gap-4'>
        <span className='flex size-14 items-center justify-center rounded-2xl bg-primary text-white'>
          <CarFront className='size-7' />
        </span>
        <div>
          <h1 className='text-[30px] leading-[38px]'>법인차량 운행일지</h1>
          <p className='text-muted-foreground'>
            계기판 사진으로 운행을 기록하고, 차량 예약까지 한곳에서
          </p>
        </div>
      </div>

      <div className='grid gap-6 sm:grid-cols-2'>
        <section className='glass flex flex-col gap-5'>
          <div className='flex items-center gap-3'>
            <RoleIcon>
              <UserRound className='size-5' />
            </RoleIcon>
            <h2 className='text-xl'>일반 사원</h2>
          </div>
          <Field label='사원'>
            <NativeSelect value={who} onChange={(e) => setWho(e.target.value)}>
              {EMPLOYEES.map((e) => (
                <option key={e.id} value={e.name}>
                  {e.name} · {e.dept}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Button
            className='mt-auto'
            size='lg'
            onClick={() => {
              login('employee', who)
              navigate({ to: '/employee' })
            }}
          >
            사원으로 입장
          </Button>
        </section>

        <section className='glass flex flex-col gap-5'>
          <div className='flex items-center gap-3'>
            <RoleIcon>
              <ShieldCheck className='size-5' />
            </RoleIcon>
            <h2 className='text-xl'>관리자</h2>
          </div>
          <Field label='관리자'>
            <Input value={`${admin.name} · ${admin.dept}`} disabled />
          </Field>
          <Button
            className='mt-auto'
            size='lg'
            onClick={() => {
              login('admin', admin.name)
              navigate({ to: '/admin' })
            }}
          >
            관리자로 입장
          </Button>
        </section>
      </div>
      <Link
        to='/m'
        className='self-start text-[15px] font-semibold text-primary hover:underline'
      >
        휴대폰 화면(모바일) 열기
      </Link>
    </div>
  )
}
