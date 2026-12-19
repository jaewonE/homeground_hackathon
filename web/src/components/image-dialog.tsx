import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

export function PhotoThumb({
  src,
  title,
  className = 'h-[60px] w-[80px]',
  contain,
}: {
  src: string | null
  title: string
  className?: string
  /** true면 사진 전체를 보여 준다(상세). 기본은 꽉 채워 자른다(목록). */
  contain?: boolean
}) {
  if (!src)
    return (
      <div
        className={`${className} flex items-center justify-center rounded-xl border border-dashed border-border bg-muted text-[12px] text-muted-foreground`}
      >
        사진 없음
      </div>
    )
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type='button'
          aria-label={`${title} 크게 보기`}
          className={`${className} overflow-hidden rounded-xl border border-border bg-muted`}
        >
          <img
            src={src}
            alt={title}
            className={`size-full ${contain ? 'bg-muted object-contain' : 'object-cover'}`}
          />
        </button>
      </DialogTrigger>
      <DialogContent className='sm:max-w-3xl'>
        <DialogHeader>
          <DialogTitle className='text-xl'>{title}</DialogTitle>
        </DialogHeader>
        <div className='max-h-[78vh] overflow-auto rounded-xl border border-border bg-muted'>
          <img src={src} alt={title} className='mx-auto max-h-[75vh]' />
        </div>
      </DialogContent>
    </Dialog>
  )
}
