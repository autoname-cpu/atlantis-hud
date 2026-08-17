/**
 * Reads the glossary out of a game's own reference text - the "Skill reports:", "Item reports:"
 * and "Object reports:" sections a maxed-out report (or a GM's full data dump) carries, the same
 * prose a player sees for whichever skills and items their own units happen to know.
 *
 * `data.ts` next door reads a different source (the HTML data page at .../data) for a different
 * purpose: it keeps only the numbers the Rust core needs (weight, capacity, cost) and explicitly
 * throws the prose away. This file keeps only the prose - the two are complementary, not
 * competing, and neither reads the other's input format.
 */

export type SkillGlossaryEntry = {
  tag: string;
  name: string;
  level: number;
  /** The page's own words. "No skill report." is kept verbatim rather than filtered out, since
   *  it is itself the answer: this level exists but grants nothing beyond the level below it. */
  text: string;
};

export type ItemGlossaryEntry = {
  tag: string;
  name: string;
  text: string;
};

export type ObjectGlossaryEntry = {
  name: string;
  text: string;
};

export type Glossary = {
  /** Every level of every skill this text described, tag first then level. */
  skills: Record<string, SkillGlossaryEntry[]>;
  items: Record<string, ItemGlossaryEntry>;
  /** Keyed by the object's own name - objects carry no tag, unlike skills and items. */
  objects: Record<string, ObjectGlossaryEntry>;
};

export function emptyGlossary(): Glossary {
  return { skills: {}, items: {}, objects: {} };
}

const SKILL_LINE = /^([A-Za-z][A-Za-z' -]*?) \[([A-Z]+)\] (\d+): (.+)$/;
const ITEM_LINE = /^([A-Za-z][A-Za-z0-9' -]*?) \[([A-Z]+)\], (.+)$/;
const OBJECT_LINE = /^([A-Za-z][A-Za-z0-9' -]*?): (.+)$/;

/**
 * Slices the raw text into its three sections by their own headers, each running to the next
 * header or to the end of the text. A section this text does not carry (a report from a young
 * game may have no Object reports at all) is simply absent from the result rather than an error -
 * a partial glossary is still worth having, the same posture `data.ts`'s own tolerance takes.
 */
function sections(raw: string): { skills: string; items: string; objects: string } {
  const normalized = raw.replace(/\r\n/g, "\n");
  const marker = (label: string) => new RegExp(`^${label}:\\s*$`, "m");
  const at = (label: string) => normalized.match(marker(label))?.index;

  const starts = [
    { key: "skills" as const, at: at("Skill reports") },
    { key: "items" as const, at: at("Item reports") },
    { key: "objects" as const, at: at("Object reports") }
  ]
    .filter((entry): entry is { key: "skills" | "items" | "objects"; at: number } =>
      entry.at !== undefined
    )
    .sort((left, right) => left.at - right.at);

  const result = { skills: "", items: "", objects: "" };
  for (let i = 0; i < starts.length; i++) {
    const { key, at: from } = starts[i];
    const to = starts[i + 1]?.at ?? normalized.length;
    result[key] = normalized.slice(from, to);
  }
  return result;
}

/**
 * One section's body, split into its blank-line-delimited entries and unwrapped: every entry in
 * this text is one hard-wrapped paragraph, so joining its lines with a space is the whole of
 * "unwrapping" - there is no indented-field structure to tell apart, unlike a turn report's
 * region blocks (see `reportLoad.ts`'s own unwrapping for that harder case).
 */
function entries(sectionBody: string): string[] {
  return sectionBody
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .join(" ")
    )
    .filter(Boolean);
}

/**
 * Parses the glossary text a game's reference page (or a full report's appendix) carries.
 *
 * Tolerant by design, the way `data.ts` is: one line this build's patterns do not recognise -
 * some future ruleset's new phrasing - is dropped rather than aborting the whole parse, because
 * losing one entry is a much smaller failure than losing the other four hundred alongside it.
 */
export function parseGlossaryText(raw: string): Glossary {
  const { skills, items, objects } = sections(raw);
  const glossary = emptyGlossary();

  for (const entry of entries(skills)) {
    if (entry === "Skill reports:") {
      continue;
    }
    const match = SKILL_LINE.exec(entry);
    if (!match) {
      continue;
    }
    const [, name, tag, level, text] = match;
    const list = (glossary.skills[tag] ??= []);
    list.push({ tag, name: name.trim(), level: Number(level), text });
  }
  for (const entry of Object.keys(glossary.skills)) {
    glossary.skills[entry].sort((left, right) => left.level - right.level);
  }

  for (const entry of entries(items)) {
    if (entry === "Item reports:") {
      continue;
    }
    const match = ITEM_LINE.exec(entry);
    if (!match) {
      continue;
    }
    const [, name, tag, text] = match;
    // A later entry for a tag this build has already seen replaces the earlier one rather than
    // being dropped: the source is read top to bottom, so a duplicate is a correction, not noise.
    glossary.items[tag] = { tag, name: name.trim(), text };
  }

  for (const entry of entries(objects)) {
    if (entry === "Object reports:") {
      continue;
    }
    const match = OBJECT_LINE.exec(entry);
    if (!match) {
      continue;
    }
    const [, name, text] = match;
    glossary.objects[name.trim()] = { name: name.trim(), text };
  }

  return glossary;
}

/** The highest level this text described for a skill, or null if the tag is not in it at all. */
export function highestSkillLevel(glossary: Glossary, tag: string): number | null {
  const list = glossary.skills[tag];
  if (!list || list.length === 0) {
    return null;
  }
  return list[list.length - 1].level;
}

/** One skill's entry at a level, falling back downward to the nearest level this text described -
 *  a report only ever shows the levels a unit has reached, so the level just below an unreached
 *  one ("No skill report.") is usually the most useful thing to show for it. */
export function skillAt(glossary: Glossary, tag: string, level: number): SkillGlossaryEntry | null {
  const list = glossary.skills[tag];
  if (!list || list.length === 0) {
    return null;
  }
  let best: SkillGlossaryEntry | null = null;
  for (const entry of list) {
    if (entry.level <= level) {
      best = entry;
    }
  }
  return best ?? list[0];
}

/**
 * Every level's own entry, from 1 up to a given level - not just the nearest one `skillAt` finds.
 * A level's text describes what that level *adds*; it never repeats what a lower level already
 * said, so "fire 2" reading "No skill report." does not mean fire 2 has nothing to say - it means
 * everything worth saying about the skill so far is still sitting at "fire 1". Reading only the
 * nearest single level, the way a glossary popup naively might, can land squarely on an empty one
 * and show nothing at all for a skill that has plenty said about it two levels down.
 */
export function skillUpTo(glossary: Glossary, tag: string, level: number): SkillGlossaryEntry[] {
  return (glossary.skills[tag] ?? []).filter((entry) => entry.level <= level);
}

export type SkillPrerequisite = { tag: string; level: number };

/**
 * Every "requires X [TAG] N ... to begin to study" a skill's own text states, as tag/level pairs -
 * "Foundation" skills (force, pattern, spirit and their kin) have no such sentence and return an
 * empty list, exactly like a skill this glossary has never heard of does.
 *
 * The sentence sits on whichever level first describes the skill (level 1, in every case this was
 * checked against), but every level is searched rather than assuming that, the same tolerance
 * `parseGlossaryText` itself takes with the shape of the text it is given.
 */
const PREREQUISITE_CLAUSE = /requires\s+(.+?)\s+to begin to study/i;
const PREREQUISITE_ITEM = /\[([A-Z0-9]+)\]\s*(\d+)/g;

export function skillPrerequisites(glossary: Glossary, tag: string): SkillPrerequisite[] {
  const entries = glossary.skills[tag] ?? [];
  for (const entry of entries) {
    const clause = PREREQUISITE_CLAUSE.exec(entry.text);
    if (!clause) {
      continue;
    }
    return [...clause[1].matchAll(PREREQUISITE_ITEM)].map((match) => ({
      tag: match[1],
      level: Number(match[2])
    }));
  }
  return [];
}
