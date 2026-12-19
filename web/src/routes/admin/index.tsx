import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { errMsg, km } from '@/lib/format'
import { useRefresh, useTrips, useVehicles } from '@/lib/hooks'
import { currentOdo } from '@/lib/validators'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Empty, PageHeader, SectionHeader } from '@/components/app-shell'
import { confirmAsk } from '@/components/confirm'
import { Field } from '@/components/form'
import { KindBadge } from '@/components/status-badge'

export const Route = createFileRoute('/admin/')({ component: VehicleList })

function VehicleList() {
  const vehicles = useVehicles()
  const trips = useTrips()
  const refresh = useRefresh()
  const [plate, setPlate] = useState('')
  const [model, setModel] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [q, setQ] = useState('')

  const corporate = vehicles.filter((v) => v.kind === 'corporate')
  const shown = corporate.filter(
    (v) => !q || `${v.plate}${v.model}`.includes(q)
  )

  async function save() {
    try {
      if (editing) {
        await api.updateVehicle(editing, {
          plate: plate.trim(),
          model: model.trim(),
        })
        toast.success('차량 정보를 수정했습니다')
      } else {
        await api.addVehicle({ plate, model, kind: 'corporate' })
        toast.success('차량을 등록했습니다')
      }
      setEditing(null)
      setPlate('')
      setModel('')
      await refresh()
    } catch (e) {
      toast.error(errMsg(e))
    }
  }

  return (
    <>
      <PageHeader title='차량 목록' />
      <div className='grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]'>
        <section className='glass flex flex-col gap-4 self-start'>
          <h2 className='text-xl'>{editing ? '차량 수정' : '차량 등록'}</h2>
          <Field label='차량 번호'>
            <Input
              value={plate}
              onChange={(e) => setPlate(e.target.value)}
              placeholder='예: 195호6707'
            />
          </Field>
          <Field label='차종'>
            <Input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder='예: 카니발'
              onKeyDown={(e) => e.key === 'Enter' && save()}
            />
          </Field>
          <div className='flex gap-2'>
            <Button className='flex-1' onClick={save}>
              {editing ? '수정 저장' : '등록'}
            </Button>
            {editing && (
              <Button
                variant='secondary'
                onClick={() => {
                  setEditing(null)
                  setPlate('')
                  setModel('')
                }}
              >
                취소
              </Button>
            )}
          </div>
        </section>

        <section className='glass'>
          <SectionHeader title='법인차량 목록'>
            <span className='text-base text-muted-foreground'>
              {corporate.length}대
            </span>
            <Input
              className='w-52'
              placeholder='차량 번호 · 차종 검색'
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </SectionHeader>
          {shown.length === 0 ? (
            <Empty>등록된 차량이 없습니다</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>구분</TableHead>
                  <TableHead>차량 번호</TableHead>
                  <TableHead>차종</TableHead>
                  <TableHead className='text-right'>
                    현재 누적거리(km)
                  </TableHead>
                  <TableHead className='text-right'>운행 기록</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell>
                      <KindBadge kind={v.kind} />
                    </TableCell>
                    <TableCell className='font-medium text-title'>
                      {v.plate}
                    </TableCell>
                    <TableCell>{v.model}</TableCell>
                    <TableCell className='tabular text-right'>
                      {km(currentOdo(v.id, trips))}
                    </TableCell>
                    <TableCell className='tabular text-right'>
                      {trips.filter((t) => t.vehicleId === v.id).length}건
                    </TableCell>
                    <TableCell>
                      <div className='flex justify-end gap-2'>
                        <Button
                          size='sm'
                          variant='secondary'
                          onClick={() => {
                            setEditing(v.id)
                            setPlate(v.plate)
                            setModel(v.model)
                          }}
                        >
                          수정
                        </Button>
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={async () => {
                            if (
                              !(await confirmAsk({
                                title: `${v.plate} (${v.model}) 차량을 삭제할까요?`,
                                action: '삭제',
                                danger: true,
                              }))
                            )
                              return
                            try {
                              await api.removeVehicle(v.id)
                              toast.success('삭제했습니다')
                              await refresh()
                            } catch (e) {
                              toast.error(errMsg(e))
                            }
                          }}
                        >
                          삭제
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      </div>
    </>
  )
}
