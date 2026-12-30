import { ChevronDown, CircleCheck } from 'lucide-react'
import { useId, useState } from 'react'
import { VirtualGrid } from '@/components/VirtualGrid'
import { formatUnlockDate } from '@/lib/format'
import { completionPercent } from '@shared/dashboard'
import type { ReplayTarget } from '@shared/ipc'
import type { AchievementSet, GameAchievement } from '@shared/library'
import { AchievementRow } from './AchievementRow'
import { type AchievementSection, isOpenAtFirst, toSections } from './achievement-sections'

type SectionId = AchievementSection['id']

interface AchievementSectionsProps {
  achievements: readonly GameAchievement[]
  shown: readonly GameAchievement[]
  sets?: readonly AchievementSet[]
  onReplay: (target: ReplayTarget) => void
}

export function AchievementSections({
  achievements,
  shown,
  sets = [],
  onReplay,
}: AchievementSectionsProps) {
  if (sets.length === 0) {
    return <AchievementGrid label="Achievements" achievements={shown} onReplay={onReplay} />
  }
  return <SetSections achievements={achievements} shown={shown} sets={sets} onReplay={onReplay} />
}

function SetSections({ achievements, shown, sets, onReplay }: Required<AchievementSectionsProps>) {
  const [toggled, setToggled] = useState<ReadonlyMap<SectionId, boolean>>(new Map())
  const sections = toSections(achievements, shown, sets)
  const filtered = shown.length < achievements.length

  return (
    <div className="flex flex-col gap-5">
      {sections.map((section) => {
        const open = toggled.get(section.id) ?? (filtered || isOpenAtFirst(section, sections))
        return (
          <Section
            key={section.id ?? 'base'}
            section={section}
            open={open}
            onToggle={() => setToggled(new Map(toggled).set(section.id, !open))}
            onReplay={onReplay}
          />
        )
      })}
    </div>
  )
}

interface SectionProps {
  section: AchievementSection
  open: boolean
  onToggle: () => void
  onReplay: (target: ReplayTarget) => void
}

function Section({ section, open, onToggle, onReplay }: SectionProps) {
  const id = useId()
  const { name, dlc, unlocked, total, completed, completedAt, shown } = section
  const percent = completionPercent(unlocked, total)

  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div
        className={`relative flex items-center gap-4 rounded-panel border bg-surface-1 px-5 py-4 transition-colors hover:bg-surface-2 ${
          completed ? 'border-success/40' : 'border-line'
        }`}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div className="flex items-center gap-3">
            <h2 className="min-w-0 font-display text-xl font-extrabold">
              <button
                type="button"
                id={id}
                aria-expanded={open}
                onClick={onToggle}
                className="block w-full truncate text-left after:absolute after:inset-0 after:rounded-panel focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary"
              >
                {name}
              </button>
            </h2>
            {dlc && (
              <span className="flex h-5 shrink-0 items-center rounded-full border border-line bg-surface-2 px-2 text-[10.5px] font-bold text-fg-muted">
                DLC
              </span>
            )}
            {completed && (
              <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-success">
                <CircleCheck aria-hidden="true" className="size-4" />
                {completedAt ? `Completed ${formatUnlockDate(completedAt)}` : 'Completed'}
              </span>
            )}
            <span className="ml-auto shrink-0 text-sm font-semibold text-fg-muted">
              {unlocked} / {total}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`${name} achievements unlocked`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-1.5 overflow-hidden rounded-full bg-white/9"
          >
            <div
              className={`h-full rounded-full ${completed ? 'bg-success' : 'bg-primary'}`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`size-5 shrink-0 text-fg-muted transition-transform motion-reduce:transition-none ${
            open ? '' : '-rotate-90'
          }`}
        />
      </div>
      {open && (
        <AchievementGrid label={`${name} achievements`} achievements={shown} onReplay={onReplay} />
      )}
    </section>
  )
}

interface AchievementGridProps {
  label: string
  achievements: readonly GameAchievement[]
  onReplay: (target: ReplayTarget) => void
}

function AchievementGrid({ label, achievements, onReplay }: AchievementGridProps) {
  return (
    <VirtualGrid
      items={achievements}
      label={label}
      minColumnWidth={360}
      maxColumns={2}
      gap={16}
      estimateRowHeight={96}
      getKey={(achievement) => achievement.id}
      renderItem={(achievement) => <AchievementRow achievement={achievement} onReplay={onReplay} />}
    />
  )
}
