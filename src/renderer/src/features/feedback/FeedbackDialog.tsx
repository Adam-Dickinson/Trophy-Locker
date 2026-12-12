import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/Button'
import {
  MAX_FEEDBACK_EMAIL,
  MAX_FEEDBACK_MESSAGE,
  type FeedbackFailure,
  type FeedbackMood,
} from '@shared/feedback'

type SendState = 'idle' | 'sending' | 'sent' | FeedbackFailure

interface FeedbackDialogProps {
  onClose: (sent: boolean) => void
  onNever?: () => void
}

const WRITE_COPY: Record<FeedbackMood, { title: string; prompt: string }> = {
  enjoying: { title: 'Glad to hear it!', prompt: 'What do you like most?' },
  not_enjoying: { title: 'Sorry to hear that', prompt: 'What could be better?' },
}

const FAILURE_COPY: Record<FeedbackFailure, string> = {
  network: 'Could not reach the feedback service. Check your connection and try again.',
  rejected: 'The feedback service did not take the message. Please try again later.',
  invalid_input: 'Check the email address, or leave it empty.',
}

const LINK = 'text-sm text-fg-muted underline-offset-2 hover:text-fg hover:underline'

export function FeedbackDialog({ onClose, onNever }: FeedbackDialogProps) {
  const [mood, setMood] = useState<FeedbackMood | null>(null)
  const [message, setMessage] = useState('')
  const [replyTo, setReplyTo] = useState('')
  const [state, setState] = useState<SendState>('idle')
  const id = useId()
  const sent = state === 'sent'

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose(sent)
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose, sent])

  async function send(chosen: FeedbackMood) {
    setState('sending')
    try {
      const result = await window.api.sendFeedback({
        mood: chosen,
        message: message.trim(),
        replyTo: replyTo.trim() === '' ? null : replyTo.trim(),
      })
      setState(result.ok ? 'sent' : result.reason)
    } catch {
      setState('network')
    }
  }

  const title = sent ? 'Thank you!' : mood ? WRITE_COPY[mood].title : 'Enjoying Trophy Locker?'

  return (
    <div
      role="dialog"
      aria-labelledby={`${id}-title`}
      className="fixed right-6 bottom-6 z-50 flex w-96 max-w-[calc(100%-48px)] flex-col gap-4 rounded-panel border border-line bg-surface-1 p-5 shadow-float"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id={`${id}-title`} className="font-display text-xl font-semibold">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close feedback"
          className={LINK}
          onClick={() => onClose(sent)}
        >
          ✕
        </button>
      </div>

      {sent ? (
        <>
          <p className="text-sm text-fg-muted">Your feedback is on its way to the developer.</p>
          <Button autoFocus className="self-start" onClick={() => onClose(true)}>
            Done
          </Button>
        </>
      ) : mood === null ? (
        <>
          <p className="text-sm text-fg-muted">A quick answer helps decide what to build next.</p>
          <div className="flex gap-3">
            <Button autoFocus onClick={() => setMood('enjoying')}>
              Yes!
            </Button>
            <Button variant="secondary" onClick={() => setMood('not_enjoying')}>
              Not really
            </Button>
          </div>
          {onNever && (
            <div className="flex gap-4">
              <button type="button" className={LINK} onClick={() => onClose(false)}>
                Maybe later
              </button>
              <button type="button" className={LINK} onClick={onNever}>
                Don’t ask again
              </button>
            </div>
          )}
        </>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void send(mood)
          }}
        >
          <label className="flex flex-col gap-2 text-sm text-fg-muted">
            {WRITE_COPY[mood].prompt}
            <textarea
              autoFocus
              rows={4}
              maxLength={MAX_FEEDBACK_MESSAGE}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              disabled={state === 'sending'}
              className="resize-none rounded-control border border-line bg-canvas px-3 py-2 text-fg"
            />
          </label>
          <label className="flex flex-col gap-2 text-sm text-fg-muted">
            Your email, if you would like a reply (optional)
            <input
              type="email"
              maxLength={MAX_FEEDBACK_EMAIL}
              value={replyTo}
              onChange={(event) => setReplyTo(event.target.value)}
              disabled={state === 'sending'}
              className="rounded-control border border-line bg-canvas px-3 py-2 text-fg"
            />
          </label>
          <p className="text-xs text-fg-subtle">
            Sent to the developer with your app and Windows versions. Nothing else from Trophy
            Locker is included.
          </p>
          {state !== 'idle' && state !== 'sending' && (
            <p role="alert" className="text-sm text-danger">
              {FAILURE_COPY[state]}
            </p>
          )}
          <div className="flex items-center gap-4">
            <Button type="submit" disabled={message.trim() === '' || state === 'sending'}>
              {state === 'sending' ? 'Sending…' : 'Send'}
            </Button>
            <button type="button" className={LINK} onClick={() => onClose(false)}>
              Not now
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
