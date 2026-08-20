/**
 * Saying how many people a unit holds, and how sure we are of it.
 *
 * A turn report writes a unit's people and its equipment as one undifferentiated list, so the two
 * can only be told apart against the scraped item catalogue. Until a report has been classified -
 * or when the catalogue does not recognise something the unit is carrying - the figure is the
 * leading item group, which is right for most units and wrong for one holding two races.
 *
 * Both presentations live here rather than in a component so the panel and the table cannot drift
 * into describing the same uncertainty two different ways, which is exactly what happened when the
 * table hand-rolled a `~` of its own.
 */

import type { ReportUnit } from "@atlantis/core-client";

/**
 * The full form, for a panel with room to explain itself.
 *
 * A classified unit holding one race reads `99`; one holding two reads `99 (50 gnolls, 49 orcs)`.
 * An unclassified unit reads `about 50`.
 */
export function describeMen(unit: ReportUnit): string {
  const total = unit.men.toLocaleString();
  if (unit.menEstimated) {
    return `about ${total}`;
  }
  if (unit.menByRace.length <= 1) {
    return total;
  }

  const races = unit.menByRace.map((race) => `${race.amount.toLocaleString()} ${race.name}`);
  return `${total} (${races.join(", ")})`;
}

/**
 * The compact form, for a table cell.
 *
 * A tilde marks a figure the parser guessed at. Zero is written out rather than left blank: a unit
 * of nobody is worth seeing, and a blank cell reads as missing data.
 */
export function describeMenBriefly(unit: ReportUnit): string {
  return `${unit.menEstimated ? "~" : ""}${unit.men.toLocaleString()}`;
}

/** Why a figure is marked as a guess, for a tooltip. */
export function whyEstimated(unit: ReportUnit): string | undefined {
  return unit.menEstimated
    ? "estimated: the report has not been matched against the item catalogue, so only the first group of people is counted"
    : undefined;
}

/**
 * One letter per standing order or flag a unit can carry between turns, in the fixed order they
 * always read in: Guard, Tax, Avoid, Behind, Hold. `onGuard` is its own field on `ReportUnit`
 * (the report's own emphasis on it), the rest come from `unit.flags` - the exact words the report
 * prints ("avoiding", "behind", "holding", "taxing"), not GUARD/AVOID/BEHIND/HOLD themselves.
 *
 * Two more letters the game has orders for - N (NOAID) and X (NOCROSS) - are deliberately absent.
 * The report's own phrasing for both ("receiving no aid", "won't cross water") does not match
 * anything the parser currently recognises as a flag at all (`KNOWN_FLAGS`,
 * `crates/core/src/report/unit.rs`), so a unit that has genuinely set either would still show
 * neither letter - not this function lying, the parser never having captured either flag to begin
 * with. Left out rather than shown as a letter that can never actually light up.
 */
const FLAG_LETTERS: ReadonlyArray<{ letter: string; label: string; flag: string }> = [
  { letter: "G", label: "Guard", flag: "on guard" },
  { letter: "T", label: "Tax", flag: "taxing" },
  { letter: "A", label: "Avoid", flag: "avoiding" },
  { letter: "B", label: "Behind", flag: "behind" },
  { letter: "H", label: "Hold", flag: "holding" }
];

export type UnitFlagLetter = { letter: string; label: string; active: boolean };

/** Every flag letter, active or not, in the fixed G/T/A/B/H order - for a table cell that wants to
 *  draw only the active ones, and a tooltip that wants to name them in full. */
export function unitFlagLetters(unit: ReportUnit): UnitFlagLetter[] {
  return FLAG_LETTERS.map(({ letter, label, flag }) => ({
    letter,
    label,
    active: letter === "G" ? unit.onGuard : unit.flags.includes(flag)
  }));
}

/** The compact form, for a table cell - just the letters that are actually active, concatenated in
 *  the fixed order, or "" for a unit carrying none of the five at all. */
export function unitFlagsBriefly(unit: ReportUnit): string {
  return unitFlagLetters(unit)
    .filter((entry) => entry.active)
    .map((entry) => entry.letter)
    .join("");
}

/** The same flags spelled out in full, comma-separated, for a tooltip explaining what the letters
 *  in the cell next to it mean - "" for a unit with none active, same as the brief form. */
export function unitFlagsInFull(unit: ReportUnit): string {
  return unitFlagLetters(unit)
    .filter((entry) => entry.active)
    .map((entry) => entry.label)
    .join(", ");
}
