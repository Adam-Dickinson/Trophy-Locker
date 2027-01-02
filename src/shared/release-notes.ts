export interface ReleaseNote {
  readonly version: string
  readonly changes: readonly string[]
}

export const RELEASE_NOTES: readonly ReleaseNote[] = [
  {
    version: '1.6.0',
    changes: [
      'Choose how your unlocks sound. Pick from four built-in sounds: Classic, Arcade, Soft bell and Deep.',
      'Use your own MP3, WAV or OGG files, with a different one for Common, Uncommon, Rare, Ultra Rare and Platinum, or one for all of them.',
      'Play any of the sounds from Settings, under Sound, before you unlock something.',
    ],
  },
  {
    version: '1.5.1',
    changes: [
      'Games that fail to sync no longer say “Syncing…” forever. They now say they couldn’t sync, and the Accounts screen tells you why.',
      'Trophy Locker now tells you when a private Steam profile is stopping your achievements from being read, and how to fix it.',
      'Games without any achievements now say so.',
      'Add-on achievements have their own sections on a game’s page, and a game counts as completed once its base game is.',
      'A platform that stops answering no longer holds up the rest of your games for minutes.',
      'This “What’s new” window appears after an update. You can open it again from Settings, under Updates.',
    ],
  },
  {
    version: '1.5.0',
    changes: [
      'Send feedback straight from the app, from Settings.',
      'Signing in to EA works again after EA moved its sign-in page.',
    ],
  },
]

export function compareVersions(a: string, b: string): number {
  const [left, right] = [versionParts(a), versionParts(b)]
  for (let index = 0; index < 3; index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

export function notesUpTo(
  version: string,
  notes: readonly ReleaseNote[] = RELEASE_NOTES,
): ReleaseNote[] {
  return notes.filter((note) => compareVersions(note.version, version) <= 0)
}

function versionParts(version: string): number[] {
  return version.split('.').map((part) => Number.parseInt(part, 10) || 0)
}
