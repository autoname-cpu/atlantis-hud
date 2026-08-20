# Field Marks - icon brief

`Field Marks (image icons)` is a new map theme, selectable in **Settings → Global → map theme**
alongside the five shipped designs. It draws the same terrain and roads as Cartographer's Table,
but every settlement, workshop, unit group, guard, monster, shaft, lair and ship is an external
image file instead of a hand-drawn shape - the eight files below.

Nothing else changes: the four other themes are untouched, and this one is just another item in
the picker. Select it once files start arriving to see how they look; leave anything out and that
mark simply draws nothing on the hex, never a broken-image glyph.

## Where files go

`config/public/badges/<filename>.svg` - served at `/badges/<filename>.svg`. The exact filenames
are fixed in code (`packages/shared/src/workspace/mapThemes/fieldMarks/badges.ts`, the
`BADGE_SPECS` map) - a file has to be named precisely as listed below or the theme will not find it.

## Format

**SVG**, not PNG or JPEG. The map is drawn as SVG and zooms over a wide range - a raster icon would
blur or pixelate well before a vector one would. Each file's own `viewBox` can be whatever square
you draw in (`0 0 64 64` is a reasonable default); the app scales the whole file to fit the size
listed for it, so the internal coordinate system does not need to match anything else.

Draw the glyph filling most of its square, with a small margin - the same convention as an app
icon. A shape that touches the edges reads as cramped once scaled down to the size it is actually
shown at on the hex.

## Colour

**Every file is drawn in whatever single ink colour you like.** None of the eight needs to match a
specific hex value, and none needs a second, differently-coloured copy of itself the way an earlier
version of this brief asked for.

`unit.svg` and `guard.svg` specifically are tinted automatically, at paint time, to whichever
faction they are being drawn for - your own colour for your own units, or the attitude currently
declared toward whoever else is standing there (see the Factions panel), five shades from red
(Hostile) through to blue (Ally). This works through an SVG masking technique: only the file's own
*shape* matters (which pixels are opaque, which are transparent), not what colour those opaque
pixels happen to be drawn in - so a black shape and a purple shape behave identically once the app
tints them. Draw either file in anything you like; a mid-to-dark, reasonably saturated ink still
reads clearest while you are looking at the raw file itself, before the app ever recolours it.

One consequence worth knowing: this needs a Chromium- or WebKit-based renderer (the app's own
Tauri desktop shell, and most desktop browsers). Older Firefox releases do not implement the
specific masking mode this relies on, and would show `unit`/`guard` as solid coloured squares
instead of the shape you drew - a real gap on that one engine, not a bug, and not something a
different icon file could work around.

## The eight files

| # | File | Size* | What it is |
|---|------|------|------------|
| 1 | `settlement.svg` | 16 | A hex's settlement - one file for all three tiers. Drawn once, larger for a town and larger again for a city, rather than a different shape per tier. |
| 2 | `workshop.svg` | 12 | A production building - a mine, a sawmill, anything the report counts under "buildings" - drawn once per few buildings in a small cascading band. Its own icon, distinct from a settlement: a mine is not a smaller village. |
| 3 | `guard.svg` | 20 | A banner or shield for whoever is guarding the hex - one file, tinted to that faction's own colour at paint time. |
| 4 | `monster.svg` | 14 | A claw mark, a paw print, anything that reads "something wild is here" at a glance - a presence marker, not a specific creature. Not tinted - this one stays whatever single colour you draw it in. |
| 5 | `shaft.svg` | 16 | A shaft down to the underworld - a ladder, a hole, a mine-shaft silhouette. |
| 6 | `lair.svg` | 16 | A monster lair - a cave mouth, a dark opening. |
| 7 | `ship.svg` | 22 | A harbour with something afloat - a simple sail or hull silhouette. |
| 8 | `unit.svg` | 12 | One of the south-edge unit-group shields, sitting under a printed count - one file, one per faction present in the hex, each tinted to that faction's own colour at paint time. |

\* Size is the square the icon is drawn into, in the map's own internal units at the default zoom -
not pixels on screen, since the whole hex scales with the map. Treat it as a *relative* size: item
1 (settlement, at its base village size) should read as noticeably smaller than item 3 (guard),
which in turn should read smaller than item 7 (ship) - and so on down the table. Exact pixel-perfect
matching to these numbers is not necessary - the app clamps every file to its own square regardless
of what the file's internal `viewBox` says, so a shape drawn too large or small inside its own
square will still fit, just proportioned differently than intended. The settlement file specifically
is also drawn 1.5x larger for a town and 2.2x larger for a city, straight off the one file - nothing
extra to draw for either, just leave the shape simple enough that it still reads clearly once
enlarged.

## What is deliberately not on this list

**Gate** and **battle** marks are not included. Both exist in the underlying data model but nothing
in the report parser sets them yet - they are reserved for later - so an icon for either would
never actually be drawn. If that changes, two more files (and two more rows in `BADGE_SPECS`) would
extend the same manifest.

**Roads** are not image-based in this theme - they are drawn the same way every other theme draws
them, through the shared road-layer code, so there is nothing to supply for them.
