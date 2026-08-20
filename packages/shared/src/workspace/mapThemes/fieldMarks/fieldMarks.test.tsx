import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CONGESTED_CENTRE } from "../congestedFixture";
import {
  allBadges,
  buildHexViews,
  type FactionUnitGroup,
  type HexView,
  type HexViewOptions
} from "../hexView";
import { badgeHref } from "./badges";
import { fieldMarks } from "./index";

const ALL_ON: HexViewOptions = {
  showStaleness: true,
  showTextures: false,
  badges: allBadges(true)
};

function viewWith(changes: Partial<HexView>): HexView {
  const [base] = buildHexViews([CONGESTED_CENTRE], ALL_ON);
  return { ...base, ...changes };
}

function marks(views: HexView[]): string {
  return renderToStaticMarkup(
    <svg>
      <fieldMarks.MarkLayer views={views} />
    </svg>
  );
}

function group(overrides: Partial<FactionUnitGroup> = {}): FactionUnitGroup {
  return {
    factionId: "95",
    factionName: "Borg TNG",
    own: false,
    monster: false,
    count: 1,
    onGuard: false,
    color: "var(--color-unit-foreign)",
    ...overrides
  };
}

/** Everything absent, so a test can turn on exactly the mark it is about. */
const BARE: Partial<HexView> = {
  settlement: null,
  units: { own: 0, foreign: 0, monster: 0 },
  unitsByFaction: [],
  guard: null,
  ships: 0,
  buildings: 0,
  shafts: 0,
  lairs: 0,
  battle: false,
  gate: false
};

describe("fieldMarks identity", () => {
  it("names itself for the picker and the persisted setting", () => {
    expect(fieldMarks.id).toBe("field-marks");
    expect(fieldMarks.label).toBe("Field Marks (image icons)");
  });
});

describe("fieldMarks.MarkLayer", () => {
  it("draws nothing when a hex holds none of the marks this theme places", () => {
    const svg = marks([viewWith(BARE)]);
    expect(svg).not.toContain("<image");
    expect(svg).not.toContain("<rect");
  });

  it("draws one guard badge, tinted the guarding group's own colour", () => {
    const own = marks([
      viewWith({ ...BARE, unitsByFaction: [group({ factionId: "own", own: true, onGuard: true, color: "var(--color-attitude-self)" })] })
    ]);
    expect(own).toContain('data-badge="guard"');
    expect(own).toContain('fill="var(--color-attitude-self)"');

    const hostile = marks([
      viewWith({ ...BARE, unitsByFaction: [group({ onGuard: true, color: "var(--color-attitude-hostile)" })] })
    ]);
    expect(hostile).toContain('fill="var(--color-attitude-hostile)"');
  });

  it("draws no guard badge at all when nobody in the hex is on guard", () => {
    const svg = marks([viewWith({ ...BARE, unitsByFaction: [group({ onGuard: false })] })]);
    expect(svg).not.toContain('data-badge="guard"');
  });

  it("draws the monster badge only when a monster is actually present", () => {
    const present = marks([viewWith({ ...BARE, units: { own: 0, foreign: 3, monster: 1 } })]);
    expect(present).toContain(`href="${badgeHref("monster")}"`);

    const absent = marks([viewWith(BARE)]);
    expect(absent).not.toContain(`href="${badgeHref("monster")}"`);
  });

  it("draws the shaft and lair badges only when their counts are positive", () => {
    const withBoth = marks([viewWith({ ...BARE, shafts: 1, lairs: 2 })]);
    expect(withBoth).toContain(`href="${badgeHref("shaft")}"`);
    expect(withBoth).toContain(`href="${badgeHref("lair")}"`);

    const withNeither = marks([viewWith(BARE)]);
    expect(withNeither).not.toContain(`href="${badgeHref("shaft")}"`);
    expect(withNeither).not.toContain(`href="${badgeHref("lair")}"`);
  });

  it("draws the ship badge only when a ship is present", () => {
    expect(marks([viewWith({ ...BARE, ships: 1 })])).toContain(`href="${badgeHref("ship")}"`);
    expect(marks([viewWith(BARE)])).not.toContain(`href="${badgeHref("ship")}"`);
  });

  it("draws one settlement badge, larger for a town than a village and larger again for a city", () => {
    const village = marks([
      viewWith({ ...BARE, settlement: { name: "Cadburg", tier: "village" } })
    ]);
    const villageMatches = [...village.matchAll(/data-badge="settlement"[^>]*width="([\d.]+)"/g)];
    expect(villageMatches).toHaveLength(1);

    const town = marks([viewWith({ ...BARE, settlement: { name: "Sesale", tier: "town" } })]);
    const townMatches = [...town.matchAll(/data-badge="settlement"[^>]*width="([\d.]+)"/g)];
    expect(townMatches).toHaveLength(1);
    expect(Number(townMatches[0][1])).toBeGreaterThan(Number(villageMatches[0][1]));

    const city = marks([viewWith({ ...BARE, settlement: { name: "Lonherford", tier: "city" } })]);
    const cityMatches = [...city.matchAll(/data-badge="settlement"[^>]*width="([\d.]+)"/g)];
    expect(cityMatches).toHaveLength(1);
    expect(Number(cityMatches[0][1])).toBeGreaterThan(Number(townMatches[0][1]));
  });

  it("draws no settlement badge at all for an unnamed hex", () => {
    const svg = marks([viewWith(BARE)]);
    expect(svg).not.toContain('data-badge="settlement"');
  });

  it("gives each present faction its own tinted shield and count label", () => {
    const svg = marks([
      viewWith({
        ...BARE,
        unitsByFaction: [
          group({ factionId: "own", own: true, count: 5, color: "var(--color-attitude-self)" }),
          group({ factionId: "95", count: 2, color: "var(--color-attitude-hostile)" }),
          group({ factionId: "23", count: 1, color: "var(--color-attitude-ally)" })
        ]
      })
    ]);
    const shields = [...svg.matchAll(/data-badge="unit"/g)];
    expect(shields).toHaveLength(3);
    expect(svg).toContain('fill="var(--color-attitude-self)"');
    expect(svg).toContain('fill="var(--color-attitude-hostile)"');
    expect(svg).toContain('fill="var(--color-attitude-ally)"');
    expect(svg).toContain(">5<");
    expect(svg).toContain(">2<");
    expect(svg).toContain(">1<");
  });

  it("draws no shield at all for a faction with nothing present", () => {
    const svg = marks([viewWith({ ...BARE, unitsByFaction: [group({ count: 0 })] })]);
    expect(svg).not.toContain('data-badge="unit"');
  });

  it("bands buildings into workshop badges, their own dedicated file", () => {
    const svg = marks([viewWith({ ...BARE, buildings: 5 })]);
    expect([...svg.matchAll(/data-badge="workshop"/g)]).toHaveLength(2);
  });

  it("never draws a workshop badge as the settlement one, or the reverse", () => {
    const svg = marks([
      viewWith({ ...BARE, settlement: { name: "Cadburg", tier: "village" }, buildings: 2 })
    ]);
    expect([...svg.matchAll(/data-badge="settlement"/g)]).toHaveLength(1);
    expect([...svg.matchAll(/data-badge="workshop"/g)]).toHaveLength(1);
  });

  it("never draws the reserved gate or battle marks - this theme has no file for either", () => {
    const svg = marks([viewWith({ ...BARE, gate: true, battle: true })]);
    expect(svg).not.toContain("gate");
    expect(svg).not.toContain("battle");
  });
});
