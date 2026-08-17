/**
 * What a unit's own skills and its region's own products make worth suggesting - the logic behind
 * the right-click order menu on a unit row (`UnitOrderMenu.tsx`).
 *
 * Nothing here writes an order or opens a menu; it only answers "given this unit, standing in this
 * region, what makes sense to offer" - kept pure so every rule can be tested without a renderer,
 * the same posture `unitTable.ts` and `hexView.ts` already take.
 */

import type { ReportRegion, ReportUnit } from "@atlantis/core-client";
import { highestSkillLevel, skillPrerequisites, type Glossary } from "@atlantis/ruleset";

export type OrderSuggestion =
  | { kind: "insert"; id: string; label: string; order: string }
  | { kind: "plan-move" };

/**
 * What the menu cannot read off `ReportUnit` itself: guard is a real field there (`onGuard`, the
 * server's own last word on it), but autotax is not - a unit's report description never says so,
 * only its orders do, and only if `@autotax 1` was written with the repeat flag. `autotaxing` is
 * therefore read out of the current draft, not the report, by whoever calls `suggestOrdersFor` -
 * see `isAutotaxingOrder` for the one line that means it.
 */
export type UnitOrderStatus = { autotaxing: boolean };

/**
 * Finds every item tag a skill's own glossary text says it can PRODUCE, at or below a level - the
 * text says what each level *adds*, not what it replaces, so mining 3 can still produce the iron
 * mining 1 already could as well as the mithril mining 3 adds. `iron [IRON] to' or `iron [IRON].`
 * both end the match at the closing bracket, which is all this needs: the tag, not the sentence.
 */
const PRODUCE_MENTION = /PRODUCE\s+[a-z][a-z\s]*?\[([A-Z0-9]+)\]/gi;

export function producibleTags(glossary: Glossary, skillTag: string, atLevel: number): string[] {
  const entries = glossary.skills[skillTag] ?? [];
  const tags = new Set<string>();
  for (const entry of entries) {
    if (entry.level > atLevel) {
      continue;
    }
    for (const match of entry.text.matchAll(PRODUCE_MENTION)) {
      tags.add(match[1]);
    }
  }
  return [...tags];
}

/** Fixed orders every unit can always attempt: WORK needs nothing ("All units may WORK, regardless
 *  of skills or faction type" - règles.txt). */
const ALWAYS: OrderSuggestion[] = [{ kind: "insert", id: "work", label: "Work", order: "work" }];

function hasSkillAtLeast(unit: ReportUnit, tag: string, level: number): boolean {
  return unit.skills.some((skill) => skill.tag === tag && skill.level >= level);
}

/**
 * Whether a weapon-shaped item's own glossary text calls it one - "This is a slashing weapon...",
 * "This is a ranged armor-piercing weapon...". Matches the `PRODUCE ... [TAG]` approach elsewhere
 * in this file: read the answer out of the game's own prose rather than a hand-kept list of tags
 * that would drift the moment a new weapon appeared in a future ruleset update.
 */
const WEAPON_MENTION = /is an? [a-z][a-z-]*(?:\s+[a-z][a-z-]*)*\s*weapon\b/i;

/**
 * Whether a unit could plausibly TAX, per the rules verbatim: "A unit may TAX if it has Combat
 * skill of at least level 1, has a weapon and the appropriate skill to use it, has a mount and
 * sufficient skill to ride it in combat or is a mage who knows a spell which damages enemies."
 * ("Only units which are able to tax may be on guard" extends the identical condition to GUARD.)
 *
 * Only the first two of those four are checked - a mount capable in combat and a damaging spell
 * are not reliably distinguishable from an ordinary mount or an ordinary spell with the data this
 * module has, so a unit that qualifies only through one of those two is not currently offered TAX
 * or GUARD. Under-suggesting is the safer failure here: better to leave a real option off the menu
 * than to suggest one the unit cannot actually carry out.
 */
function isCombatReady(unit: ReportUnit, glossary: Glossary): boolean {
  if (hasSkillAtLeast(unit, "COMB", 1)) {
    return true;
  }
  return unit.items.some((item) => {
    const entry = glossary.items[item.tag];
    return entry ? WEAPON_MENTION.test(entry.text) : false;
  });
}

/** ENTERTAIN, TAX, GUARD 1 and AUTOTAX 1, each offered only when this unit could actually carry
 *  the order out - see `isCombatReady`'s own doc comment for TAX and GUARD's shared condition, and
 *  "Units with the Entertainment skill can use it to earn money" (règles.txt) for ENTERTAIN's.
 *  GUARD 0 and AUTOTAX 0 - the two ways to cancel a flag - are offered only when the flag is
 *  actually on, per `status`: suggesting "stop" for something that was never started reads as the
 *  menu not knowing what the unit is doing. */
function conditionalSuggestions(
  unit: ReportUnit,
  glossary: Glossary,
  status: UnitOrderStatus
): Extract<OrderSuggestion, { kind: "insert" }>[] {
  const suggestions: Extract<OrderSuggestion, { kind: "insert" }>[] = [];
  if (unit.onGuard) {
    suggestions.push({ kind: "insert", id: "guard-off", label: "Stop guarding", order: "guard 0" });
  }
  if (status.autotaxing) {
    suggestions.push({
      kind: "insert",
      id: "autotax-off",
      label: "Stop taxing automatically",
      order: "autotax 0"
    });
  }
  if (hasSkillAtLeast(unit, "ENTE", 1)) {
    suggestions.push({ kind: "insert", id: "entertain", label: "Entertain", order: "entertain" });
  }
  if (isCombatReady(unit, glossary)) {
    suggestions.push(
      { kind: "insert", id: "tax", label: "Tax", order: "tax" },
      { kind: "insert", id: "guard-on", label: "Guard the hex", order: "guard 1" },
      { kind: "insert", id: "autotax-on", label: "Tax automatically", order: "autotax 1" }
    );
  }
  return suggestions;
}

/**
 * Every skill worth offering to study: one already begun (continuing needs no prerequisite
 * recheck - only starting does), or one not yet begun whose prerequisites this unit's own skills
 * already satisfy. A skill this glossary's text shows no level above what the unit already has is
 * left off entirely - there is nothing further this text says it teaches.
 */
function studySuggestions(unit: ReportUnit, glossary: Glossary): Extract<OrderSuggestion, { kind: "insert" }>[] {
  const known = new Map(unit.skills.map((skill) => [skill.tag, skill.level]));
  const suggestions: Extract<OrderSuggestion, { kind: "insert" }>[] = [];

  for (const tag of Object.keys(glossary.skills)) {
    const current = known.get(tag) ?? 0;
    const ceiling = highestSkillLevel(glossary, tag) ?? 0;
    if (current >= ceiling) {
      continue;
    }
    if (current === 0) {
      const prerequisites = skillPrerequisites(glossary, tag);
      const met = prerequisites.every((req) => (known.get(req.tag) ?? 0) >= req.level);
      if (!met) {
        continue;
      }
    }
    const name = glossary.skills[tag][0]?.name ?? tag;
    suggestions.push({ kind: "insert", id: `study-${tag}`, label: `Study ${name}`, order: `study "${name}"` });
  }

  suggestions.sort((left, right) => left.label.localeCompare(right.label));
  return suggestions;
}

/**
 * The menu's full contents for one unit standing in one region.
 *
 * `region` is the raw report region (for its `products`), not a preview of pending orders - what a
 * unit could newly start producing depends on what the region is already known to yield, not on
 * what this session's draft orders have not yet been sent anywhere to change.
 */
export function suggestOrdersFor(
  unit: ReportUnit,
  region: ReportRegion | null,
  glossary: Glossary,
  status: UnitOrderStatus
): OrderSuggestion[] {
  const produced = new Set(region?.products.map((item) => item.tag) ?? []);
  const produceSuggestions: Extract<OrderSuggestion, { kind: "insert" }>[] = [];
  const offered = new Set<string>();

  for (const skill of unit.skills) {
    for (const tag of producibleTags(glossary, skill.tag, skill.level)) {
      if (!produced.has(tag) || offered.has(tag)) {
        continue;
      }
      offered.add(tag);
      const item = region?.products.find((product) => product.tag === tag);
      const name = item?.name ?? tag;
      produceSuggestions.push({
        kind: "insert",
        id: `produce-${tag}`,
        label: `Produce ${name}`,
        order: `produce "${name}"`
      });
    }
  }
  // Alphabetical, so the menu does not reorder itself between one right-click and the next as
  // Set iteration order shifts with what happened to be inserted first.
  produceSuggestions.sort((left, right) => left.label.localeCompare(right.label));

  return [
    ...ALWAYS,
    ...conditionalSuggestions(unit, glossary, status),
    ...produceSuggestions,
    { kind: "plan-move" },
    ...studySuggestions(unit, glossary)
  ];
}
