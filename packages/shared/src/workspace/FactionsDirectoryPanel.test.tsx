import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { FactionDirectoryEntry } from "../factionDirectory";
import { FactionsDirectoryPanel } from "./FactionsDirectoryPanel";

const entries: FactionDirectoryEntry[] = [
  { id: "23", name: "The Elf", attitude: "Friendly" },
  { id: "2", name: "Creatures", attitude: "Hostile" }
];

function markup(props: Partial<Parameters<typeof FactionsDirectoryPanel>[0]> = {}) {
  return renderToStaticMarkup(
    <FactionsDirectoryPanel entries={entries} onSetAttitude={() => {}} onDismiss={() => {}} {...props} />
  );
}

describe("FactionsDirectoryPanel markup", () => {
  it("shows every faction's name, id and attitude", () => {
    const html = markup();
    expect(html).toContain("The Elf");
    expect(html).toContain("Creatures");
    expect(html).toContain(">23<");
    expect(html).toContain(">2<");
  });

  it("shows the faction count in the header", () => {
    expect(markup()).toContain("(2)");
  });

  it("offers every attitude as an option on each row's select", () => {
    const html = markup();
    for (const attitude of ["Hostile", "Unfriendly", "Neutral", "Friendly", "Ally"]) {
      expect(html).toContain(`>${attitude}<`);
    }
  });

  it("says plainly when no faction has been met yet", () => {
    expect(markup({ entries: [] })).toContain("No other faction has been seen yet.");
  });

  it("does not render a table with nothing to put in it", () => {
    expect(markup({ entries: [] })).not.toContain("<table");
  });

  it("carries three sortable column headers", () => {
    const html = markup();
    expect(html).toContain(">Faction<");
    expect(html).toContain(">#<");
    expect(html).toContain(">Attitude<");
  });

  it("shows a plain dash, not a select, for a faction with no known attitude", () => {
    const withUnknown = [...entries, { id: "−", name: "Unknown (concealed)", attitude: null }];
    const html = markup({ entries: withUnknown });
    expect(html).toContain("Unknown (concealed)");
    // A dash cell has no <select> of its own - only the two identified rows' selects exist.
    expect([...html.matchAll(/<select/g)]).toHaveLength(2);
  });
});
