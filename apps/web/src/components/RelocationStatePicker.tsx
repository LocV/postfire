import { usePlanYear } from "../utils/planYearContext";
import React, { useMemo, useState } from "react";
import {
  ALL_STATE_OPTIONS,
  normalizeStateCode,
  stateNameFromCode,
  type RankedRelocationState,
} from "@fire/engine";
import { fmtSignedCompact } from "../utils/format";
import { YearInput } from "./YearInput";

interface RelocationStatePickerProps {
  value: string[]; // 0, 1, or 2 two-letter state codes
  moveYear: number;
  planStartYear?: number;
  homeState: string;
  topStates: RankedRelocationState[];
  variant: "card" | "inline" | "drawer";
  onChange: (patch: { destStates?: string[]; moveYear?: number }) => void;
}

export const RelocationStatePicker: React.FC<RelocationStatePickerProps> = ({
  value,
  moveYear,
  planStartYear: explicitPlanYear,
  homeState,
  topStates,
  variant,
  onChange,
}) => {
  const contextYear = usePlanYear();
  const planStartYear = explicitPlanYear ?? contextYear;
  const [search, setSearch] = useState("");
  const homeCode = normalizeStateCode(homeState) || "WA";
  const top3 = topStates.slice(0, 3);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_STATE_OPTIONS.filter((s) => s.code !== homeCode).filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q)
    );
  }, [search, homeCode]);

  const toggleState = (code: string) => {
    if (value.includes(code)) {
      onChange({ destStates: value.filter((c) => c !== code) });
    } else if (value.length < 2) {
      onChange({ destStates: [...value, code] });
    } else {
      // Replace second state if already at 2
      onChange({ destStates: [value[0], code] });
    }
  };

  const handleSelectChange = (code: string) => {
    if (!code) return;
    if (!value.includes(code)) {
      if (value.length < 2) onChange({ destStates: [...value, code] });
      else onChange({ destStates: [value[0], code] });
    }
  };

  return (
    <div
      className={"reloc-picker reloc-picker-" + variant}
      data-testid={"relocation-picker-" + variant}
    >
      <div className="reloc-picker-head">
        <strong>Which state(s) are you considering?</strong>
        <span className="field-hint">Pick up to 2 states to compare side by side.</span>
      </div>

      {value.length > 0 && (
        <div className="reloc-chosen-row" style={{ marginTop: 8 }}>
          <span className="field-hint" style={{ marginRight: 6 }}>Considering:</span>
          {value.map((code) => (
            <span key={code} className="reloc-chip">
              {stateNameFromCode(code)} ({code})
              <button
                type="button"
                className="reloc-chip-x"
                aria-label={"Remove " + stateNameFromCode(code)}
                onClick={() => toggleState(code)}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}

      {top3.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div className="field-hint" style={{ marginBottom: 6 }}>
            Top 3 tax-friendly states for your plan:
          </div>
          <div className="reloc-top3-grid">
            {top3.map((st, idx) => {
              const selected = value.includes(st.code);
              return (
                <button
                  key={st.code}
                  type="button"
                  className={"reloc-top-btn" + (selected ? " active" : "")}
                  aria-pressed={selected}
                  data-testid={"top-state-" + st.code}
                  onClick={() => toggleState(st.code)}
                >
                  <div className="reloc-top-head">
                    <strong>
                      #{idx + 1} {st.name}
                    </strong>
                    <span className={st.deltaVsStay >= 0 ? "delta-pos" : "delta-neg"}>
                      {fmtSignedCompact(st.deltaVsStay)}
                    </span>
                  </div>
                  <div className="reloc-top-badges">
                    {st.badges.slice(0, 2).map((b) => (
                      <span key={b} className="badge">
                        {b}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="reloc-controls-row" style={{ marginTop: 10 }}>
        <div className="field" style={{ flex: 1, minWidth: 200 }}>
          <label htmlFor={"reloc-select-" + variant}>All modeled states</label>
          <div style={{ display: "flex", gap: 6 }}>
            {variant !== "drawer" && (
              <input
                type="text"
                placeholder="Filter state…"
                aria-label="Filter relocation states"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: 130 }}
              />
            )}
            <select
              id={"reloc-select-" + variant}
              aria-label="Choose a destination state"
              value=""
              onChange={(e) => handleSelectChange(e.target.value)}
            >
              <option value="">
                {value.length >= 2 ? "Replace 2nd state…" : "Choose a state…"}
              </option>
              <optgroup label="Modeled states (14 total)">
                {filteredCatalog
                  .filter((s) => s.supported)
                  .map((s) => (
                    <option key={s.code} value={s.code} disabled={value.includes(s.code)}>
                      {s.name} ({s.code}) — {s.incomeTax === "none" ? "0% inc / 0% est" : s.incomeTaxSummary}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Not modeled yet">
                {filteredCatalog
                  .filter((s) => !s.supported)
                  .map((s) => (
                    <option key={s.code} value={s.code} disabled>
                      {s.name} ({s.code}) (not modeled yet)
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>
        </div>

        <div className="field" style={{ width: 110 }}>
          <label htmlFor={"reloc-year-" + variant}>Move year</label>
          <YearInput
            id={"reloc-year-" + variant}
            value={moveYear}
            min={planStartYear}
            max={2055}
            fallback={planStartYear + 2}
            ariaLabel="Move year"
            onCommit={(year) => onChange({ moveYear: year ?? planStartYear + 2 })}
          />
        </div>
      </div>
    </div>
  );
};
