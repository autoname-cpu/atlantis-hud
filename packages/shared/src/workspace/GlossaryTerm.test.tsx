import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { emptyGlossary, type Glossary } from "../glossaryClient";
import { glossaryEntryFor, GlossaryTerm } from "./GlossaryTerm";

/**
 * The repository has no jsdom, so the double-click itself - opening the popover, positioning it,
 * dismissing it - is the smoke suite's job, the same posture every other interactive component
 * here takes (see `UnitTableDock.test.tsx`'s own note). What is checkable without a browser: the
 * pure lookup `GlossaryTerm` calls into, and that both components render sensible markup for a
 * state handed to them directly.
 */

const glossary: Glossary = {
  ...emptyGlossary(),
  skills: {
    MINI: [
      { tag: "MINI", name: "mining", level: 1, text: "Level one text." },
      { tag: "MINI", name: "mining", level: 3, text: "Level three text." }
    ]
  },
  items: { GRAI: { tag: "GRAI", name: "grain", text: "A trade resource." } },
  objects: { Fort: { name: "Fort", text: "This is a building." } }
};

describe("glossaryEntryFor", () => {
  it("finds a skill at the level it was asked for", () => {
    expect(glossaryEntryFor(glossary, "skill", "MINI", 1)).toEqual({
      title: "mining [MINI] 1",
      text: "Level one text."
    });
  });

  it("falls back to the nearest level below when the exact one is not described", () => {
    expect(glossaryEntryFor(glossary, "skill", "MINI", 2)).toEqual({
      title: "mining [MINI] 1",
      text: "Level one text."
    });
  });

  it("treats a missing level as level 1", () => {
    expect(glossaryEntryFor(glossary, "skill", "MINI", null)).toEqual({
      title: "mining [MINI] 1",
      text: "Level one text."
    });
  });

  it("finds an item by its tag", () => {
    expect(glossaryEntryFor(glossary, "item", "GRAI", null)).toEqual({
      title: "grain [GRAI]",
      text: "A trade resource."
    });
  });

  it("finds an object by its name", () => {
    expect(glossaryEntryFor(glossary, "object", "Fort", null)).toEqual({
      title: "Fort",
      text: "This is a building."
    });
  });

  it("returns null for a tag the glossary has nothing for", () => {
    expect(glossaryEntryFor(glossary, "item", "GHOST", null)).toBeNull();
    expect(glossaryEntryFor(glossary, "skill", "GHOST", 1)).toBeNull();
    expect(glossaryEntryFor(glossary, "object", "Nowhere", null)).toBeNull();
  });
});

describe("GlossaryTerm markup", () => {
  it("renders its children as a double-clickable span, with no popover open yet", () => {
    const markup = renderToStaticMarkup(
      <GlossaryTerm kind="item" tag="GRAI">
        grain GRAI
      </GlossaryTerm>
    );
    expect(markup).toContain("grain GRAI");
    expect(markup).toContain("Double-click for details");
    expect(markup).not.toContain('data-testid="glossary-popover"');
  });
});

/*
 * GlossaryPopover itself is not tested here, the same way UnitTooltip.tsx has no test of its
 * own: both call createPortal(..., document.body), and the repository has no jsdom - there is no
 * `document` for a portal to reach at all outside a real browser. Its markup is covered by the
 * smoke suite once one exists for it; what is unit-testable is everything above it.
 */
