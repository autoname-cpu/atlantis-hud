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

/** Fixed orders that make sense for any unit, regardless of skills or where it stands. */
const ALWAYS: OrderSuggestion[] = [
  { kind: "insert", id: "work", label: "Work", order: "work" },
  { kind: "insert", id: "tax", label: "Tax", order: "tax" },
  { kind: "insert", id: "entertain", label: "Entertain", order: "entertain" },
  { kind: "insert", id: "guard-on", label: "Guard the hex", order: "guard 1" },
  { kind: "insert", id: "guard-off", label: "Stop guarding", order: "guard 0" },
  { kind: "insert", id: "autotax", label: "Tax automatically", order: "autotax 1" }
];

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
  glossary: Glossary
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

  return [...ALWAYS, ...produceSuggestions, { kind: "plan-move" }, ...studySuggestions(unit, glossary)];
}
