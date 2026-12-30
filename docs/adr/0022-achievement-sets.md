# ADR-0022: Achievement sets, and completion by the base game

- **Status:** Accepted
- **Date:** 2026-12-19

## Context

Steam's Achievement Sets (in beta from 15 October 2026, for everyone since 11 November 2026) let a developer put achievements into named sets next to the base game. A set can be tied to a DLC. PlayStation has always had the same idea as trophy groups. Trophy Locker showed one flat list, so a player who finished a game lost "Completed" when an update or DLC added achievements.

What was checked on 19 December 2026:

- `IPlayerService/GetGameAchievements` gives each achievement's set and each set's name and DLC app id, with no key.
- Of 152 games checked, 5 have sets beyond the base game. The rest have one list.
- A set's DLC app id is not always filled in: Ready or Not has sets named "... DLC" with the id 0.
- Steam tracks completion per set. A completed set stays completed, and a game counts as completed on the player's profile once any of its sets is.
- Moon Sweepers shows the problem: base game 33 of 33, then "Update 1.1" added 19. Steam shows 63% overall, with the base game completed.

## Options considered

| Option | Result |
|---|---|
| Show the sets, leave completion as it was | Simplest, but any update takes a player's completion away |
| Leave out only the sets tied to a DLC (built first, then replaced) | Free updates still took completion away, and so did DLC sets the developer did not tie to a DLC (Ready or Not). A player who finished after an update needed more for the same Platinum than one who finished before it |
| Completed once any set is, as on Steam profiles | Finishing a one-achievement DLC would complete the game |
| **Completed once the base game is; the percentage still covers updates** | Updates cannot take completion away, and the percentage still shows there is more to do |

## Decision

- A set is DLC only when the platform ties it to a DLC (`dlcappid` above 0 on Steam).
- A game is completed, and earns the app-awarded Platinum, when every base game achievement is unlocked. `isCompleted` in `shared/library.ts` is the only place that decides it.
- `unlocked`, `total` and the percentage of a game cover the base game and its sets that are not DLC. DLC is a separate count, `dlc`. `base` holds the base game's own count, and is null for a game without other sets.
- The Platinum of a game with other sets says "Every base game achievement in ...".
- On Game detail a completed set shows its date and starts closed, unless every set is completed or a filter or search is on.
- Totals across the whole library (Dashboard, Library profile, per platform) include DLC, so no unlock disappears.
- PlayStation trophy groups are sets that are not DLC: PSN counts them in its own percentage and does not say which are paid. Completion by the base game matches PlayStation's own platinum.
- Sets that cannot be read are left as they were. They never fail a game's sync.

## Consequences

**Positive:**

- Finishing a game keeps it completed, with its Platinum, when an update or DLC arrives.
- Games without sets look and count exactly as before.

**Negative:**

- One more request per Steam game on each sync, and one per PlayStation game that has groups.
- A completed game can show less than 100% (Moon Sweepers: Completed, 63%).
- A DLC set the developer did not tie to a DLC still counts towards the percentage (Ready or Not).
- A game can earn the app-awarded Platinum on its first sync after this change, dated by its last base game achievement. It is announced only if that sync also finds a new unlock.
- Archived achievements (Steam's `archived` flag) are not handled. No game checked had one.
