import { describe, expect, it } from "vitest";
import { readReport } from "@atlantis/fixtures";
import { MOVEMENT_ORDER_COMMANDS } from "@atlantis/core-client";
import {
  commandsOnly,
  commandWordOf,
  declaredAttitudesInDraft,
  findUnitBlocks,
  hasFactionHeader,
  isAutotaxingOrder,
  isLongOrderLine,
  LONG_ORDER_COMMANDS,
  longOrderOf,
  readUnitOrders,
  stripLongOrderLines,
  stripMovementOrderLines,
  stripOrderCommandLines,
  stripUnitComments,
  withoutTrailingBlankLines,
  withUnitComments,
  writeDeclaredAttitude,
  writeUnitOrders
} from "./ordersDocument";

/** Shaped exactly like the template a real report carries. */
const DOCUMENT = [
  '#atlantis 95 "secret"',
  "",
  ";*** mountain (7,53) in Inhead ***",
  "",
  "unit 18642",
  ";Seven of Eight (18642), avoiding, behind, leader [LEAD].",
  "@claim 50",
  "@study obse",
  "",
  "unit 13401",
  ";Drone (13401), behind.",
  "",
  "#end"
].join("\n");

describe("finding unit blocks", () => {
  it("finds every unit in the document", () => {
    expect(findUnitBlocks(DOCUMENT).map((block) => block.unitId)).toEqual(["18642", "13401"]);
  });

  it("does not let a unit swallow the document's closing directive", () => {
    const last = findUnitBlocks(DOCUMENT)[1];
    const lines = DOCUMENT.split("\n");
    expect(lines[last.lastLine]).toBe(";Drone (13401), behind.");
  });

  it("finds a unit whatever case the line is written in - the rules' own worked example uses UNIT", () => {
    // "The parser is not case sensitive... [this] applies to the #ATLANTIS and #END lines as well
    // as to order lines" (règles.txt) - a document is under no obligation to match this app's own
    // lowercase habit, and the rules' own worked example is uppercase throughout.
    const upperCase = ['#ATLANTIS 95 "secret"', "", "UNIT 18642", "@claim 50", "", "#END"].join(
      "\n"
    );
    expect(findUnitBlocks(upperCase).map((block) => block.unitId)).toEqual(["18642"]);
  });

  it("does not let an uppercase #END get folded into the last unit's own orders", () => {
    const upperCase = ['#ATLANTIS 95 "secret"', "", "UNIT 18642", "@claim 50", "", "#END"].join(
      "\n"
    );
    expect(readUnitOrders(upperCase, "18642")).toBe("@claim 50");
  });
});

describe("hasFactionHeader", () => {
  it("finds a lowercase header, this app's own habit", () => {
    expect(hasFactionHeader('#atlantis 95 "secret"')).toBe(true);
  });

  it("finds an uppercase header just as well - the rules' own worked example uses #ATLANTIS", () => {
    expect(hasFactionHeader('#ATLANTIS 95 "secret"')).toBe(true);
  });

  it("is false for a document with no header at all", () => {
    expect(hasFactionHeader("unit 18642\n@claim 50")).toBe(false);
  });
});

describe("reading a unit's orders", () => {
  it("returns the unit's own lines, comments included", () => {
    expect(readUnitOrders(DOCUMENT, "18642")).toBe(
      [";Seven of Eight (18642), avoiding, behind, leader [LEAD].", "@claim 50", "@study obse"].join(
        "\n"
      )
    );
  });

  it("returns nothing for a unit the document does not list", () => {
    expect(readUnitOrders(DOCUMENT, "99999")).toBeNull();
  });

  it("distinguishes a unit with no orders from one that is absent", () => {
    const empty = ["#atlantis 95 \"secret\"", "unit 100", "", "#end"].join("\n");
    expect(readUnitOrders(empty, "100")).toBe("");
    expect(readUnitOrders(empty, "200")).toBeNull();
  });
});

describe("writing a unit's orders", () => {
  it("leaves every other byte of the document untouched", () => {
    const updated = writeUnitOrders(DOCUMENT, "18642", "@work");

    expect(updated).toContain('#atlantis 95 "secret"');
    expect(updated).toContain(";*** mountain (7,53) in Inhead ***");
    expect(updated).toContain("unit 13401");
    expect(updated).toContain(";Drone (13401), behind.");
    expect(updated.trimEnd().endsWith("#end")).toBe(true);
  });

  it("replaces only the edited unit's lines", () => {
    const updated = writeUnitOrders(DOCUMENT, "18642", "@work");

    expect(readUnitOrders(updated, "18642")).toBe("@work");
    expect(readUnitOrders(updated, "13401")).toBe(";Drone (13401), behind.");
  });

  it("round trips a document when nothing is changed", () => {
    const unchanged = writeUnitOrders(DOCUMENT, "18642", readUnitOrders(DOCUMENT, "18642") ?? "");
    expect(unchanged).toBe(DOCUMENT);
  });

  it("preserves the faction header, which carries the password", () => {
    const updated = writeUnitOrders(DOCUMENT, "13401", "@work");
    expect(hasFactionHeader(updated)).toBe(true);
    expect(updated.split("\n")[0]).toBe('#atlantis 95 "secret"');
  });

  it("clears a unit's orders without collapsing the document", () => {
    const updated = writeUnitOrders(DOCUMENT, "18642", "");

    expect(readUnitOrders(updated, "18642")).toBe("");
    expect(updated).toContain("unit 13401");
    expect(hasFactionHeader(updated)).toBe(true);
  });

  it("refuses to invent a block for a unit the server never listed", () => {
    // Such an orders file would be rejected, so leaving the document alone is the honest outcome.
    expect(writeUnitOrders(DOCUMENT, "99999", "@work")).toBe(DOCUMENT);
  });
});

/**
 * Two regions, as every real report has.
 *
 * The banner announcing the second region sits after the first region's last unit and before the
 * second region's first one - which is to say, in the middle, where a naive reading of "everything
 * until the next unit line" hands it to the unit above.
 */
const TWO_REGIONS = [
  '#atlantis 95 "secret"',
  "",
  ";*** mountain (7,53) in Inhead, contains Inholm [city] ***",
  "",
  "unit 18642",
  ";Seven of Eight (18642), avoiding, behind, leader [LEAD].",
  "@claim 50",
  "@study obse",
  "",
  ";*** desert (15,63) in Feltiuckfex, contains Trasicy [city] ***",
  "",
  "unit 1688",
  ";Drone (1688), avoiding, behind.",
  "@work",
  "",
  "#end"
].join("\n");

describe("a region banner belongs to the document, not to the unit above it", () => {
  it("stops a unit's block at the banner announcing the next region", () => {
    expect(readUnitOrders(TWO_REGIONS, "18642")).toBe(
      [";Seven of Eight (18642), avoiding, behind, leader [LEAD].", "@claim 50", "@study obse"].join(
        "\n"
      )
    );
  });

  it("ends the block on the unit's own last line", () => {
    const block = findUnitBlocks(TWO_REGIONS)[0];
    expect(TWO_REGIONS.split("\n")[block.lastLine]).toBe("@study obse");
  });

  it("leaves the banner standing when that unit's orders are rewritten", () => {
    const updated = writeUnitOrders(TWO_REGIONS, "18642", "@work");

    expect(updated).toContain(";*** desert (15,63) in Feltiuckfex, contains Trasicy [city] ***");
    expect(readUnitOrders(updated, "18642")).toBe("@work");
    expect(readUnitOrders(updated, "1688")).toBe([";Drone (1688), avoiding, behind.", "@work"].join("\n"));
  });

  it("keeps both banners out of the editor once the descriptions are dropped", () => {
    const stripped = stripUnitComments(TWO_REGIONS);

    expect(readUnitOrders(stripped, "18642")).toBe(["@claim 50", "@study obse"].join("\n"));
    expect(readUnitOrders(stripped, "1688")).toBe("@work");
    expect(stripped).toContain(";*** mountain (7,53) in Inhead, contains Inholm [city] ***");
    expect(stripped).toContain(";*** desert (15,63) in Feltiuckfex, contains Trasicy [city] ***");
  });
});

/** A unit's description as the server really sends it: wrapped, every line marked. */
const WRAPPED = [
  '#atlantis 73 "secret"',
  "",
  ";*** mountain (13,63) in Liou'ecpu, contains Rihead [town] ***",
  "",
  "unit 793",
  ";Three of Five (793), behind, revealing faction, leader [LEAD]. Weight:",
  ";  10. Capacity: 0/0/15/0. Skills: observation [OBSE] 1 (35), force",
  ";  [FORC] 1 (35), pattern [PATT] 1 (30), spirit [SPIR] 1 (30).",
  "@study obse",
  "",
  "unit 1382",
  ";Unit (1382), behind, revealing faction, leader [LEAD]. Weight: 10.",
  ";  Capacity: 0/0/15/0. Skills: force [FORC] 1 (60).",
  "",
  "#end"
].join("\n");

describe("dropping the server's unit descriptions", () => {
  it("removes a description however many lines it wraps to", () => {
    const stripped = stripUnitComments(WRAPPED);

    expect(stripped).not.toContain("Three of Five");
    expect(stripped).not.toContain("Capacity");
    expect(stripped).not.toContain("[FORC]");
  });

  it("leaves the orders the player has already written", () => {
    expect(readUnitOrders(stripUnitComments(WRAPPED), "793")).toBe("@study obse");
  });

  it("keeps the region banners, which belong to the document and not to any unit", () => {
    expect(stripUnitComments(WRAPPED)).toContain(
      ";*** mountain (13,63) in Liou'ecpu, contains Rihead [town] ***"
    );
  });

  it("keeps the faction header, which carries the password, and the closing directive", () => {
    const stripped = stripUnitComments(WRAPPED);

    expect(hasFactionHeader(stripped)).toBe(true);
    expect(stripped.split("\n")[0]).toBe('#atlantis 73 "secret"');
    expect(stripped.trimEnd().endsWith("#end")).toBe(true);
  });

  it("leaves a unit whose block was nothing but description ready to be ordered", () => {
    // Empty, not absent: an empty block still accepts orders, where a missing one is refused.
    expect(readUnitOrders(stripUnitComments(WRAPPED), "1382")).toBe("");
    expect(readUnitOrders(stripUnitComments(WRAPPED), "9999")).toBeNull();
  });

  it("keeps every unit's block, so no unit becomes unorderable", () => {
    expect(findUnitBlocks(stripUnitComments(WRAPPED)).map((block) => block.unitId)).toEqual([
      "793",
      "1382"
    ]);
  });

  it("leaves a repeating comment alone, which is an order rather than a description", () => {
    // `@;` repeats a comment into next turn's template. The server does not write them; a player
    // might, and dropping one would delete something they typed.
    const withRepeat = ["unit 793", "@;remember to tax here", "@study obse"].join("\n");
    expect(stripUnitComments(withRepeat)).toBe(withRepeat);
  });

  it("goes by the first non-blank character, so indentation hides nothing and spares nothing", () => {
    const indented = ["unit 793", "  ;an indented description", "  @;keep me", "@study obse"].join(
      "\n"
    );

    expect(stripUnitComments(indented)).toBe(
      ["unit 793", "  @;keep me", "@study obse"].join("\n")
    );
  });

  it("leaves a document that carries no descriptions exactly as it was", () => {
    const plain = ["#atlantis 73 \"secret\"", "unit 793", "@study obse", "#end"].join("\n");
    expect(stripUnitComments(plain)).toBe(plain);
  });
});

/** The real report the export test pins against, and the long-format template it carries. */
const TURN_71_REPORT = readReport("g7f95t71");
const TEMPLATE_MARKER = "Orders Template (Long Format):\n\n";
const TEMPLATE_START = TURN_71_REPORT.indexOf(TEMPLATE_MARKER);
// Fail loudly rather than slicing from a bogus offset if the fixture ever loses the marker.
if (TEMPLATE_START === -1) {
  throw new Error(`fixture is missing "${TEMPLATE_MARKER.trim()}"`);
}
const TURN_71_TEMPLATE = TURN_71_REPORT.slice(TEMPLATE_START + TEMPLATE_MARKER.length).trimEnd();

describe("restoring the server's unit descriptions", () => {
  it("puts the server's description back under the unit line", () => {
    const stripped = stripUnitComments(WRAPPED);

    expect(withUnitComments(stripped, WRAPPED)).toBe(WRAPPED);
  });

  it("leaves a unit the template does not know", () => {
    const document = ["unit 793", "@study obse", "", "unit 9999", "@work", "", "#end"].join("\n");

    const restored = withUnitComments(document, WRAPPED);

    expect(readUnitOrders(restored, "9999")).toBe("@work");
  });

  it("keeps the player's own note, once, below the restored description", () => {
    const document = ["unit 793", ";remember to check this", "@study obse"].join("\n");

    const restored = withUnitComments(document, WRAPPED);

    expect(restored).toBe(
      [
        "unit 793",
        ";Three of Five (793), behind, revealing faction, leader [LEAD]. Weight:",
        ";  10. Capacity: 0/0/15/0. Skills: observation [OBSE] 1 (35), force",
        ";  [FORC] 1 (35), pattern [PATT] 1 (30), spirit [SPIR] 1 (30).",
        ";remember to check this",
        "@study obse"
      ].join("\n")
    );
  });

  it("does not touch an @; repeating comment", () => {
    const document = ["unit 793", "@;remember to tax here", "@study obse"].join("\n");

    const restored = withUnitComments(document, WRAPPED);

    expect(restored).toBe(
      [
        "unit 793",
        ";Three of Five (793), behind, revealing faction, leader [LEAD]. Weight:",
        ";  10. Capacity: 0/0/15/0. Skills: observation [OBSE] 1 (35), force",
        ";  [FORC] 1 (35), pattern [PATT] 1 (30), spirit [SPIR] 1 (30).",
        "@;remember to tax here",
        "@study obse"
      ].join("\n")
    );
  });

  it("returns the document unchanged when the template is empty", () => {
    const document = ["unit 793", "@study obse"].join("\n");

    expect(withUnitComments(document, "")).toBe(document);
  });

  it("is the exact inverse of stripUnitComments, over a real report's template", () => {
    const stripped = stripUnitComments(TURN_71_TEMPLATE);

    expect(stripUnitComments(withUnitComments(stripped, TURN_71_TEMPLATE))).toBe(stripped);
  });

  it("gives every unit with a description in the template exactly those lines", () => {
    const stripped = stripUnitComments(TURN_71_TEMPLATE);
    const restored = withUnitComments(stripped, TURN_71_TEMPLATE);
    const restoredLines = restored.split("\n");
    const restoredBlocks = findUnitBlocks(restored);
    const templateLines = TURN_71_TEMPLATE.split("\n");

    let checked = 0;
    for (const templateBlock of findUnitBlocks(TURN_71_TEMPLATE)) {
      const description = templateLines
        .slice(templateBlock.firstLine, templateBlock.lastLine + 1)
        .filter((line) => line.trim().startsWith(";"));
      if (description.length === 0) {
        continue;
      }

      const restoredBlock = restoredBlocks.find((block) => block.unitId === templateBlock.unitId);
      expect(restoredBlock).toBeDefined();
      const restoredDescription = restoredLines.slice(
        (restoredBlock?.headerLine ?? 0) + 1,
        (restoredBlock?.headerLine ?? 0) + 1 + description.length
      );
      expect(restoredDescription).toEqual(description);
      checked += 1;
    }

    // A fixture that discriminated nothing would let every assertion above pass vacuously.
    expect(checked).toBeGreaterThan(0);
  });
});

describe("trailing blank lines", () => {
  it("cannot survive the round trip, which is why the editor keeps its own draft", () => {
    // A blank line at the end of a block is indistinguishable from the separator before the next
    // unit, so the document cannot hold one. The panel guards against this rather than fighting it.
    const updated = writeUnitOrders(DOCUMENT, "18642", "@work\n");
    expect(readUnitOrders(updated, "18642")).toBe("@work");
  });

  it("are dropped from the end and nowhere else", () => {
    expect(withoutTrailingBlankLines("@work\n")).toBe("@work");
    expect(withoutTrailingBlankLines("@work\n\n\n")).toBe("@work");
    expect(withoutTrailingBlankLines("@work\n\n@study obse")).toBe("@work\n\n@study obse");
    expect(withoutTrailingBlankLines("@work")).toBe("@work");
    expect(withoutTrailingBlankLines("")).toBe("");
    expect(withoutTrailingBlankLines("\n\n")).toBe("");
  });

  it("counts a line of nothing but spaces as blank, since the server reads it as one", () => {
    expect(withoutTrailingBlankLines("@work\n   \n")).toBe("@work");
  });

  it("changes nothing in the document when the draft merely ends in one", () => {
    expect(writeUnitOrders(DOCUMENT, "18642", "@work\n")).toBe(
      writeUnitOrders(DOCUMENT, "18642", "@work")
    );
  });

  /**
   * The editor keeps a trailing blank line the document cannot, which is what makes Enter work. If
   * the document took a copy of it anyway it would keep it forever: the read back excludes it, so
   * the next write lands above it and leaves it there. Every line opened would leave one behind.
   */
  it("does not pile up as line after line is opened and filled", () => {
    let document = DOCUMENT;
    for (let cycle = 1; cycle <= 4; cycle += 1) {
      const opened = `${readUnitOrders(document, "18642")}\n`;
      document = writeUnitOrders(document, "18642", opened);
      document = writeUnitOrders(document, "18642", `${opened}@order${cycle}`);
    }

    expect(document).toBe(
      writeUnitOrders(
        DOCUMENT,
        "18642",
        [
          ";Seven of Eight (18642), avoiding, behind, leader [LEAD].",
          "@claim 50",
          "@study obse",
          "@order1",
          "@order2",
          "@order3",
          "@order4"
        ].join("\n")
      )
    );
  });
});

describe("reading orders without the commentary", () => {
  it("drops the game's descriptive comments", () => {
    expect(commandsOnly(readUnitOrders(DOCUMENT, "18642") ?? "")).toEqual([
      "@claim 50",
      "@study obse"
    ]);
  });

  it("reports no commands for a unit that only carries a comment", () => {
    expect(commandsOnly(readUnitOrders(DOCUMENT, "13401") ?? "")).toEqual([]);
  });
});

describe("stripping a unit's existing movement order", () => {
  it("drops a MOVE line so a newly planned route replaces it", () => {
    expect(stripMovementOrderLines("@claim 50\nMOVE SE SE\n@study obse")).toBe(
      "@claim 50\n@study obse"
    );
  });

  it("drops an ADVANCE line the same way", () => {
    expect(stripMovementOrderLines("ADVANCE N\n@study obse")).toBe("@study obse");
  });

  /** A planned sea route replaces an existing SAIL just as a land route replaces a MOVE. */
  it("drops a SAIL line so a newly planned sea route replaces it", () => {
    expect(stripMovementOrderLines("@claim 50\nSAIL N NE\n@study obse")).toBe(
      "@claim 50\n@study obse"
    );
  });

  it("drops a repeating @MOVE line too", () => {
    expect(stripMovementOrderLines("@MOVE SE\n@study obse")).toBe("@study obse");
  });

  it("leaves orders with no movement line untouched", () => {
    expect(stripMovementOrderLines("@claim 50\n@study obse")).toBe("@claim 50\n@study obse");
  });

  it("drops every movement order the core knows", () => {
    for (const command of MOVEMENT_ORDER_COMMANDS) {
      expect(stripMovementOrderLines(`${command} N\n@study obse`)).toBe("@study obse");
    }
  });
});

/**
 * The month-long commands are the ruleset's own list, not derived from anything the core exports:
 * "A unit can also do exactly one action that takes up the entire month, such as harvesting
 * resources or moving from one region to another. The orders which take an entire month are
 * ADVANCE, BUILD, ENTERTAIN, MOVE, PILLAGE, PRODUCE, SAIL, STUDY, TAX, TEACH and WORK."
 */
describe("isLongOrderLine", () => {
  it("recognises every one of the eleven month-long commands", () => {
    for (const command of LONG_ORDER_COMMANDS) {
      expect(isLongOrderLine(`${command} some argument`)).toBe(true);
    }
  });

  it("recognises a repeated one too", () => {
    expect(isLongOrderLine("@produce iron")).toBe(true);
  });

  it("is case-insensitive, the way orders themselves are", () => {
    expect(isLongOrderLine("work")).toBe(true);
    expect(isLongOrderLine("Work")).toBe(true);
  });

  it("does not mistake an ordinary flag order for a month-long one", () => {
    expect(isLongOrderLine("guard 1")).toBe(false);
    expect(isLongOrderLine("autotax 1")).toBe(false);
    expect(isLongOrderLine("@claim 50")).toBe(false);
  });

  it("does not match a command that merely starts with the same letters", () => {
    // "taxation" is not "tax" - the same \b boundary MOVEMENT_ORDER_LINE already relies on.
    expect(isLongOrderLine("taxation 1")).toBe(false);
  });
});

describe("stripLongOrderLines", () => {
  it("drops an existing PRODUCE line so a newly chosen order replaces it", () => {
    // "@claim 50" is not itself a month-long order, so it is the marker that should survive here -
    // "study" is one of the eleven this function strips, so it would be the wrong thing to check
    // for untouched in this describe block.
    expect(stripLongOrderLines('@claim 50\nproduce "iron"\n@claim 60')).toBe(
      "@claim 50\n@claim 60"
    );
  });

  it("drops whichever of the eleven commands is present, one at a time", () => {
    for (const command of LONG_ORDER_COMMANDS) {
      expect(stripLongOrderLines(`@claim 50\n${command} thing\n@claim 60`)).toBe(
        "@claim 50\n@claim 60"
      );
    }
  });

  it("leaves an ordinary flag order untouched", () => {
    expect(stripLongOrderLines("guard 1\nautotax 1")).toBe("guard 1\nautotax 1");
  });

  it("drops two month-long lines at once, if a document somehow holds both", () => {
    expect(stripLongOrderLines("work\n@claim 50\nproduce iron")).toBe("@claim 50");
  });
});

describe("longOrderOf", () => {
  it("finds the month-long line among a unit's other orders", () => {
    expect(longOrderOf('@claim 50\nproduce "iron"\n@study obse')).toBe('produce "iron"');
  });

  it("is null when the unit has no month-long order at all", () => {
    expect(longOrderOf("@claim 50\nguard 1")).toBeNull();
  });

  it("ignores the game's own descriptive comments", () => {
    expect(longOrderOf("; Scout (1392), avoiding\nwork")).toBe("work");
  });

  it("returns the first one when a document somehow holds two", () => {
    expect(longOrderOf("work\nproduce iron")).toBe("work");
  });
});

describe("isAutotaxingOrder", () => {
  it("is true for a plain AUTOTAX 1 line", () => {
    expect(isAutotaxingOrder("work\nautotax 1")).toBe(true);
  });

  it("is true for a repeated @AUTOTAX 1", () => {
    expect(isAutotaxingOrder("@autotax 1")).toBe(true);
  });

  it("is case-insensitive", () => {
    expect(isAutotaxingOrder("AUTOTAX 1")).toBe(true);
  });

  it("is false for AUTOTAX 0", () => {
    expect(isAutotaxingOrder("autotax 0")).toBe(false);
  });

  it("is false when there is no autotax line at all", () => {
    expect(isAutotaxingOrder("work\nguard 1")).toBe(false);
  });

  it("is false for an empty document", () => {
    expect(isAutotaxingOrder("")).toBe(false);
  });

  it("ignores the game's own descriptive comments", () => {
    expect(isAutotaxingOrder("; a comment mentioning autotax 1\nwork")).toBe(false);
  });
});

describe("commandWordOf", () => {
  it("reads the order word off a plain line", () => {
    expect(commandWordOf("guard 1")).toBe("guard");
  });

  it("reads it off a repeated line too", () => {
    expect(commandWordOf("@autotax 0")).toBe("autotax");
  });

  it("lower-cases it, the way order matching is case-insensitive throughout", () => {
    expect(commandWordOf("GUARD 1")).toBe("guard");
  });

  it("is empty for a blank line", () => {
    expect(commandWordOf("")).toBe("");
  });
});

describe("stripOrderCommandLines", () => {
  it("drops every existing line for the given command", () => {
    expect(stripOrderCommandLines("guard 1\n@claim 50", "guard")).toBe("@claim 50");
  });

  it("drops a repeated line for the command too", () => {
    expect(stripOrderCommandLines("@guard 1\n@claim 50", "guard")).toBe("@claim 50");
  });

  it("drops two lines for the same command, not just the first", () => {
    expect(stripOrderCommandLines("guard 1\n@claim 50\nguard 0", "guard")).toBe("@claim 50");
  });

  it("leaves a different command's line untouched", () => {
    expect(stripOrderCommandLines("autotax 1\n@claim 50", "guard")).toBe("autotax 1\n@claim 50");
  });

  it("does not match a command that merely starts with the same letters", () => {
    expect(stripOrderCommandLines("guardian 1", "guard")).toBe("guardian 1");
  });

  it("is case-insensitive", () => {
    expect(stripOrderCommandLines("GUARD 1\n@claim 50", "guard")).toBe("@claim 50");
  });
});

describe("declaredAttitudesInDraft", () => {
  it("is empty for a document with no DECLARE line at all", () => {
    expect(declaredAttitudesInDraft(DOCUMENT)).toEqual(new Map());
  });

  it("reads a per-faction DECLARE wherever in the document it sits", () => {
    const withDeclare = DOCUMENT.replace("@claim 50", "@claim 50\ndeclare 23 Friendly");
    expect(declaredAttitudesInDraft(withDeclare)).toEqual(new Map([["23", "Friendly"]]));
  });

  it("reads DECLARE DEFAULT under the literal key \"default\"", () => {
    const withDefault = DOCUMENT.replace("@claim 50", "@claim 50\ndeclare default Unfriendly");
    expect(declaredAttitudesInDraft(withDefault)).toEqual(new Map([["default", "Unfriendly"]]));
  });

  it("reads a repeated @DECLARE too", () => {
    const withDeclare = DOCUMENT.replace("@claim 50", "@claim 50\n@declare 23 Ally");
    expect(declaredAttitudesInDraft(withDeclare)).toEqual(new Map([["23", "Ally"]]));
  });

  it("collects DECLARE lines from more than one unit's block", () => {
    const withBoth = DOCUMENT.replace("@claim 50", "@claim 50\ndeclare 23 Friendly").replace(
      ";Drone (13401), behind.",
      ";Drone (13401), behind.\ndeclare 2 Hostile"
    );
    expect(declaredAttitudesInDraft(withBoth)).toEqual(
      new Map([
        ["23", "Friendly"],
        ["2", "Hostile"]
      ])
    );
  });

  it("ignores the game's own descriptive comments even if they mention declare", () => {
    const withComment = DOCUMENT.replace(
      ";Seven of Eight (18642), avoiding, behind, leader [LEAD].",
      ";Seven of Eight (18642), avoiding, behind, leader [LEAD]. declare 23 Friendly"
    );
    expect(declaredAttitudesInDraft(withComment)).toEqual(new Map());
  });
});

describe("writeDeclaredAttitude", () => {
  it("adds a new DECLARE line to the first unit's own block", () => {
    const written = writeDeclaredAttitude(DOCUMENT, "23", "Friendly");
    expect(readUnitOrders(written, "18642")).toContain("declare 23 Friendly");
  });

  it("leaves the document unchanged in every other respect", () => {
    const written = writeDeclaredAttitude(DOCUMENT, "23", "Friendly");
    expect(readUnitOrders(written, "13401")).toBe(readUnitOrders(DOCUMENT, "13401"));
    expect(hasFactionHeader(written)).toBe(true);
  });

  it("replaces rather than accumulates a second DECLARE for the same faction", () => {
    const once = writeDeclaredAttitude(DOCUMENT, "23", "Friendly");
    const twice = writeDeclaredAttitude(once, "23", "Hostile");
    const commands = commandsOnly(readUnitOrders(twice, "18642") ?? "");
    expect(commands.filter((line) => line.toLowerCase().startsWith("declare 23"))).toEqual([
      "declare 23 Hostile"
    ]);
  });

  it("does not touch a different faction's own DECLARE", () => {
    const withTwo = writeDeclaredAttitude(
      writeDeclaredAttitude(DOCUMENT, "23", "Friendly"),
      "2",
      "Hostile"
    );
    const commands = commandsOnly(readUnitOrders(withTwo, "18642") ?? "");
    expect(commands).toContain("declare 23 Friendly");
    expect(commands).toContain("declare 2 Hostile");
  });

  it("replaces a DECLARE even when it was previously written to a different unit", () => {
    const misplaced = DOCUMENT.replace(
      ";Drone (13401), behind.",
      ";Drone (13401), behind.\ndeclare 23 Friendly"
    );
    const corrected = writeDeclaredAttitude(misplaced, "23", "Hostile");
    expect(readUnitOrders(corrected, "13401")).not.toContain("declare 23");
    expect(readUnitOrders(corrected, "18642")).toContain("declare 23 Hostile");
  });

  it("writes DECLARE DEFAULT under its own key, separate from any per-faction one", () => {
    const written = writeDeclaredAttitude(DOCUMENT, "default", "Unfriendly");
    expect(readUnitOrders(written, "18642")).toContain("declare default Unfriendly");
  });

  it("returns the document unchanged when there is no unit to attach the line to", () => {
    const empty = '#atlantis 95 "secret"\n\n#end';
    expect(writeDeclaredAttitude(empty, "23", "Friendly")).toBe(empty);
  });
});
