import { useEffect, useState } from 'react'
import type { ReleaseNote } from '@shared/release-notes'
import { ReleaseNotesDialog } from './ReleaseNotesDialog'

interface ReleaseNotesPromptProps {
  onNothingNew: () => void
}

export function ReleaseNotesPrompt({ onNothingNew }: ReleaseNotesPromptProps) {
  const [notes, setNotes] = useState<readonly ReleaseNote[]>([])

  useEffect(() => {
    let cancelled = false
    window.api.getUnseenReleaseNotes().then(
      (unseen) => {
        if (cancelled) return
        if (unseen.length > 0) setNotes(unseen)
        else onNothingNew()
      },
      () => {
        if (!cancelled) onNothingNew()
      },
    )
    return () => {
      cancelled = true
    }
  }, [onNothingNew])

  if (notes.length === 0) return null

  return (
    <ReleaseNotesDialog
      notes={notes}
      onClose={() => {
        setNotes([])
        void window.api.markReleaseNotesSeen()
      }}
    />
  )
}
