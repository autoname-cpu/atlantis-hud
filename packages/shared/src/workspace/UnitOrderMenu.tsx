import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { OrderSuggestion } from "../unitOrderSuggestions";
import { placeTooltip, type Point } from "../unitTooltip";
import { usePopoverDismiss } from "./popover";

/**
 * The right-click menu on a unit row - what `suggestOrdersFor` (`unitOrderSuggestions.ts`) worked
 * out, laid out as a list at the point the player clicked. Positioned with the same `placeTooltip`
 * arithmetic `GlossaryPopover` uses, and for the same reason this is not unit-tested beyond its
 * closed-state markup: `createPortal(..., document.body)` needs a real `document`, which the
 * repository's Node-only test environment does not have - see `GlossaryTerm.test.tsx`'s own note.
 *
 * A dumb component on purpose: it does not itself write an order, arm the planner, or ask what
 * skill to study - it hands the chosen suggestion back to `onSelect` and lets whoever opened the
 * menu decide what that means, the same separation `GlossaryPopover` keeps from `GlossaryTerm`.
 */
export function UnitOrderMenu({
  unitLabel,
  suggestions,
  at,
  onSelect,
  onDismiss
}: {
  /** The unit's own name, so a menu that outlives a re-render cannot be mistaken for another
   *  unit's once the row under the pointer has changed. */
  unitLabel: string;
  suggestions: OrderSuggestion[];
  at: Point;
  onSelect: (suggestion: OrderSuggestion) => void;
  onDismiss: () => void;
}) {
  const [node, setNodeState] = useState<HTMLDivElement | null>(null);
  const [placed, setPlaced] = useState<{ left: number; top: number } | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const setNode = (el: HTMLDivElement | null) => {
    wrapperRef.current = el;
    setNodeState(el);
  };

  useLayoutEffect(() => {
    if (!node) {
      return;
    }
    setPlaced(
      placeTooltip(
        at,
        { width: node.offsetWidth, height: node.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight }
      )
    );
    // Re-measured only when the menu's own size could have changed - its content is fixed once
    // opened, so `at` and the suggestion count are the whole of what that depends on.
  }, [node, at, suggestions.length]);

  usePopoverDismiss(wrapperRef, true, onDismiss);

  const select = (suggestion: OrderSuggestion) => {
    onSelect(suggestion);
    onDismiss();
  };

  return createPortal(
    <div
      ref={setNode}
      data-testid="unit-order-menu"
      role="menu"
      aria-label={`Orders for ${unitLabel}`}
      style={{
        left: placed?.left ?? at.x,
        top: placed?.top ?? at.y,
        visibility: placed ? "visible" : "hidden"
      }}
      className="fixed z-50 w-56 overflow-hidden rounded-md border border-edge bg-panel-raised py-1 text-[11.5px] text-ink shadow-lg"
    >
      <p className="m-0 truncate border-b border-edge px-3 pb-1.5 pt-0.5 text-[10.5px] uppercase tracking-[0.04em] text-ink-dim">
        {unitLabel}
      </p>
      {suggestions.map((suggestion) => (
        <MenuItem key={itemKey(suggestion)} suggestion={suggestion} onClick={() => select(suggestion)} />
      ))}
    </div>,
    document.body
  );
}

function itemKey(suggestion: OrderSuggestion): string {
  return suggestion.kind === "insert" ? suggestion.id : suggestion.kind;
}

function MenuItem({ suggestion, onClick }: { suggestion: OrderSuggestion; onClick: () => void }) {
  const label =
    suggestion.kind === "insert"
      ? suggestion.label
      : suggestion.kind === "plan-move"
        ? "Plan a move…"
        : "Study…";
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="block w-full px-3 py-1 text-left hover:bg-select/15 focus-visible:bg-select/15 focus-visible:outline-none"
    >
      {label}
    </button>
  );
}
