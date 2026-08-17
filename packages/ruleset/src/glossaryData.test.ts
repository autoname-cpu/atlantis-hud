import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  emptyGlossary,
  highestSkillLevel,
  parseGlossaryText,
  skillAt,
  skillPrerequisites,
  skillUpTo,
  type Glossary
} from "./glossaryData";

const GLOSSARY_TXT = readFileSync(
  fileURLToPath(new URL("../../../tests/fixtures/ruleset/neworigins-glossary.txt", import.meta.url)),
  "utf8"
);

describe("parseGlossaryText against the fixture", () => {
  const glossary = parseGlossaryText(GLOSSARY_TXT);

  it("reads every level a skill's entry described, in order", () => {
    const mining = glossary.skills.MINI;
    expect(mining.map((entry) => entry.level)).toEqual([1, 2, 3, 4, 5]);
    expect(mining[0]).toMatchObject({ tag: "MINI", name: "mining", level: 1 });
    expect(mining[0].text).toContain("PRODUCE iron [IRON]");
  });

  it("keeps a level whose report is empty rather than dropping it", () => {
    const level2 = glossary.skills.MINI.find((entry) => entry.level === 2);
    expect(level2?.text).toBe("No skill report.");
  });

  it("unwraps a hard-wrapped entry into one line", () => {
    const level3 = glossary.skills.MINI.find((entry) => entry.level === 3);
    expect(level3?.text).toBe(
      "A unit with this skill may PRODUCE mithril [MITH] at a rate of 1 per man-month. A unit with this skill is able to determine if a region contains mithril. A unit with this skill may BUILD a Mine from 10 wood [WOOD] or stone [STON] or an Arcane Mine from 10 mithril [MITH]."
    );
  });

  it("reads an item's entry, weapons and men alike", () => {
    expect(glossary.items.LEAD).toMatchObject({ tag: "LEAD", name: "leader" });
    expect(glossary.items.LEAD.text).toContain("study all skills to level 5");

    expect(glossary.items.SWOR.text).toContain("slashing weapon");
    expect(glossary.items.HORS.text).toContain("This is a mount");
    expect(glossary.items.GRAI.text).toContain("30 silver towards");
  });

  it("reads an object's entry, unbracketed and untagged", () => {
    expect(glossary.objects.Fort).toMatchObject({ name: "Fort" });
    expect(glossary.objects.Fort.text).toContain("defense to the first 50 men");
    expect(glossary.objects.Tower.text).toContain("first 10 men");
  });

  it("does not mistake a section header for an entry", () => {
    expect(glossary.skills["Skill reports"]).toBeUndefined();
    expect(glossary.objects["Object reports"]).toBeUndefined();
  });
});

describe("parseGlossaryText's tolerance", () => {
  it("returns an empty glossary for text with none of the three headers", () => {
    expect(parseGlossaryText("Nothing to see here.")).toEqual(emptyGlossary());
  });

  it("copes with only one of the three sections present", () => {
    const glossary = parseGlossaryText(
      "Item reports:\n\ngrain [GRAI], weight 5. A trade resource.\n"
    );
    expect(glossary.items.GRAI).toMatchObject({ name: "grain" });
    expect(glossary.skills).toEqual({});
    expect(glossary.objects).toEqual({});
  });

  it("drops one unparseable entry without losing its neighbours", () => {
    const glossary = parseGlossaryText(
      "Skill reports:\n\n" +
        "??? this line matches nothing the parser knows.\n\n" +
        "farming [FARM] 1: PRODUCE grain at a rate of 1 per man-month.\n"
    );
    expect(Object.keys(glossary.skills)).toEqual(["FARM"]);
  });

  it("reads CRLF line endings the same as LF", () => {
    const crlf = "Item reports:\r\n\r\ngrain [GRAI], weight 5. A trade\r\n  resource.\r\n";
    const glossary = parseGlossaryText(crlf);
    expect(glossary.items.GRAI.text).toBe("weight 5. A trade resource.");
  });

  it("lets a later duplicate tag correct an earlier one rather than being dropped", () => {
    const glossary = parseGlossaryText(
      "Item reports:\n\n" +
        "grain [GRAI], weight 5. First telling.\n\n" +
        "grain [GRAI], weight 5. Corrected telling.\n"
    );
    expect(glossary.items.GRAI.text).toBe("weight 5. Corrected telling.");
  });

  it("handles a name carrying an apostrophe", () => {
    const glossary = parseGlossaryText(
      "Skill reports:\n\ngate lore [GATE] 1: Detects nearby Gates.\n"
    );
    expect(glossary.skills.GATE[0].name).toBe("gate lore");
  });
});

function glossaryWith(mining: Array<{ level: number; text: string }>): Glossary {
  const glossary = emptyGlossary();
  glossary.skills.MINI = mining.map((entry) => ({
    tag: "MINI",
    name: "mining",
    level: entry.level,
    text: entry.text
  }));
  return glossary;
}

describe("highestSkillLevel", () => {
  it("is the last level the text described", () => {
    const glossary = glossaryWith([
      { level: 1, text: "a" },
      { level: 3, text: "b" }
    ]);
    expect(highestSkillLevel(glossary, "MINI")).toBe(3);
  });

  it("is null for a tag this glossary never saw", () => {
    expect(highestSkillLevel(emptyGlossary(), "MINI")).toBeNull();
  });
});

describe("skillAt", () => {
  const glossary = glossaryWith([
    { level: 1, text: "level one text" },
    { level: 2, text: "No skill report." },
    { level: 3, text: "level three text" }
  ]);

  it("returns the exact level when the text described it", () => {
    expect(skillAt(glossary, "MINI", 1)?.text).toBe("level one text");
    expect(skillAt(glossary, "MINI", 3)?.text).toBe("level three text");
  });

  it("falls back to the nearest level at or below the one asked for", () => {
    // A unit at level 4 has grown past what this text described for level 3 onward - level 3
    // is still the newest thing said about the skill, so that is what is shown.
    expect(skillAt(glossary, "MINI", 4)?.text).toBe("level three text");
  });

  it("returns the lowest level known when asked for something below all of them", () => {
    expect(skillAt(glossary, "MINI", 0)?.text).toBe("level one text");
  });

  it("returns null for a tag the glossary never saw", () => {
    expect(skillAt(glossary, "GHOST", 1)).toBeNull();
  });
});

describe("skillUpTo", () => {
  const glossary = glossaryWith([
    { level: 1, text: "level one text" },
    { level: 2, text: "No skill report." },
    { level: 3, text: "level three text" }
  ]);

  it("returns every level at or below the one asked for, in order", () => {
    expect(skillUpTo(glossary, "MINI", 3).map((entry) => entry.level)).toEqual([1, 2, 3]);
  });

  it("excludes a level above the one asked for", () => {
    expect(skillUpTo(glossary, "MINI", 1).map((entry) => entry.level)).toEqual([1]);
  });

  it('includes an empty-text level rather than silently dropping it - the caller decides what to do with "No skill report."', () => {
    const upToTwo = skillUpTo(glossary, "MINI", 2);
    expect(upToTwo).toHaveLength(2);
    expect(upToTwo[1].text).toBe("No skill report.");
  });

  it("is empty for a tag the glossary never saw", () => {
    expect(skillUpTo(glossary, "GHOST", 5)).toEqual([]);
  });
});

describe("skillPrerequisites against the fixture", () => {
  const glossary = parseGlossaryText(GLOSSARY_TXT);

  it("is empty for a Foundation skill, which the text never says a prerequisite for", () => {
    expect(skillPrerequisites(glossary, "SPIR")).toEqual([]);
  });

  it("reads a two-skill prerequisite off gate lore's own text", () => {
    expect(skillPrerequisites(glossary, "GATE")).toEqual([
      { tag: "PATT", level: 1 },
      { tag: "SPIR", level: 1 }
    ]);
  });

  it("is empty for a tag the glossary never saw", () => {
    expect(skillPrerequisites(glossary, "GHOST")).toEqual([]);
  });
});

describe("skillPrerequisites", () => {
  it("reads a single prerequisite", () => {
    const glossary: Glossary = {
      ...emptyGlossary(),
      skills: {
        SUSK: [
          {
            tag: "SUSK",
            name: "summon skeletons",
            level: 1,
            text: "This skill requires necromancy [NECR] 1 to begin to study."
          }
        ]
      }
    };
    expect(skillPrerequisites(glossary, "SUSK")).toEqual([{ tag: "NECR", level: 1 }]);
  });

  it("reads three prerequisites joined by \"and\"", () => {
    const glossary: Glossary = {
      ...emptyGlossary(),
      skills: {
        TEST: [
          {
            tag: "TEST",
            name: "test",
            level: 1,
            text:
              "This skill requires force [FORC] 1, pattern [PATT] 1 and spirit [SPIR] 1 " +
              "to begin to study."
          }
        ]
      }
    };
    expect(skillPrerequisites(glossary, "TEST")).toEqual([
      { tag: "FORC", level: 1 },
      { tag: "PATT", level: 1 },
      { tag: "SPIR", level: 1 }
    ]);
  });

  it("reads a prerequisite level above 1", () => {
    const glossary: Glossary = {
      ...emptyGlossary(),
      skills: {
        RAIS: [
          {
            tag: "RAIS",
            name: "raise undead",
            level: 1,
            text: "This skill requires summon skeletons [SUSK] 3 to begin to study."
          }
        ]
      }
    };
    expect(skillPrerequisites(glossary, "RAIS")).toEqual([{ tag: "SUSK", level: 3 }]);
  });

  it("does not mistake an unrelated sentence containing \"requires\" for a prerequisite clause", () => {
    const glossary: Glossary = {
      ...emptyGlossary(),
      skills: {
        COMB: [
          {
            tag: "COMB",
            name: "combat",
            level: 1,
            text: "This spell require any order to use; it is used automatically."
          }
        ]
      }
    };
    expect(skillPrerequisites(glossary, "COMB")).toEqual([]);
  });

  it("checks every level for the clause rather than assuming it sits on level 1", () => {
    const glossary: Glossary = {
      ...emptyGlossary(),
      skills: {
        ODD: [
          { tag: "ODD", name: "odd", level: 1, text: "No skill report." },
          {
            tag: "ODD",
            name: "odd",
            level: 2,
            text: "This skill requires force [FORC] 2 to begin to study."
          }
        ]
      }
    };
    expect(skillPrerequisites(glossary, "ODD")).toEqual([{ tag: "FORC", level: 2 }]);
  });
});
