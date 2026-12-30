import type { Platform } from './platform'

export interface AchievementCount {
  readonly unlocked: number
  readonly total: number
}

export interface GameCounts extends AchievementCount {
  readonly base?: AchievementCount | null
}

export function isCompleted({ base, ...all }: GameCounts): boolean {
  const { unlocked, total } = base ?? all
  return total > 0 && unlocked === total
}

export function platinumDescription(gameTitle: string, baseGameOnly: boolean): string {
  return `Every ${baseGameOnly ? 'base game achievement' : 'achievement'} in ${gameTitle}`
}

export type UnreadReason = 'pending' | 'failed' | 'no_achievements'

export interface LibraryGame extends GameCounts {
  readonly id: number
  readonly title: string
  readonly platforms: readonly Platform[]
  readonly coverUrl: string | null
  readonly portraitUrl?: string | null
  readonly heroUrl?: string | null
  readonly dlc?: AchievementCount | null
  readonly unread?: UnreadReason | null
  readonly lastUnlockAt: Date | null
  readonly playtimeSeconds?: number | null
  readonly playtimePartial?: boolean
}

export interface AchievementSet {
  readonly id: number
  readonly name: string
  readonly dlc: boolean
}

export interface GameAchievement {
  readonly id: number
  readonly setId?: number | null
  readonly name: string
  readonly description: string | null
  readonly hidden: boolean
  readonly iconUrl: string | null
  readonly iconLockedUrl: string | null
  readonly globalPercent: number | null
  readonly platinum: boolean
  readonly unlocked: boolean
  readonly unlockedAt: Date | null
}

export interface AppPlatinum {
  readonly earnedAt: Date | null
}

export interface GameEntry extends GameCounts {
  readonly platformGameId: number
  readonly platform: Platform
  readonly tag: string | null
  readonly title: string
  readonly dlc?: AchievementCount | null
  readonly sets?: readonly AchievementSet[]
  readonly achievements: readonly GameAchievement[]
  readonly appPlatinum: AppPlatinum | null
  readonly unread?: UnreadReason | null
  readonly hasStorePage: boolean
  readonly playtimeSeconds?: number | null
}

export interface GameDetail {
  readonly game: LibraryGame
  readonly entries: readonly GameEntry[]
}

export interface UnlockedAchievement {
  readonly achievementId: number
  readonly gameId: number
  readonly platformGameId: number
  readonly gameTitle: string
  readonly platform: Platform
  readonly name: string
  readonly description: string | null
  readonly iconUrl: string | null
  readonly globalPercent: number | null
  readonly platinum: boolean
  readonly unlockedAt: Date | null
}

export interface RecentUnlock extends UnlockedAchievement {
  readonly kind: 'achievement'
  readonly unlockedAt: Date
}

export interface RecentPlatinum {
  readonly kind: 'platinum'
  readonly gameId: number
  readonly platformGameId: number
  readonly gameTitle: string
  readonly baseGameOnly?: boolean
  readonly platform: Platform
  readonly unlockedAt: Date
}

export type ActivityItem = RecentUnlock | RecentPlatinum

export const ACTIVITY_PAGE_SIZE = 50
export const MAX_ACTIVITY_LIMIT = 1000

export interface ActivityPage {
  readonly unlocks: readonly ActivityItem[]
  readonly hasMore: boolean
}
