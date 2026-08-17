import { useState, type MouseEvent, type ReactNode } from "react";
import { loadGlossary, skillUpTo, type Glossary } from "../glossaryClient";
import type { Point } from "../unitTooltip";
import { GlossaryPopover, type GlossaryPopoverEntry } from "./GlossaryPopover";

export type GlossaryTermKind = "skill" | "item" | "object";

/**
 * Looks up one term in an already-loaded glossary - the part `GlossaryTerm` below tests through a
 * fake glossary, kept separate from the fetch so the lookup itself needs no network at all.
 *
 * A skill combines every level up to the one asked for, not just the nearest one: a level's text
 * describes what that level *adds*, so an empty "No skill report." at, say, level 2 does not mean
 * level 2 has nothing to show - it means everything worth showing is still sitting at level 1, and
 * showing only the nearest level (level 2, empty) would answer a double-click with nothing at all.
 * Levels that genuinely have nothing ("No skill report.") are left out once something else in the
 * range does have text; if the whole range is empty, that message is shown once rather than
 * repeated per level.
 */
export function glossaryEntryFor(
  glossary: Glossary,
  kind: GlossaryTermKind,
  tag: string,
  level: number | null
): GlossaryPopoverEntry | null {
  if (kind === "skill") {
    const shownLevel = level ?? 1;
    const entries = skillUpTo(glossary, tag, shownLevel);
    if (entries.length === 0) {
      return null;
    }
    const title = `${entries[0].name} [${entries[0].tag}] ${shownLevel}`;
    const meaningful = entries.filter((entry) => entry.text.trim() !== "No skill report.");
    if (meaningful.length === 0) {
      return { title, text: "No skill report." };
    }
    const text =
      meaningful.length === 1
        ? meaningful[0].text
        : meaningful.map((entry) => `Level ${entry.level}: ${entry.text}`).join("\n\n");
    return { title, text };
  }
  if (kind === "item") {
    const entry = glossary.items[tag];
    return entry ? { title: `${entry.name} [${entry.tag}]`, text: entry.text } : null;
  }
  const entry = glossary.objects[tag];
  return entry ? { title: entry.name, text: entry.text } : null;
}

/**
 * Wraps a skill, item or object's name so double-clicking it opens what the glossary says about
 * it - see `docs/ui/field-marks-icons.md`'s sibling doc, `glossaryClient.ts`, for where that data
 * comes from. A term the glossary has nothing for still opens a panel, saying so plainly, rather
 * than doing nothing and leaving the double-click looking like it was not noticed.
 *
 * The glossary is fetched lazily, on the first double-click anywhere in the app - `loadGlossary`
 * caches it, so every other `GlossaryTerm` on screen reuses the one request.
 */
export function GlossaryTerm({
  kind,
  tag,
  level = null,
  children
}: {
  kind: GlossaryTermKind;
  tag: string;
  /** A skill's level, so the popover falls back to the nearest level this build's text described. */
  level?: number | null;
  children: ReactNode;
}) {
  const [open, setOpen] = useState<{ entry: GlossaryPopoverEntry; at: Point } | null>(null);

  const onDoubleClick = async (event: MouseEvent<HTMLSpanElement>) => {
    event.preventDefault();
    const at = { x: event.clientX, y: event.clientY };
    let glossary: Glossary;
    try {
      glossary = await loadGlossary();
    } catch {
      setOpen({ entry: { title: String(children), text: "Could not load the glossary." }, at });
      return;
    }
    const entry = glossaryEntryFor(glossary, kind, tag, level) ?? {
      title: String(children),
      text: "No definition in the glossary for this."
    };
    setOpen({ entry, at });
  };

  return (
    <>
      <span
        onDoubleClick={(event) => void onDoubleClick(event)}
        className="cursor-help decoration-dotted underline-offset-2 hover:underline"
        title="Double-click for details"
      >
        {children}
      </span>
      {open ? (
        <GlossaryPopover entry={open.entry} at={open.at} onDismiss={() => setOpen(null)} />
      ) : null}
    </>
  );
}
