/**
 * Every faction the report has ever named - not just the ones currently visible in a region - with
 * the attitude currently declared toward each, plus the account's own default attitude as its own
 * row. The data behind the Factions panel.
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
  attitude: Attitude;
};

/** The row every directory carries for the account's own default attitude - `DECLARE DEFAULT`'s
 *  own key, so editing this row writes through exactly that order rather than a fake per-faction
 *  one; see `buildFactionDirectory`'s own doc comment for why this row exists at all. */
export const DEFAULT_ATTITUDE_ID = "default";

/** Explains the default row's own name ("Default") is deliberately short so the row reads at a
 *  glance; the full reasoning goes here instead, for wherever the panel wants a tooltip. */
export const DEFAULT_ATTITUDE_HINT =
  "Applies to any faction not individually listed here, and to anyone whose faction cannot be identified at all.";

/**
 * Builds the directory: one entry per faction id the report or the attitude block has ever named,
 * each with the attitude currently in force for it - and always, first, the account's own default
 * attitude as a row of its own, under `DEFAULT_ATTITUDE_ID`.
 *
 * The default row is not a convenience - it is the *only* lever for a faction this build cannot
 * identify at all (a lair's own guardian, say, whose report line names no faction to declare
 * toward individually). The rules are explicit about this: "If a unit can see another unit, but
 * does not have high enough Observation skill to determine its faction, it will treat the unit
 * using the faction's default attitude... because it does not know the unit's identity." Setting
 * the default to Hostile is how a player attacks unidentified monsters on sight; there is no
 * DECLARE that could name them individually, because nothing here - or in the report itself - has
 * a faction id to give one.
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
  const draftDefault = draftAttitudes?.get(DEFAULT_ATTITUDE_ID);
  const reportDefault = attitudes?.defaultAttitude ?? null;
  const fallback = normaliseAttitude(draftDefault ?? reportDefault ?? "Neutral") ?? "Neutral";

  const names = new Map<string, string>();
  for (const region of regions) {
    for (const unit of region.units) {
      if (!unit.own && unit.factionId && unit.factionName) {
        names.set(unit.factionId, unit.factionName);
      }
    }
  }
  for (const level of attitudes?.levels ?? []) {
    for (const faction of level.factions) {
      names.set(faction.id, faction.name);
    }
  }
  for (const id of draftAttitudes?.keys() ?? []) {
    if (id !== DEFAULT_ATTITUDE_ID && !names.has(id)) {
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

  const entries: FactionDirectoryEntry[] = [
    {
      id: DEFAULT_ATTITUDE_ID,
      name: "Default",
      attitude: fallback
    }
  ];
  for (const [id, name] of names) {
    const draft = draftAttitudes?.get(id);
    const fromDraft = draft ? normaliseAttitude(draft) : null;
    const attitude = fromDraft ?? declared.get(id) ?? fallback;
    entries.push({ id, name, attitude });
  }
  return entries;
}

export type FactionSortKey = "name" | "id" | "attitude";

/**
 * `buildFactionDirectory`'s output, ordered the way the panel's column headers ask for - `id` and
 * `attitude` both break ties by name, so the list never looks arbitrarily shuffled within a tied
 * group. Attitude sorts worst-to-best, matching `ATTITUDES`' own order.
 *
 * The default row's id is the word "default", not a number, so a numeric sort has nothing to
 * compare it against - it sorts last there regardless of direction, the one place this function
 * does not simply invert for a descending pull, since "last" is itself the only sensible answer
 * for something that was never a number to begin with.
 */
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
  return [...entries].sort(
    (a, b) => ATTITUDES.indexOf(a.attitude) - ATTITUDES.indexOf(b.attitude) || byName(a, b)
  );
}
