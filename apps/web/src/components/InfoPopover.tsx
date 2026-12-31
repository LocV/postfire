import React, { useEffect, useId, useRef, useState } from "react";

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
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onFocus={() => setOpen(true)}
        onBlur={(e) => {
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
