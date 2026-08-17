import { aReportRegion, aReportUnit } from "@atlantis/core-client";
import { emptyGlossary, type Glossary } from "@atlantis/ruleset";
import { describe, expect, it } from "vitest";
import { producibleTags, suggestOrdersFor } from "./unitOrderSuggestions";

const glossary: Glossary = {
  ...emptyGlossary(),
  skills: {
    MINI: [
      {
        tag: "MINI",
        name: "mining",
        level: 1,
        text: "A unit with this skill may PRODUCE iron [IRON] at a rate of 1 per man-month."
      },
      {
        tag: "MINI",
        name: "mining",
        level: 3,
        text: "A unit with this skill may PRODUCE mithril [MITH] at a rate of 1 per man-month."
      }
    ],
    FARM: [
      { tag: "FARM", name: "farming", level: 1, text: "PRODUCE grain [GRAI] at a rate of 1." }
    ],
    ENTE: [{ tag: "ENTE", name: "entertainment", level: 1, text: "No skill report." }]
  }
};

describe("producibleTags", () => {
  it("finds the tag a level-1 entry mentions", () => {
    expect(producibleTags(glossary, "MINI", 1)).toEqual(["IRON"]);
  });

  it("adds what a higher level's own entry mentions, on top of the lower one's", () => {
    expect(producibleTags(glossary, "MINI", 3)).toEqual(["IRON", "MITH"]);
  });

  it("does not look ahead to a level the unit has not reached", () => {
    expect(producibleTags(glossary, "MINI", 2)).toEqual(["IRON"]);
  });

  it("is empty for a skill this glossary has nothing for", () => {
    expect(producibleTags(glossary, "GHOST", 5)).toEqual([]);
  });

  it("is empty for a skill whose text never mentions PRODUCE", () => {
    expect(producibleTags(glossary, "ENTE", 1)).toEqual([]);
  });
});

describe("suggestOrdersFor", () => {
  it("always offers the same fixed set of unconditional orders", () => {
    const unit = aReportUnit({ skills: [] });
    const suggestions = suggestOrdersFor(unit, null, emptyGlossary());
    const labels = suggestions.filter((s) => s.kind === "insert").map((s) => s.label);
    expect(labels).toEqual([
      "Work",
      "Tax",
      "Entertain",
      "Guard the hex",
      "Stop guarding",
      "Tax automatically"
    ]);
  });

  it("always ends with a move-planning entry and a study entry", () => {
    const unit = aReportUnit({ skills: [] });
    const suggestions = suggestOrdersFor(unit, null, emptyGlossary());
    expect(suggestions.at(-2)).toEqual({ kind: "plan-move" });
    expect(suggestions.at(-1)).toEqual({ kind: "study" });
  });

  it("suggests producing something only when the unit's skill and the region's products agree", () => {
    const unit = aReportUnit({ skills: [{ tag: "MINI", name: "mining", level: 1, points: 10 }] });

    const barrenRegion = aReportRegion({ products: [] });
    expect(suggestOrdersFor(unit, barrenRegion, glossary)).not.toContainEqual(
      expect.objectContaining({ id: "produce-IRON" })
    );

    const ironRegion = aReportRegion({
      products: [{ amount: 12, name: "iron", tag: "IRON" }]
    });
    expect(suggestOrdersFor(unit, ironRegion, glossary)).toContainEqual({
      kind: "insert",
      id: "produce-IRON",
      label: "Produce iron",
      order: 'produce "iron"'
    });
  });

  it("does not suggest producing something the unit's skills cannot reach yet", () => {
    // Level 1 mining cannot produce mithril - see the fixture glossary above.
    const unit = aReportUnit({ skills: [{ tag: "MINI", name: "mining", level: 1, points: 10 }] });
    const region = aReportRegion({ products: [{ amount: 3, name: "mithril", tag: "MITH" }] });
    expect(suggestOrdersFor(unit, region, glossary)).not.toContainEqual(
      expect.objectContaining({ id: "produce-MITH" })
    );
  });

  it("offers no region has to say no to when there is no region at all", () => {
    const unit = aReportUnit({ skills: [{ tag: "MINI", name: "mining", level: 1, points: 10 }] });
    const produceEntries = suggestOrdersFor(unit, null, glossary).filter((s) =>
      s.kind === "insert" ? s.id.startsWith("produce-") : false
    );
    expect(produceEntries).toEqual([]);
  });

  it("combines several skills' products, each offered once, sorted by label", () => {
    const unit = aReportUnit({
      skills: [
        { tag: "MINI", name: "mining", level: 3, points: 10 },
        { tag: "FARM", name: "farming", level: 1, points: 10 }
      ]
    });
    const region = aReportRegion({
      products: [
        { amount: 12, name: "iron", tag: "IRON" },
        { amount: 3, name: "mithril", tag: "MITH" },
        { amount: 40, name: "grain", tag: "GRAI" }
      ]
    });
    const labels = suggestOrdersFor(unit, region, glossary)
      .filter((s): s is Extract<typeof s, { kind: "insert" }> => s.kind === "insert")
      .map((s) => s.label)
      .filter((label) => label.startsWith("Produce"));
    expect(labels).toEqual(["Produce grain", "Produce iron", "Produce mithril"]);
  });

  it("never suggests the same product twice even if two skills both reach it", () => {
    const twinGlossary: Glossary = {
      ...emptyGlossary(),
      skills: {
        MINI: glossary.skills.MINI,
        QUAR: [
          { tag: "QUAR", name: "quarrying", level: 1, text: "PRODUCE iron [IRON] as well." }
        ]
      }
    };
    const unit = aReportUnit({
      skills: [
        { tag: "MINI", name: "mining", level: 1, points: 10 },
        { tag: "QUAR", name: "quarrying", level: 1, points: 10 }
      ]
    });
    const region = aReportRegion({ products: [{ amount: 12, name: "iron", tag: "IRON" }] });
    const produceCount = suggestOrdersFor(unit, region, twinGlossary).filter(
      (s) => s.kind === "insert" && s.id === "produce-IRON"
    ).length;
    expect(produceCount).toBe(1);
  });
});
