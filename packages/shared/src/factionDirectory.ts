/**
 * Every faction the report has ever named - not just the ones currently visible in a region - with
 * the attitude currently declared toward each. The data behind the Factions panel.
 *
 * Two sources, merged: `DeclaredAttitudes` (the `Declared Attitudes:` block, account-wide state
 * that persists whether or not any of that faction's units are in the current report) gives the
 * complete, authoritative list of every faction with a non-default attitude; scanning every
 * region's own units catches a faction met for the first time this turn, still sitting at the
 * default and so never mentioned in that block at all.
 */

import type { DeclaredAttitudes, ReportRegion } from "@atlantis/core-client";

export type Attitude = "Hostile" | "Unfriendly" | "Neutral" | "Friendly" | "Ally";

/** Every attitude in the ruleset's own order - "A faction can have one of the following attitudes
 *  towards another faction: Ally, Friendly, Neutral, Unfriendly or Hostile" - reversed here, worst
 *  first, since that is the order a faction list is usually scanned in: who is dangerous first. */
export const ATTITUDES: readonly Attitude[] = ["Hostile", "Unfriendly", "Neutral", "Friendly", "Ally"];

/** One CSS colour per attitude - blue for Ally down to red for Hostile, each a `--color-attitude-*`
 *  custom property (`theme.css`) rather than a literal here: this file is scanned by the same
 *  "every colour goes through a token" rule any other component is (see `theme.test.ts`), so the
 *  values themselves live only in the stylesheet, in both its light and dark blocks. */
export const ATTITUDE_COLORS: Record<Attitude, string> = {
  Ally: "var(--color-attitude-ally)",
  Friendly: "var(--color-attitude-friendly)",
  Neutral: "var(--color-attitude-neutral)",
  Unfriendly: "var(--color-attitude-unfriendly)",
  Hostile: "var(--color-attitude-hostile)"
};

/** Reads a report's own attitude word into the fixed set this module works with - "ally" or
 *  "ALLY" both become "Ally" - or null for a word the report used that this build does not
 *  recognise, so a future ruleset's new attitude degrades to "unknown" rather than a crash. */
export function normaliseAttitude(word: string): Attitude | null {
  const match = ATTITUDES.find((attitude) => attitude.toLowerCase() === word.trim().toLowerCase());
  return match ?? null;
}

export type FactionDirectoryEntry = {
  id: string;
  name: string;
  /** `null` for a faction that cannot be identified at all - a lair's own guardian, say, whose
   *  report line never names a faction to declare anything toward. Shown as "-" rather than
   *  guessed at with the default attitude, which would claim a certainty nobody has. */
  attitude: Attitude | null;
};

/** The row `buildFactionDirectory` adds for every concealed-faction unit taken together, since none
 *  of them carries an id to give a row of its own - see that function's own doc comment. */
const UNKNOWN_FACTION_ID = "−";

/**
 * Builds the directory: one entry per faction id the report or the attitude block has ever named,
 * each with the attitude currently in force for it - plus, if the report describes a unit whose
 * faction line is concealed entirely (own regions' units filtered to `factionId === null`, a
 * lair's own guardian being the usual case), one further entry standing for all of them together:
 * there is no id to tell one concealed faction from another by, so they cannot be listed
 * separately, only acknowledged as present.
 *
 * `draftAttitudes`, if given, are read first and win over the report's own `Declared Attitudes:` -
 * a change queued this session but not yet sent to the server is what the panel should show as
 * current, the same posture `longOrderOf` already takes toward a unit's own orders. Its keys are
 * faction ids, or the literal `"default"` for a changed default attitude.
 */
export function buildFactionDirectory(
  attitudes: DeclaredAttitudes | null,
  regions: readonly ReportRegion[],
  draftAttitudes?: ReadonlyMap<string, string> | null
): FactionDirectoryEntry[] {
  const draftDefault = draftAttitudes?.get("default");
  const reportDefault = attitudes?.defaultAttitude ?? null;
  const fallback = normaliseAttitude(draftDefault ?? reportDefault ?? "Neutral") ?? "Neutral";

  const names = new Map<string, string>();
  let anyConcealed = false;
  for (const region of regions) {
    for (const unit of region.units) {
      if (unit.own) {
        continue;
      }
      if (unit.factionId && unit.factionName) {
        names.set(unit.factionId, unit.factionName);
      } else if (!unit.factionId) {
        anyConcealed = true;
      }
    }
  }
  for (const level of attitudes?.levels ?? []) {
    for (const faction of level.factions) {
      names.set(faction.id, faction.name);
    }
  }
  for (const id of draftAttitudes?.keys() ?? []) {
    if (id !== "default" && !names.has(id)) {
      names.set(id, id);
    }
  }

  const declared = new Map<string, Attitude>();
  for (const level of attitudes?.levels ?? []) {
    const attitude = normaliseAttitude(level.attitude);
    if (!attitude) {
      continue;
    }
    for (const faction of level.factions) {
      declared.set(faction.id, attitude);
    }
  }

  const entries: FactionDirectoryEntry[] = [];
  for (const [id, name] of names) {
    const draft = draftAttitudes?.get(id);
    const fromDraft = draft ? normaliseAttitude(draft) : null;
    const attitude = fromDraft ?? declared.get(id) ?? fallback;
    entries.push({ id, name, attitude });
  }
  if (anyConcealed) {
    entries.push({ id: UNKNOWN_FACTION_ID, name: "Unknown (concealed)", attitude: null });
  }
  return entries;
}

export type FactionSortKey = "name" | "id" | "attitude";

/** `buildFactionDirectory`'s output, ordered the way the panel's column headers ask for - `id`
 *  and `attitude` both break ties by name, so the list never looks arbitrarily shuffled within a
 *  tied group. Attitude sorts worst-to-best, matching `ATTITUDES`' own order, with the unclassifiable
 *  "-" entry always last regardless of direction: it is not better than Ally, it is simply not
 *  ranked at all. The same "always last" rule applies when sorting by id, since "-" is not a
 *  number a numeric sort could otherwise place anywhere meaningful. */
export function sortFactionDirectory(
  entries: readonly FactionDirectoryEntry[],
  key: FactionSortKey
): FactionDirectoryEntry[] {
  const byName = (a: FactionDirectoryEntry, b: FactionDirectoryEntry) =>
    a.name.localeCompare(b.name) || a.id.localeCompare(b.id);

  if (key === "name") {
    return [...entries].sort(byName);
  }
  if (key === "id") {
    return [...entries].sort((a, b) => {
      const na = Number(a.id);
      const nb = Number(b.id);
      if (Number.isNaN(na) && Number.isNaN(nb)) return byName(a, b);
      if (Number.isNaN(na)) return 1;
      if (Number.isNaN(nb)) return -1;
      return na - nb || byName(a, b);
    });
  }
  const rank = (entry: FactionDirectoryEntry) =>
    entry.attitude ? ATTITUDES.indexOf(entry.attitude) : ATTITUDES.length;
  return [...entries].sort((a, b) => rank(a) - rank(b) || byName(a, b));
}
