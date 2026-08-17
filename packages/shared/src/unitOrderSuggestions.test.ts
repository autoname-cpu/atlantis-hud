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
  it("offers only Work to a unit with nothing else going for it", () => {
    const unit = aReportUnit({ skills: [], items: [], onGuard: false });
    const suggestions = suggestOrdersFor(unit, null, emptyGlossary(), { autotaxing: false });
    const labels = suggestions.filter((s) => s.kind === "insert").map((s) => s.label);
    expect(labels).toEqual(["Work"]);
  });

  it("always includes a move-planning entry, after the always-on orders", () => {
    const unit = aReportUnit({ skills: [] });
    const suggestions = suggestOrdersFor(unit, null, emptyGlossary(), { autotaxing: false });
    expect(suggestions).toContainEqual({ kind: "plan-move" });
  });

  it("suggests producing something only when the unit's skill and the region's products agree", () => {
    const unit = aReportUnit({ skills: [{ tag: "MINI", name: "mining", level: 1, points: 10 }] });

    const barrenRegion = aReportRegion({ products: [] });
    expect(suggestOrdersFor(unit, barrenRegion, glossary, { autotaxing: false })).not.toContainEqual(
      expect.objectContaining({ id: "produce-IRON" })
    );

    const ironRegion = aReportRegion({
      products: [{ amount: 12, name: "iron", tag: "IRON" }]
    });
    expect(suggestOrdersFor(unit, ironRegion, glossary, { autotaxing: false })).toContainEqual({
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
    expect(suggestOrdersFor(unit, region, glossary, { autotaxing: false })).not.toContainEqual(
      expect.objectContaining({ id: "produce-MITH" })
    );
  });

  it("offers no region has to say no to when there is no region at all", () => {
    const unit = aReportUnit({ skills: [{ tag: "MINI", name: "mining", level: 1, points: 10 }] });
    const produceEntries = suggestOrdersFor(unit, null, glossary, { autotaxing: false }).filter((s) =>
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
    const labels = suggestOrdersFor(unit, region, glossary, { autotaxing: false })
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
    const produceCount = suggestOrdersFor(unit, region, twinGlossary, { autotaxing: false }).filter(
      (s) => s.kind === "insert" && s.id === "produce-IRON"
    ).length;
    expect(produceCount).toBe(1);
  });
});

const skillGlossary: Glossary = {
  ...emptyGlossary(),
  skills: {
    FORC: [{ tag: "FORC", name: "force", level: 1, text: "A Foundation skill." }],
    PATT: [{ tag: "PATT", name: "pattern", level: 1, text: "A Foundation skill." }],
    SPIR: [{ tag: "SPIR", name: "spirit", level: 1, text: "A Foundation skill." }],
    GATE: [
      {
        tag: "GATE",
        name: "gate lore",
        level: 1,
        text: "This skill requires pattern [PATT] 1 and spirit [SPIR] 1 to begin to study."
      },
      { tag: "GATE", name: "gate lore", level: 2, text: "No skill report." }
    ],
    MINI: [
      { tag: "MINI", name: "mining", level: 1, text: "PRODUCE iron [IRON]." },
      { tag: "MINI", name: "mining", level: 5, text: "PRODUCE mithril [MITH]." }
    ]
  }
};

const combatGlossary: Glossary = {
  ...emptyGlossary(),
  items: {
    SWOR: { tag: "SWOR", name: "sword", text: "This is a slashing weapon and each attack deals 1." },
    GRAI: { tag: "GRAI", name: "grain", text: "A trade resource, not a weapon at all." }
  }
};

function insertLabels(
  unit: ReturnType<typeof aReportUnit>,
  glossary: Glossary = emptyGlossary(),
  status: { autotaxing: boolean } = { autotaxing: false }
) {
  return suggestOrdersFor(unit, null, glossary, status)
    .filter((s): s is Extract<typeof s, { kind: "insert" }> => s.kind === "insert")
    .map((s) => s.label);
}

describe("Entertain, gated on the Entertainment skill", () => {
  it("is withheld from a unit with no Entertainment skill", () => {
    const unit = aReportUnit({ skills: [] });
    expect(insertLabels(unit)).not.toContain("Entertain");
  });

  it("is offered once the unit has Entertainment at level 1", () => {
    const unit = aReportUnit({
      skills: [{ tag: "ENTE", name: "entertainment", level: 1, points: 10 }]
    });
    expect(insertLabels(unit)).toContain("Entertain");
  });
});

describe("Tax, Guard and Autotax, gated on being combat-ready", () => {
  it("are withheld from a unit with neither Combat nor a weapon", () => {
    const unit = aReportUnit({ skills: [], items: [] });
    const labels = insertLabels(unit, combatGlossary);
    expect(labels).not.toContain("Tax");
    expect(labels).not.toContain("Guard the hex");
    expect(labels).not.toContain("Tax automatically");
  });

  it("are offered once the unit has Combat at level 1", () => {
    const unit = aReportUnit({ skills: [{ tag: "COMB", name: "combat", level: 1, points: 10 }] });
    const labels = insertLabels(unit, combatGlossary);
    expect(labels).toContain("Tax");
    expect(labels).toContain("Guard the hex");
    expect(labels).toContain("Tax automatically");
  });

  it("are offered to a unit carrying a weapon even with no Combat skill at all", () => {
    const unit = aReportUnit({
      skills: [],
      items: [{ amount: 1, name: "sword", tag: "SWOR" }]
    });
    expect(insertLabels(unit, combatGlossary)).toContain("Tax");
  });

  it("are not offered for an item the glossary does not call a weapon", () => {
    const unit = aReportUnit({ skills: [], items: [{ amount: 40, name: "grain", tag: "GRAI" }] });
    expect(insertLabels(unit, combatGlossary)).not.toContain("Tax");
  });

  it("are not offered for an item the glossary has never heard of", () => {
    const unit = aReportUnit({ skills: [], items: [{ amount: 1, name: "mystery", tag: "MYST" }] });
    expect(insertLabels(unit, combatGlossary)).not.toContain("Tax");
  });

  it("Stop guarding and Stop taxing automatically are withheld when neither is currently on", () => {
    const unit = aReportUnit({ skills: [], items: [], onGuard: false });
    const labels = insertLabels(unit, combatGlossary, { autotaxing: false });
    expect(labels).not.toContain("Stop guarding");
    expect(labels).not.toContain("Stop taxing automatically");
  });

  it("Stop guarding is offered once the unit is actually on guard", () => {
    const unit = aReportUnit({ skills: [], items: [], onGuard: true });
    expect(insertLabels(unit, combatGlossary, { autotaxing: false })).toContain("Stop guarding");
  });

  it("Stop taxing automatically is offered once the draft says autotax is on", () => {
    const unit = aReportUnit({ skills: [], items: [], onGuard: false });
    expect(insertLabels(unit, combatGlossary, { autotaxing: true })).toContain(
      "Stop taxing automatically"
    );
  });
});

describe("suggestOrdersFor's study suggestions", () => {
  it("offers a Foundation skill the unit does not have, since it has no prerequisite", () => {
    const unit = aReportUnit({ skills: [] });
    const labels = studyLabels(unit);
    expect(labels).toContain("Study force");
  });

  it("withholds a skill whose prerequisites are not yet met", () => {
    const unit = aReportUnit({ skills: [] });
    expect(studyLabels(unit)).not.toContain("Study gate lore");
  });

  it("offers a skill once its prerequisites are met", () => {
    const unit = aReportUnit({
      skills: [
        { tag: "PATT", name: "pattern", level: 1, points: 10 },
        { tag: "SPIR", name: "spirit", level: 1, points: 10 }
      ]
    });
    expect(studyLabels(unit)).toContain("Study gate lore");
  });

  it("offers a skill missing only one of its two prerequisites not at all", () => {
    const unit = aReportUnit({ skills: [{ tag: "PATT", name: "pattern", level: 1, points: 10 }] });
    expect(studyLabels(unit)).not.toContain("Study gate lore");
  });

  it("keeps offering a skill already begun, needing no prerequisite recheck", () => {
    // Continuing mining past level 1 does not require re-meeting whatever got the unit to
    // level 1 in the first place - only starting a skill from nothing does.
    const unit = aReportUnit({ skills: [{ tag: "MINI", name: "mining", level: 1, points: 10 }] });
    expect(studyLabels(unit)).toContain("Study mining");
  });

  it("stops offering a skill this glossary's text has nothing further to teach for", () => {
    // The fixture's mining tops out at level 5 - a unit already there has nothing left to study.
    const unit = aReportUnit({ skills: [{ tag: "MINI", name: "mining", level: 5, points: 10 }] });
    expect(studyLabels(unit)).not.toContain("Study mining");
  });

  function studyLabels(unit: ReturnType<typeof aReportUnit>): string[] {
    return suggestOrdersFor(unit, null, skillGlossary, { autotaxing: false })
      .filter((s): s is Extract<typeof s, { kind: "insert" }> => s.kind === "insert")
      .map((s) => s.label)
      .filter((label) => label.startsWith("Study"));
  }
});
