import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { EMPLOYEES } from '@/data/master'
import { CarFront } from 'lucide-react'
import { useSession } from '@/lib/session'
import { Button } from '@/components/ui/button'
import { MField, MSelect } from '@/components/mobile'

export const Route = createFileRoute('/m/login')({ component: Login })

function Login() {
  const login = useSession((s) => s.login)
  const navigate = useNavigate()
  const [who, setWho] = useState(EMPLOYEES[0].name)
  return (
    <div className='page-fade mx-auto flex min-h-svh w-full max-w-[480px] flex-col justify-center gap-8 px-5 py-12'>
      <div className='flex items-center gap-3.5'>
        <span className='flex size-14 items-center justify-center rounded-2xl bg-primary text-white'>
          <CarFront className='size-7' />
        </span>
        <div>
          <h1 className='text-[26px] leading-9'>법인차량 운행일지</h1>
          <p className='text-muted-foreground'>사원용 모바일</p>
        </div>
      </div>
      <section className='glass flex flex-col gap-5 !p-5'>
        <MField label='사원'>
          <MSelect value={who} onChange={(e) => setWho(e.target.value)}>
            {EMPLOYEES.map((e) => (
              <option key={e.id} value={e.name}>
                {e.name} · {e.dept}
              </option>
            ))}
          </MSelect>
        </MField>
        <Button
          size='lg'
          className='h-12'
          onClick={() => {
            login('employee', who)
            navigate({ to: '/m' })
          }}
        >
          시작하기
        </Button>
      </section>
    </div>
  )
}
