import React, { useEffect, useId, useRef, useState } from "react";

/**
 * Review fix (item 3): decide the next open state.
 * - focus (keyboard or the focus that precedes a pointer click) opens.
 * - the click that follows a pointer-initiated focus keeps it open.
 * - any other activation (second click/tap, or Enter/Space) toggles.
 */
export function nextInfoPopoverOpen(
  open: boolean,
  event: "focus" | "pointer-open-click" | "activate"
): boolean {
  if (event === "focus" || event === "pointer-open-click") return true;
  return !open;
}

interface InfoPopoverProps {
  label: string;
  children: React.ReactNode;
  symbol?: "i" | "?";
  align?: "left" | "right";
  testId?: string;
}

export const InfoPopover: React.FC<InfoPopoverProps> = ({
  label,
  children,
  symbol = "i",
  align = "left",
  testId,
}) => {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  // A pointer press focuses the button (which opens the tooltip) before its click
  // arrives. Remember that, so the click that follows the opening focus doesn't close it.
  const pointerFocusPending = useRef(false);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className="info-popover-wrap">
      <button
        ref={btnRef}
        type="button"
        className="info-popover-btn"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? tipId : undefined}
        data-testid={testId}
        onPointerDown={() => {
          pointerFocusPending.current = document.activeElement !== btnRef.current;
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (pointerFocusPending.current) {
            // First click or tap: the focus already opened it; keep it open.
            pointerFocusPending.current = false;
            setOpen((v) => nextInfoPopoverOpen(v, "pointer-open-click"));
            return;
          }
          setOpen((v) => nextInfoPopoverOpen(v, "activate"));
        }}
        onFocus={() => setOpen((v) => nextInfoPopoverOpen(v, "focus"))}
        onBlur={(e) => {
          pointerFocusPending.current = false;
          if (wrapRef.current && !wrapRef.current.contains(e.relatedTarget as Node)) {
            setOpen(false);
          }
        }}
      >
        {symbol === "?" ? "?" : "i"}
      </button>
      {open && (
        <span
          id={tipId}
          role="tooltip"
          className={"info-popover-card" + (align === "right" ? " align-right" : "")}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </span>
      )}
    </span>
  );
};
