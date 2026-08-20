import { describe, expect, it } from "vitest";
import type { FactionUnitGroup } from "../hexView";
import {
  BADGE_KEYS,
  BADGE_SPECS,
  badgeHref,
  guardingGroup,
  housePositions,
  keepOf,
  nameLift,
  shieldRow,
  workshopAnchors
} from "./badges";

describe("BADGE_SPECS", () => {
  it("has exactly one entry per declared key, no more and no fewer", () => {
    expect(Object.keys(BADGE_SPECS).sort()).toEqual([...BADGE_KEYS].sort());
  });

  it("gives every badge a distinct filename", () => {
    const files = Object.values(BADGE_SPECS).map((spec) => spec.file);
    expect(new Set(files).size).toBe(files.length);
  });

  it("gives every badge a positive size and a non-empty description", () => {
    for (const spec of Object.values(BADGE_SPECS)) {
      expect(spec.size).toBeGreaterThan(0);
      expect(spec.description.length).toBeGreaterThan(0);
    }
  });
});

describe("badgeHref", () => {
  it("points into the badges directory", () => {
    expect(badgeHref("monster")).toBe("/badges/monster.svg");
    expect(badgeHref("guard")).toBe("/badges/guard.svg");
    expect(badgeHref("unit")).toBe("/badges/unit.svg");
  });
});

describe("keepOf", () => {
  it("is the keep icon, alone, for a city", () => {
    expect(keepOf("city")).toEqual({ key: "settlement-keep", houses: 0 });
  });

  it("is the house icon twice for a town", () => {
    expect(keepOf("town")).toEqual({ key: "settlement-house", houses: 2 });
  });

  it("is the house icon once for a village or an unknown tier", () => {
    expect(keepOf("village")).toEqual({ key: "settlement-house", houses: 1 });
    expect(keepOf(null)).toEqual({ key: "settlement-house", houses: 1 });
  });
});

describe("housePositions", () => {
  it("centres a single house", () => {
    expect(housePositions(1)).toEqual([{ x: 0, y: -4 }]);
  });

  it("treats zero the same as one - keepOf never asks for zero, but nothing else picks the shape", () => {
    expect(housePositions(0)).toEqual([{ x: 0, y: -4 }]);
  });

  it("stands two houses either side of centre", () => {
    const positions = housePositions(2);
    expect(positions).toHaveLength(2);
    expect(positions[0].x).toBeLessThan(0);
    expect(positions[1].x).toBeGreaterThan(0);
  });

  it("falls back to the two-house layout above two as well - keepOf never asks for more than two, but the shape still answers something for it", () => {
    expect(housePositions(3)).toEqual(housePositions(2));
  });
});

describe("nameLift", () => {
  it("lifts a city's name further, for the taller keep drawn under it", () => {
    expect(nameLift("city")).toBe(-26);
  });

  it("lifts a village or town's name the ordinary amount", () => {
    expect(nameLift("village")).toBe(-15);
    expect(nameLift("town")).toBe(-15);
  });

  it("treats an unnamed tier the same as village or town", () => {
    expect(nameLift(null)).toBe(-15);
  });
});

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

describe("shieldRow", () => {
  it("carries only the groups actually present, centred on the anchor", () => {
    const shields = shieldRow([group({ factionId: "own", own: true, count: 3 })]);
    expect(shields).toEqual([{ key: "own", count: 3, x: 0, color: group().color }]);
  });

  it("drops a group with nothing in it rather than drawing an empty shield", () => {
    const shields = shieldRow([
      group({ factionId: "own", own: true, count: 0 }),
      group({ factionId: "95", count: 3 })
    ]);
    expect(shields).toEqual([{ key: "95", count: 3, x: 0, color: group().color }]);
  });

  it("carries each group's own colour through untouched", () => {
    const shields = shieldRow([group({ factionId: "23", color: "var(--color-attitude-hostile)" })]);
    expect(shields[0].color).toBe("var(--color-attitude-hostile)");
  });

  it("spaces every present group evenly around the centre, in the order given", () => {
    const shields = shieldRow([
      group({ factionId: "own", own: true }),
      group({ factionId: "95" }),
      group({ factionId: "23" })
    ]);
    expect(shields.map((shield) => shield.x)).toEqual([-14, 0, 14]);
    expect(shields.map((shield) => shield.key)).toEqual(["own", "95", "23"]);
  });
});

describe("guardingGroup", () => {
  it("is null when nobody in the hex is on guard", () => {
    expect(guardingGroup([group({ onGuard: false })])).toBeNull();
  });

  it("finds the guarding group among others that are not", () => {
    const guarding = group({ factionId: "95", onGuard: true });
    expect(guardingGroup([group({ factionId: "23", onGuard: false }), guarding])).toBe(guarding);
  });

  it("picks the own group first when unitsByFactionOf has already put it first", () => {
    // guardingGroup does not re-sort - it trusts the order it is given, the same order
    // unitsByFactionOf (hexView.ts) already puts own ahead of everyone else in.
    const own = group({ factionId: "own", own: true, onGuard: true });
    const foreign = group({ factionId: "95", onGuard: true });
    expect(guardingGroup([own, foreign])).toBe(own);
  });
});

describe("workshopAnchors", () => {
  it("draws no roof for no buildings", () => {
    expect(workshopAnchors(0)).toEqual([]);
  });

  it("bands the count into one, two or three roofs", () => {
    expect(workshopAnchors(1)).toHaveLength(1);
    expect(workshopAnchors(3)).toHaveLength(1);
    expect(workshopAnchors(4)).toHaveLength(2);
    expect(workshopAnchors(6)).toHaveLength(2);
    expect(workshopAnchors(7)).toHaveLength(3);
    expect(workshopAnchors(500)).toHaveLength(3);
  });

  it("cascades each roof right and down from the first", () => {
    const anchors = workshopAnchors(7);
    expect(anchors[1].x).toBeGreaterThan(anchors[0].x);
    expect(anchors[1].y).toBeGreaterThan(anchors[0].y);
  });
});
