import { useEffect, useState } from 'react'
import { FeedbackDialog } from './FeedbackDialog'

interface FeedbackPromptProps {
  delayMs?: number
}

export function FeedbackPrompt({ delayMs = 4000 }: FeedbackPromptProps) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false
    window.api.getFeedbackPromptDue().then(
      (due) => {
        if (due && !cancelled) timer = setTimeout(() => setOpen(true), delayMs)
      },
      () => undefined,
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [delayMs])

  if (!open) return null

  return (
    <FeedbackDialog
      onClose={(sent) => {
        setOpen(false)
        if (!sent) void window.api.answerFeedbackPrompt('later')
      }}
      onNever={() => {
        setOpen(false)
        void window.api.answerFeedbackPrompt('never')
      }}
    />
  )
}
