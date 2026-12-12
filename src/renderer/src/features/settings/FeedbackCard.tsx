import { useId, useState } from 'react'
import { Button } from '@/components/Button'
import { FeedbackDialog } from '@/features/feedback/FeedbackDialog'

export function FeedbackCard() {
  const [open, setOpen] = useState(false)
  const id = useId()

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-panel border border-line bg-surface-1 p-5 shadow-float"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="font-display text-xl font-semibold">
          Feedback
        </h2>
        <p className="text-sm text-fg-muted">
          Tell the developer what you like, or what could be better.
        </p>
      </div>
      <Button variant="secondary" className="self-start" onClick={() => setOpen(true)}>
        Send feedback
      </Button>
      {open && <FeedbackDialog onClose={() => setOpen(false)} />}
    </section>
  )
}
