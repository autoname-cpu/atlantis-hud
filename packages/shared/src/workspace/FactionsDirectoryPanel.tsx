import { useState } from "react";
import {
  ATTITUDES,
  ATTITUDE_COLORS,
  DEFAULT_ATTITUDE_HINT,
  DEFAULT_ATTITUDE_ID,
  sortFactionDirectory,
  type Attitude,
  type FactionDirectoryEntry,
  type FactionSortKey
} from "../factionDirectory";
import { PopoverFrame } from "./popover";
import { POPOVER_BODY_MAX_H } from "./primitives";

/**
 * Every faction the report or a queued DECLARE has ever named, sortable by name, id or attitude,
 * each row coloured by its own attitude and carrying a control to change it.
 *
 * A popover off its own header chip, the same shape `FactionPanel` already uses for the account's
 * own status - but this one is about everyone else: who is out there, and what you have told the
 * game about how you feel toward them.
 */
export function FactionsDirectoryPanel({
  entries,
  onSetAttitude,
  onDismiss
}: {
  entries: readonly FactionDirectoryEntry[];
  onSetAttitude: (factionId: string, attitude: Attitude) => void;
  onDismiss: () => void;
}) {
  const [sortKey, setSortKey] = useState<FactionSortKey>("name");
  const sorted = sortFactionDirectory(entries, sortKey);

  return (
    <PopoverFrame testId="factions-panel" label="Factions" align="left" width="w-[28rem]">
      <div className="flex items-center gap-2 border-b border-edge px-2 py-1.5">
        <span className="text-ink">Factions met</span>
        <span className="text-ink-dim">({entries.length})</span>
        <span className="flex-1" />
        <button
          type="button"
          aria-label="close factions view"
          onClick={onDismiss}
          className="rounded px-1.5 text-ink-dim hover:text-ink"
        >
          ✕
        </button>
      </div>

      <div className={`${POPOVER_BODY_MAX_H} overflow-y-auto`}>
        {entries.length === 0 ? (
          <p className="p-2 text-ink-soft">No other faction has been seen yet.</p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-pane-sm uppercase tracking-[0.06em] text-ink-soft">
                <SortHeader label="Faction" column="name" sortKey={sortKey} onSort={setSortKey} />
                <SortHeader label="#" column="id" sortKey={sortKey} onSort={setSortKey} />
                <SortHeader label="Attitude" column="attitude" sortKey={sortKey} onSort={setSortKey} />
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry) => (
                <tr
                  key={entry.id}
                  className="border-t border-edge/60"
                  style={{ color: ATTITUDE_COLORS[entry.attitude] }}
                >
                  <td
                    className="px-2 py-1"
                    title={entry.id === DEFAULT_ATTITUDE_ID ? DEFAULT_ATTITUDE_HINT : undefined}
                  >
                    {entry.name}
                  </td>
                  <td className="px-2 py-1 tabular-nums">{entry.id}</td>
                  <td className="px-2 py-1">
                    <AttitudeSelect
                      value={entry.attitude}
                      onChange={(attitude) => onSetAttitude(entry.id, attitude)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </PopoverFrame>
  );
}

function SortHeader({
  label,
  column,
  sortKey,
  onSort
}: {
  label: string;
  column: FactionSortKey;
  sortKey: FactionSortKey;
  onSort: (column: FactionSortKey) => void;
}) {
  const active = sortKey === column;
  return (
    <th className="border-b border-edge px-2 py-1 text-left font-medium">
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`uppercase tracking-[0.06em] focus-visible:outline focus-visible:outline-1 focus-visible:outline-brass ${
          active ? "text-brass" : ""
        }`}
      >
        {label}
      </button>
    </th>
  );
}

/** The coloured attitude control for one row - a native `<select>` rather than a custom dropdown,
 *  so it comes with keyboard support and screen-reader semantics for free; its own text and a left
 *  swatch both carry the attitude's colour, so the colour reads even for someone who cannot see
 *  the swatch alone (a coloured dot with no label is not information, just decoration). */
function AttitudeSelect({
  value,
  onChange
}: {
  value: Attitude;
  onChange: (attitude: Attitude) => void;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        aria-hidden
        className="h-2 w-2 flex-none rounded-full"
        style={{ backgroundColor: ATTITUDE_COLORS[value] }}
      />
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as Attitude)}
        style={{ color: ATTITUDE_COLORS[value] }}
        className="bg-transparent focus-visible:outline focus-visible:outline-1 focus-visible:outline-brass"
      >
        {ATTITUDES.map((attitude) => (
          <option key={attitude} value={attitude} style={{ color: ATTITUDE_COLORS[attitude] }}>
            {attitude}
          </option>
        ))}
      </select>
    </span>
  );
}
