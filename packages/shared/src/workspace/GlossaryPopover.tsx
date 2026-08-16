import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { placeTooltip, type Point } from "../unitTooltip";
import { usePopoverDismiss } from "./popover";

export type GlossaryPopoverEntry = { title: string; text: string };

/**
 * A skill, item or object's definition, opened at the point the player double-clicked.
 *
 * Built on the same placement arithmetic as `UnitTooltip` (`placeTooltip`), but unlike that one
 * this panel is not `pointer-events-none`: it is opened by a click rather than a hover, stays
 * open until dismissed, and its text is meant to be read and selected, not glanced at in passing.
 * Dismissal is `usePopoverDismiss` - Escape, or a press outside the panel.
 */
export function GlossaryPopover({
  entry,
  at,
  onDismiss
}: {
  entry: GlossaryPopoverEntry;
  at: Point;
  onDismiss: () => void;
}) {
  const [node, setNodeState] = useState<HTMLDivElement | null>(null);
  const [placed, setPlaced] = useState<{ left: number; top: number } | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  // One callback ref feeding both: the ref for dismissal (read at event time, no re-render
  // needed) and the state for measuring, which does need a render once the node exists.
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
  }, [node, at, entry.title]);

  usePopoverDismiss(wrapperRef, true, onDismiss);

  return createPortal(
    <div
      ref={setNode}
      data-testid="glossary-popover"
      role="dialog"
      aria-label={entry.title}
      style={{
        left: placed?.left ?? 0,
        top: placed?.top ?? 0,
        visibility: placed ? "visible" : "hidden"
      }}
      className="fixed z-50 max-h-[60vh] w-72 overflow-auto rounded-md border border-edge bg-panel-raised px-3 py-2 text-pane-sm leading-snug text-ink shadow-lg"
    >
      <div className="mb-1 flex items-start justify-between gap-2">
        <p className="m-0 font-medium text-brass">{entry.title}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close"
          className="shrink-0 text-ink-dim hover:text-ink focus-visible:outline focus-visible:outline-1 focus-visible:outline-brass"
        >
          ✕
        </button>
      </div>
      <p className="m-0 text-ink-soft">{entry.text}</p>
    </div>,
    document.body
  );
}
