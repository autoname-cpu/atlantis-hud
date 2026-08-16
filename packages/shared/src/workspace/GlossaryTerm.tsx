import { useState, type MouseEvent, type ReactNode } from "react";
import { loadGlossary, skillAt, type Glossary } from "../glossaryClient";
import type { Point } from "../unitTooltip";
import { GlossaryPopover, type GlossaryPopoverEntry } from "./GlossaryPopover";

export type GlossaryTermKind = "skill" | "item" | "object";

/** Looks up one term in an already-loaded glossary - the part `GlossaryTerm` below tests through
 *  a fake glossary, kept separate from the fetch so the lookup itself needs no network at all. */
export function glossaryEntryFor(
  glossary: Glossary,
  kind: GlossaryTermKind,
  tag: string,
  level: number | null
): GlossaryPopoverEntry | null {
  if (kind === "skill") {
    const entry = skillAt(glossary, tag, level ?? 1);
    return entry ? { title: `${entry.name} [${entry.tag}] ${entry.level}`, text: entry.text } : null;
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
