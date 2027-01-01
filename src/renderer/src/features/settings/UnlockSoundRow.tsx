import { Play, X } from 'lucide-react'
import { Button } from '@/components/Button'

interface UnlockSoundRowProps {
  label: string
  fileName: string | undefined
  builtInName: string
  canPlay: boolean
  onPlay: () => void
  onChoose: () => void
  onRemove: () => void
}

export function UnlockSoundRow({
  label,
  fileName,
  builtInName,
  canPlay,
  onPlay,
  onChoose,
  onRemove,
}: UnlockSoundRowProps) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-white/4 py-2.5 pr-2.5 pl-4">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{label}</div>
        <div title={fileName} className="truncate text-[13px] text-fg-muted">
          {fileName ?? `${builtInName} (built-in)`}
        </div>
      </div>
      {fileName !== undefined && (
        <Button variant="secondary" aria-label={`Remove the ${label} file`} onClick={onRemove}>
          <X size={16} aria-hidden="true" className="my-0.5" />
        </Button>
      )}
      <Button
        variant="secondary"
        aria-label={`Play the ${label} sound`}
        disabled={!canPlay}
        onClick={onPlay}
      >
        <Play size={16} aria-hidden="true" className="my-0.5" />
      </Button>
      <Button variant="secondary" aria-label={`Choose a file for ${label}`} onClick={onChoose}>
        Choose file…
      </Button>
    </li>
  )
}
