import { completionPercent } from '@shared/dashboard'
import { isCompleted, type LibraryGame, type UnreadReason } from '@shared/library'

export interface GameProgress {
  readonly unread: UnreadReason | null
  readonly percent: number
  readonly completed: boolean
  readonly left: number
}

export const UNREAD_COPY: Record<UnreadReason, { label: string; detail: string }> = {
  pending: { label: 'Syncing…', detail: 'Achievements not read yet' },
  failed: { label: 'Couldn’t sync', detail: 'See Accounts for details' },
  no_achievements: { label: 'No achievements', detail: 'This game has none' },
}

export function gameProgress(game: LibraryGame): GameProgress {
  const unread = game.total > 0 ? null : (game.unread ?? 'pending')
  return {
    unread,
    percent: unread === null ? completionPercent(game.unlocked, game.total) : 0,
    completed: isCompleted(game),
    left: Math.max(0, game.total - game.unlocked),
  }
}
