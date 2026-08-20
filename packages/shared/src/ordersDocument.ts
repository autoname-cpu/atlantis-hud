import { MOVEMENT_ORDER_COMMANDS } from "@atlantis/core-client";

/**
 * Projects one unit's orders out of the faction's orders document, and splices edits back.
 *
 * The document is the record, not a rendering of one. It arrives from the report's orders template
 * complete with the `#atlantis` line, the region banners and the game's descriptive comments, and
 * it must go back to the server in that form. So the editor never rebuilds it: it reads out the
 * lines belonging to the selected unit and writes the edited lines back into the same place,
 * leaving every other byte untouched.
 *
 * The `#atlantis` line carries the faction password. It is never surfaced and never logged.
 */

/** Where one unit's orders sit inside the document, as line indices. */
export type UnitBlock = {
  unitId: string;
  /** Index of the `unit <id>` line itself. */
  headerLine: number;
  /** First and last line of the unit's own content, exclusive of the header. */
  firstLine: number;
  lastLine: number;
};

const UNIT_LINE = /^unit\s+(\S+)\s*$/iu;
const DOCUMENT_END_LINE = /^#end$/iu;
/** `;*** mountain (7,53) in Inhead, contains Inholm [city] ***`, one before each region's units. */
const REGION_BANNER = /^;\*\*\*/u;
const ATLANTIS_HEADER_LINE = /^#atlantis\b/iu;

/**
 * Whether a line is the document's own furniture rather than any unit's orders.
 *
 * The banner matters as much as the directives. It announces the *next* region, so it sits between
 * the last unit of one region and the first unit of the next - and a block that runs to the line
 * before the next `unit` swallows it, putting another region's heading in this unit's editor and
 * appending everything typed afterwards below it.
 *
 * Case-insensitively, for `#end` and `#atlantis` alike: "The parser is not case sensitive, so all
 * commands may be given in upper case, lower case or a mixture of the two... [this] applies] to the
 * #ATLANTIS and #END lines as well as to order lines" (règles.txt). A document this app itself
 * writes is always lowercase, which is easy to mistake for the only shape worth reading - a hand-
 * edited file, or one written by another client, is under no obligation to match it.
 */
function belongsToDocument(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed === "" ||
    DOCUMENT_END_LINE.test(trimmed) ||
    ATLANTIS_HEADER_LINE.test(trimmed) ||
    REGION_BANNER.test(trimmed)
  );
}

/** Finds every unit block in a document. */
export function findUnitBlocks(document: string): UnitBlock[] {
  const lines = document.split("\n");
  const blocks: UnitBlock[] = [];

  lines.forEach((line, index) => {
    const match = UNIT_LINE.exec(line.trim());
    if (match?.[1]) {
      blocks.push({
        unitId: match[1],
        headerLine: index,
        firstLine: index + 1,
        lastLine: index
      });
    }
  });

  blocks.forEach((block, position) => {
    const next = blocks[position + 1];
    let end = next ? next.headerLine - 1 : lines.length - 1;

    // Wind back over everything between this unit's last order and the next unit's header: the
    // separating blank lines, the closing directive, and the banner announcing the next region.
    // None of them belong to the unit above them, and they arrive in no fixed order.
    while (end >= block.firstLine && belongsToDocument(lines[end] ?? "")) {
      end -= 1;
    }

    block.lastLine = end;
  });

  return blocks;
}

/** Reads one unit's lines out of the document, or `null` when it has no block. */
export function readUnitOrders(document: string, unitId: string): string | null {
  const block = findUnitBlocks(document).find((candidate) => candidate.unitId === unitId);
  if (!block) {
    return null;
  }

  const lines = document.split("\n");
  if (block.lastLine < block.firstLine) {
    return "";
  }
  return lines.slice(block.firstLine, block.lastLine + 1).join("\n");
}

/**
 * Writes one unit's lines back, leaving the rest of the document byte for byte as it was.
 *
 * A unit with no block yet is left alone rather than invented: a unit the server did not list is
 * not one the player can order, and silently adding a block would produce an orders file the server
 * would reject.
 */
export function writeUnitOrders(document: string, unitId: string, orders: string): string {
  const block = findUnitBlocks(document).find((candidate) => candidate.unitId === unitId);
  if (!block) {
    return document;
  }

  const lines = document.split("\n");
  // Trailing blank lines are dropped rather than written. The editor keeps one while a line is
  // being opened, which is what makes Enter work, but a block read back never includes it - so a
  // blank line written here would sit above the next write instead of being replaced by it, and
  // every line the player opened would leave one behind for good.
  const kept = withoutTrailingBlankLines(orders);
  const replacement = kept === "" ? [] : kept.split("\n");
  const before = lines.slice(0, block.firstLine);
  const after = lines.slice(block.lastLine + 1);

  return [...before, ...replacement, ...after].join("\n");
}

/**
 * The document with the server's unit descriptions thrown away.
 *
 * Every `unit` block in a report's template opens with a description of that unit - name, flags,
 * weight, capacity, every skill and everything it could study - wrapped over as many `;` lines as
 * it takes, which for a leader is eight. The unit panel already says all of it, so in the editor it
 * is nothing but the thing you have to scroll past to write an order, and on a unit with no orders
 * yet it is the entire contents.
 *
 * Only inside a block, which is what spares the region banners and the `#atlantis` line. Only a
 * line whose first non-blank character is `;`, which is what spares `@;` - a repeating comment is
 * an order the server acts on rather than something it wrote. Leading blanks are ignored because
 * the server indents a description's continuation lines and a player may indent anything.
 *
 * Meant for a template as it arrives, not for a document already in play: a `;` line in a saved
 * draft was typed by the player and is theirs to keep.
 */
/**
 * Whether a line is the server's own descriptive comment rather than an order.
 *
 * First non-blank character `;`, but not `@;` - a repeating comment is an order the server acts
 * on, not something it wrote. Shared between {@link stripUnitComments} and {@link withUnitComments}
 * so the two can never disagree about what a description line looks like.
 */
function isServerCommentLine(line: string): boolean {
  return line.trim().startsWith(";");
}

export function stripUnitComments(document: string): string {
  const lines = document.split("\n");
  const descriptions = new Set<number>();

  for (const block of findUnitBlocks(document)) {
    for (let index = block.firstLine; index <= block.lastLine; index += 1) {
      if (isServerCommentLine(lines[index] ?? "")) {
        descriptions.add(index);
      }
    }
  }

  return lines.filter((_, index) => !descriptions.has(index)).join("\n");
}

/**
 * The inverse of {@link stripUnitComments}: puts the server's own description back under each
 * unit's `unit` line, exactly as the template carried it.
 *
 * `template` is the report's own long-format orders template - the same text `stripUnitComments`
 * strips from, not the document in play. `document` is matched against it by unit id, using
 * {@link findUnitBlocks} on both so the two can never disagree about where a block starts and
 * ends. A unit the template does not know (formed this turn, say) is left exactly as it was: no
 * error, no invented description.
 *
 * The player's own lines are never touched - they simply end up below the restored description,
 * in the order they were already in.
 */
export function withUnitComments(document: string, template: string): string {
  const templateLines = template.split("\n");
  const descriptionsByUnit = new Map<string, string[]>();

  for (const block of findUnitBlocks(template)) {
    const description = templateLines
      .slice(block.firstLine, block.lastLine + 1)
      .filter((line) => isServerCommentLine(line));
    if (description.length > 0) {
      descriptionsByUnit.set(block.unitId, description);
    }
  }

  if (descriptionsByUnit.size === 0) {
    return document;
  }

  const lines = document.split("\n");
  const blocks = findUnitBlocks(document);

  // Inserted from the bottom up, so an earlier insertion never shifts the header line index a
  // later one was computed against.
  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    const block = blocks[index];
    const description = descriptionsByUnit.get(block.unitId);
    if (description) {
      lines.splice(block.headerLine + 1, 0, ...description);
    }
  }

  return lines.join("\n");
}

/**
 * The text with any blank lines at the end removed.
 *
 * The one thing a block cannot hold. A blank line at the end of one is indistinguishable from the
 * blank line separating it from the next unit, so the document gives back less than it was handed -
 * which is why the editor compares what it sent this way rather than taking the answer whole.
 */
export function withoutTrailingBlankLines(text: string): string {
  const lines = text.split("\n");
  let end = lines.length;

  while (end > 0 && (lines[end - 1] ?? "").trim() === "") {
    end -= 1;
  }

  return lines.slice(0, end).join("\n");
}

/**
 * The orders a unit has, with the game's descriptive comments dropped.
 *
 * The comments stay in the document, so this is a reading aid rather than an edit.
 */
export function commandsOnly(orders: string): string[] {
  return orders
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith(";"));
}

/** Whether the document still carries the header the server requires. */
export function hasFactionHeader(document: string): boolean {
  return document.split("\n").some((line) => ATLANTIS_HEADER_LINE.test(line.trim()));
}

/** A line that is one of the core's movement orders, `@`-repeated or not. */
const MOVEMENT_ORDER_LINE = new RegExp(`^\\s*@?\\s*(${MOVEMENT_ORDER_COMMANDS.join("|")})\\b`, "iu");

/**
 * A unit's orders with any existing movement order removed, so a newly planned route replaces
 * whichever one was there before rather than sitting alongside it.
 *
 * MOVE, ADVANCE and SAIL are all movement orders in this sense: a planned land route always
 * replaces a land order, and a planned sea route always replaces a written SAIL, whichever kind was
 * there originally - the planner only ever writes the one that matches the mode it found.
 */
export function stripMovementOrderLines(orders: string): string {
  return orders
    .split("\n")
    .filter((line) => !MOVEMENT_ORDER_LINE.test(line))
    .join("\n")
    .trim();
}

/**
 * The orders that occupy a unit's whole month, exactly as the rules name them: "The orders which
 * take an entire month are ADVANCE, BUILD, ENTERTAIN, MOVE, PILLAGE, PRODUCE, SAIL, STUDY, TAX,
 * TEACH and WORK." A unit can issue as many other orders as it likes alongside these (GIVE, GUARD,
 * CLAIM, AUTOTAX...), but only one of these eleven - the game keeps whichever it is given last, so
 * a document that already carries one and gains a second is a document quietly lying about what
 * the unit will actually spend the month doing.
 *
 * Not the Rust core's `MOVEMENT_ORDER_COMMANDS`: that list exists for the planner, which only ever
 * needs to know a movement order from a non-movement one. This is the ruleset's own full list, not
 * generated from the core, because nothing there currently tracks it - see `ordersDocument.test.ts`
 * for the citation.
 */
export const LONG_ORDER_COMMANDS = [
  "ADVANCE",
  "BUILD",
  "ENTERTAIN",
  "MOVE",
  "PILLAGE",
  "PRODUCE",
  "SAIL",
  "STUDY",
  "TAX",
  "TEACH",
  "WORK"
] as const;

const LONG_ORDER_LINE = new RegExp(`^\\s*@?\\s*(${LONG_ORDER_COMMANDS.join("|")})\\b`, "iu");

/** Whether a single line (as typed, not necessarily trimmed) is one of the eleven month-long
 *  orders - `@`-repeated or not, upper or lower case, exactly as `MOVEMENT_ORDER_LINE` is read. */
export function isLongOrderLine(line: string): boolean {
  return LONG_ORDER_LINE.test(line);
}

/**
 * A unit's orders with any existing month-long order removed, so a newly chosen one replaces
 * whichever was there rather than sitting alongside it - the general form of what
 * `stripMovementOrderLines` already does for the three movement commands specifically. Kept as two
 * functions rather than one: the planner only ever means to replace a movement order with another
 * movement order, and reaching for the wider one there would let a planned route silently delete an
 * unrelated PRODUCE it was never asked to touch.
 */
export function stripLongOrderLines(orders: string): string {
  return orders
    .split("\n")
    .filter((line) => !LONG_ORDER_LINE.test(line))
    .join("\n")
    .trim();
}

/**
 * The month-long order a unit's orders currently carry, if the document has one - for a display
 * that wants to say what a unit is actually going to spend its month on, at a glance. Comments and
 * blank lines are never it; if a document somehow holds two (typed by hand), the first is what the
 * game will keep, so the first is what is shown.
 */
export function longOrderOf(orders: string): string | null {
  return commandsOnly(orders).find((line) => LONG_ORDER_LINE.test(line)) ?? null;
}

/**
 * Whether a unit's current orders turn autotax on - AUTOTAX 1, `@`-repeated or not. Nothing on a
 * `ReportUnit` says this: unlike GUARD, which the server reports back as `onGuard`, autotax is
 * never described in a unit's report line, only echoed in the orders template if it was written
 * with the repeat flag - see `unitOrderSuggestions.ts`'s own note on why this has to be read from
 * the draft rather than the report.
 */
const AUTOTAX_ON_LINE = /^\s*@?\s*autotax\s+1\b/iu;

export function isAutotaxingOrder(orders: string): boolean {
  return commandsOnly(orders).some((line) => AUTOTAX_ON_LINE.test(line));
}

/**
 * A unit's orders with every existing line for one specific command removed - GUARD and AUTOTAX's
 * own equivalent of `stripLongOrderLines`: neither is month-long, so that function does not touch
 * either, but both are still a single flag with two states, not something that accumulates. Choose
 * "Guard the hex" twice, or "Guard the hex" and then "Stop guarding", and the second choice should
 * replace the first, not sit alongside a line that already says the opposite. `command` is matched
 * case-insensitively and whether or not it carries the repeat flag, the same as every other
 * order-line pattern in this file.
 */
export function stripOrderCommandLines(orders: string, command: string): string {
  const pattern = new RegExp(`^\\s*@?\\s*${command}\\b`, "iu");
  return orders
    .split("\n")
    .filter((line) => !pattern.test(line))
    .join("\n")
    .trim();
}

/** The order word a line opens with, `@`-repeated or not - what `stripOrderCommandLines` needs to
 *  know which lines are "the same order" as the one about to be written. */
export function commandWordOf(orderLine: string): string {
  const match = /^\s*@?\s*(\w+)/u.exec(orderLine);
  return match ? match[1].toLowerCase() : "";
}

/**
 * DECLARE is a faction-level order, not a unit one - the ruleset accepts it attached to any unit's
 * block ("DECLARE 27 ALLY will declare the Ally attitude to faction 27"), so a player's own habit
 * is to drop it wherever is convenient rather than in one consistent place. Reading it back means
 * scanning the whole document rather than one unit, the same reason `longOrderOf` reads only one
 * unit's own block but this cannot.
 */
const DECLARE_LINE = /^\s*@?\s*declare\s+(\S+)\s+(\S+)/iu;

/** Every DECLARE line the document currently carries, faction id (or the literal `"default"`) to
 *  the attitude word exactly as written - `factionDirectory.ts`'s `normaliseAttitude` is what
 *  turns that into the fixed `Attitude` set; this function only reads the draft back verbatim. */
export function declaredAttitudesInDraft(document: string): Map<string, string> {
  const result = new Map<string, string>();
  for (const rawLine of document.split("\n")) {
    const line = rawLine.trim();
    if (line.startsWith(";")) {
      continue;
    }
    const match = DECLARE_LINE.exec(line);
    if (match) {
      const key = match[1].toLowerCase() === "default" ? "default" : match[1];
      result.set(key, match[2]);
    }
  }
  return result;
}

/**
 * Writes one DECLARE line - for a specific faction id, or for `"default"` - replacing whatever the
 * document already said for that exact target, wherever in the document it was said. The new line
 * always lands in the first unit's own block: DECLARE works from any unit, so this just keeps
 * every one of them in the same predictable spot rather than scattered as a player happens to add
 * them by hand. A document with no units at all has nowhere to put it and is returned unchanged.
 */
export function writeDeclaredAttitude(document: string, target: string, attitude: string): string {
  const blocks = findUnitBlocks(document);
  if (blocks.length === 0) {
    return document;
  }
  const command = target.toLowerCase() === "default" ? "declare default" : `declare ${target}`;

  let working = document;
  for (const block of blocks) {
    const existing = readUnitOrders(working, block.unitId) ?? "";
    working = writeUnitOrders(working, block.unitId, stripOrderCommandLines(existing, command));
  }

  const firstUnitId = blocks[0].unitId;
  const firstExisting = readUnitOrders(working, firstUnitId) ?? "";
  const line =
    target.toLowerCase() === "default" ? `declare default ${attitude}` : `declare ${target} ${attitude}`;
  const next = firstExisting.trim() ? `${firstExisting}\n${line}` : line;
  return writeUnitOrders(working, firstUnitId, next);
}

