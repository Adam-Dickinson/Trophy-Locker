import { latestUnlock } from './GameStats'
import type { AchievementCount, AchievementSet, GameAchievement } from '@shared/library'

export interface AchievementSection extends AchievementCount {
  readonly id: number | null
  readonly name: string
  readonly dlc: boolean
  readonly completed: boolean
  readonly completedAt: Date | null
  readonly shown: readonly GameAchievement[]
}

const BASE_GAME = { id: null, name: 'Base game', dlc: false }

export function toSections(
  achievements: readonly GameAchievement[],
  shown: readonly GameAchievement[],
  sets: readonly AchievementSet[],
): AchievementSection[] {
  return [BASE_GAME, ...sets]
    .map((set) => {
      const own = achievements.filter((a) => isInSet(a, set.id))
      const unlocked = own.filter((a) => a.unlocked).length
      const completed = own.length > 0 && unlocked === own.length
      return {
        ...set,
        unlocked,
        total: own.length,
        completed,
        completedAt: completed ? latestUnlock(own) : null,
        shown: shown.filter((a) => isInSet(a, set.id)),
      }
    })
    .filter((section) => section.shown.length > 0)
}

export function isOpenAtFirst(
  section: AchievementSection,
  sections: readonly AchievementSection[],
): boolean {
  return !section.completed || sections.every((other) => other.completed)
}

function isInSet(achievement: GameAchievement, setId: number | null): boolean {
  return (achievement.setId ?? null) === setId
}
