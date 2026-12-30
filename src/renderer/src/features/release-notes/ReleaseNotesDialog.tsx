import { useEffect, useId } from 'react'
import { Button } from '@/components/Button'
import type { ReleaseNote } from '@shared/release-notes'

interface ReleaseNotesDialogProps {
  notes: readonly ReleaseNote[]
  onClose: () => void
}

export function ReleaseNotesDialog({ notes, onClose }: ReleaseNotesDialogProps) {
  const id = useId()

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-labelledby={`${id}-title`}
      className="fixed right-6 bottom-6 z-50 flex max-h-[calc(100%-48px)] w-112 max-w-[calc(100%-48px)] flex-col gap-4 rounded-panel border border-line bg-surface-1 p-5 shadow-float"
    >
      <h2 id={`${id}-title`} className="font-display text-xl font-semibold">
        What’s new in Trophy Locker
      </h2>
      <div
        role="region"
        aria-label="Changes"
        tabIndex={0}
        className="flex min-h-0 flex-col gap-4 overflow-y-auto"
      >
        {notes.map((note) => (
          <section key={note.version} aria-labelledby={`${id}-${note.version}`}>
            <h3 id={`${id}-${note.version}`} className="text-sm font-semibold">
              Version {note.version}
            </h3>
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm text-fg-muted">
              {note.changes.map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <Button autoFocus className="self-start" onClick={onClose}>
        Got it
      </Button>
    </div>
  )
}
