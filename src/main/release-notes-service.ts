import { compareVersions, notesUpTo, RELEASE_NOTES, type ReleaseNote } from '@shared/release-notes'

export interface ReleaseNotesServiceDeps {
  readonly currentVersion: string
  readonly readSeenVersion: () => string | null
  readonly saveSeenVersion: (version: string) => void
  readonly notes?: readonly ReleaseNote[]
}

export interface ReleaseNotesService {
  start(usedBefore: boolean): void
  unseen(): ReleaseNote[]
  markSeen(): void
}

export function createReleaseNotesService({
  currentVersion,
  readSeenVersion,
  saveSeenVersion,
  notes = RELEASE_NOTES,
}: ReleaseNotesServiceDeps): ReleaseNotesService {
  const markSeen = (): void => saveSeenVersion(currentVersion)

  return {
    start: (usedBefore) => {
      if (readSeenVersion() === null && !usedBefore) markSeen()
    },
    unseen: () => {
      const seen = readSeenVersion()
      return notesUpTo(currentVersion, notes).filter(({ version }) =>
        seen === null
          ? compareVersions(version, currentVersion) === 0
          : compareVersions(version, seen) > 0,
      )
    },
    markSeen,
  }
}
