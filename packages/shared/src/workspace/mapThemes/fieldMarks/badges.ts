/**
 * Where Field Marks puts things, and which external image file goes at each anchor.
 *
 * Same idea as Cartographer's Table's `paint.ts` - a fixed compass anchor per mark, in the design
 * proposal's own radius-46 coordinates - but every mark here is an external image file rather than
 * a hand-drawn path, because that is the one thing this theme exists to be: a set of icons the
 * player supplies, at a spot in the code that says exactly what file goes where.
 *
 * Nothing here imports another theme - see `mapTheme.ts` - so the anchors are this theme's own,
 * even though several are the same numbers Cartographer's Table settled on for the same bearings.
 */

import type { FactionUnitGroup, SettlementTier } from "../hexView";

export const MOCKUP_RADIUS = 46;

export const ANCHORS = {
  guard: { x: -24.84, y: -19.32 },
  monsters: { x: 27.6, y: -1 },
  shaft: { x: -15.64, y: 14.72 },
  lair: { x: 14.72, y: 13.8 },
  harbour: { x: 16.56, y: 10.12 },
  shields: { x: 0, y: 27.6 },
  workshops: { x: 23, y: -14.72 }
} as const;

const WORKSHOP_STEP = { x: 4.6, y: 6.9 };
const SHIELD_PITCH = 14;
export const SHIELD_COUNT_DROP = 12.5;

/**
 * Every image file this theme references, and nothing it does not - `badges.test.ts` checks the
 * two stay the same list. `BADGES_DIR` is where a player drops the files; nothing else in the
 * app writes there, so restoring the shipped set (once there is one) is deleting the directory.
 *
 * Sizes are the square an image is drawn into, in this file's own radius-46 coordinates - see
 * `docs/ui/field-marks-icons.md` for the full brief (exact pixel export sizes, style notes, and
 * one worked example) a player draws from. A file that has not arrived yet simply draws nothing:
 * an `<image>` with no source paints an empty square, never a broken-image glyph.
 *
 * `unit` and `guard` are single files, not one pre-coloured copy per allegiance the way an earlier
 * version of this theme drew them: both are now tinted at paint time from a `FactionUnitGroup`'s
 * own `color` (an SVG alpha mask over a coloured rect - see `ColoredBadge` in `index.tsx`), because
 * there are now more colours in play than a fixed own/foreign/monster split can name - one per
 * declared attitude, not three. A single ink shape, any colour, is all either file needs to be.
 */
export const BADGE_KEYS = [
  "settlement",
  "workshop",
  "guard",
  "monster",
  "shaft",
  "lair",
  "ship",
  "unit"
] as const;

export type BadgeKey = (typeof BADGE_KEYS)[number];

export const BADGES_DIR = "/badges";

export type BadgeSpec = {
  key: BadgeKey;
  file: string;
  /** The square this image is drawn into, in radius-46 units - see the anchor it is drawn at.
   *  For `settlement` specifically, this is the *village* size - town and city draw the same
   *  file larger, via `settlementGlyph`'s own `scale`, rather than a different file each. */
  size: number;
  description: string;
};

export const BADGE_SPECS: Record<BadgeKey, BadgeSpec> = {
  settlement: {
    key: "settlement",
    file: "settlement.svg",
    size: 16,
    description:
      "A hex's settlement, whatever its tier - one file, drawn larger for a town and larger " +
      "again for a city (see settlementGlyph) rather than a different shape for each. Not the " +
      "same file a workshop draws (see the `workshop` entry below): a settlement is who lives " +
      "here, a workshop is what gets built there, and the two can both be true of the same hex."
  },
  workshop: {
    key: "workshop",
    file: "workshop.svg",
    size: 12,
    description:
      "A production building - a mine, a sawmill, anything the report counts under \"buildings\" " +
      "- drawn once per few buildings in a cascading band (see workshopAnchors). Deliberately its " +
      "own file rather than a shrunk settlement icon: a mine is not a smaller village."
  },
  guard: {
    key: "guard",
    file: "guard.svg",
    size: 20,
    description:
      "The guard banner for whichever faction holds the hex - any single ink colour; tinted at " +
      "paint time to that faction's own colour, own units first if they are the one guarding."
  },
  monster: {
    key: "monster",
    file: "monster.svg",
    size: 14,
    description: "Presence marker, east rim, whenever a monster faction holds units in the hex."
  },
  shaft: {
    key: "shaft",
    file: "shaft.svg",
    size: 16,
    description: "A shaft down to the underworld, south-west."
  },
  lair: {
    key: "lair",
    file: "lair.svg",
    size: 16,
    description: "A monster lair, south-east."
  },
  ship: {
    key: "ship",
    file: "ship.svg",
    size: 22,
    description: "A harbour with something afloat in it."
  },
  unit: {
    key: "unit",
    file: "unit.svg",
    size: 12,
    description:
      "One of the south-edge unit-group shields, one per faction present - any single ink colour; " +
      "tinted at paint time to each faction's own colour (own units, or the attitude declared " +
      "toward whoever else is standing there)."
  }
};

/** Where a badge's file is served from - every reference in `index.tsx` goes through this. */
export function badgeHref(key: BadgeKey): string {
  return `${BADGES_DIR}/${BADGE_SPECS[key].file}`;
}

export type SettlementGlyph = { key: "settlement"; scale: number };

/** How much larger than a village's the same file is drawn for a town, and again for a city -
 *  one icon, three sizes, rather than a different shape per tier the way an earlier version of
 *  this theme (and a workshop badge borrowed from it) both did. */
const SETTLEMENT_SCALE: Record<"village" | "town" | "city", number> = {
  village: 1,
  town: 1.5,
  city: 2.2
};

/** Same three tiers Cartographer's Table draws, resolved to how large to draw the one settlement
 *  file - an unnamed or unknown tier reads as a village, the smallest and most common case. */
export function settlementGlyph(tier: SettlementTier | null): SettlementGlyph {
  return { key: "settlement", scale: SETTLEMENT_SCALE[tier ?? "village"] };
}

const NAME_LIFT: Record<"village" | "town" | "city", number> = {
  village: -15,
  town: -19,
  city: -26
};

/** How far above the settlement icon its name sits - lifted further for a town and further again
 *  for a city, tracking `settlementGlyph`'s own growing scale so the name never crowds a larger
 *  icon the way a fixed offset would. */
export function nameLift(tier: SettlementTier | null): number {
  return NAME_LIFT[tier ?? "village"];
}

export type Shield = { key: string; count: number; x: number; color: string };

/**
 * One shield per faction present, ordered exactly as `unitsByFactionOf` (`hexView.ts`) already
 * settled - own first, then everyone else in the order their first unit was seen - spaced evenly
 * either side of centre. Each shield carries its own group's colour straight through; this
 * function only lays them out, the way Cartographer's Table's own `shieldRow` only ever laid out
 * the fixed own/foreign/monster three it drew.
 */
export function shieldRow(groups: readonly FactionUnitGroup[]): Shield[] {
  const present = groups.filter((group) => group.count > 0);

  return present.map((group, index) => ({
    key: group.factionId,
    count: group.count,
    color: group.color,
    x: (index - (present.length - 1) / 2) * SHIELD_PITCH
  }));
}

/** Whichever faction group is guarding, own first - the same priority `guardOf` (`hexView.ts`)
 *  already gives own guards over anyone else's, since only one guard banner has an anchor to sit
 *  at. `null` when nobody in the hex is on guard at all. */
export function guardingGroup(groups: readonly FactionUnitGroup[]): FactionUnitGroup | null {
  return groups.find((group) => group.onGuard) ?? null;
}

export function workshopAnchors(buildings: number): Array<{ x: number; y: number }> {
  const roofs = buildings <= 0 ? 0 : buildings <= 3 ? 1 : buildings <= 6 ? 2 : 3;
  return Array.from({ length: roofs }, (_, index) => ({
    x: ANCHORS.workshops.x + index * WORKSHOP_STEP.x,
    y: ANCHORS.workshops.y + index * WORKSHOP_STEP.y
  }));
}
