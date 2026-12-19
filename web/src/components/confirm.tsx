import { create } from 'zustand'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { buttonVariants } from '@/components/ui/button'

interface Ask {
  title: string
  body?: string
  /** 확인 버튼 글자. 기본 '확인' */
  action?: string
  /** 되돌릴 수 없는 동작이면 위험 버튼(빨강) */
  danger?: boolean
  /** 취소 버튼 글자. 기본 '취소' */
  cancel?: string
}
interface State {
  ask: Ask | null
  resolve: ((ok: boolean) => void) | null
}
const useConfirmStore = create<State>(() => ({ ask: null, resolve: null }))

/** 브라우저 기본 confirm() 대신 쓰는 확인 창. 확인하면 true */
export function confirmAsk(ask: Ask): Promise<boolean> {
  return new Promise((resolve) => useConfirmStore.setState({ ask, resolve }))
}

export function ConfirmHost() {
  const { ask, resolve } = useConfirmStore()
  const close = (ok: boolean) => {
    resolve?.(ok)
    useConfirmStore.setState({ ask: null, resolve: null })
  }
  return (
    <AlertDialog open={!!ask} onOpenChange={(o) => !o && close(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className='text-xl'>{ask?.title}</AlertDialogTitle>
          {ask?.body && (
            <AlertDialogDescription>{ask.body}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{ask?.cancel ?? '취소'}</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({
              variant: ask?.danger ? 'destructive' : 'default',
            })}
            onClick={() => close(true)}
          >
            {ask?.action ?? '확인'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
