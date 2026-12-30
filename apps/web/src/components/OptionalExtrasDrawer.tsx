import { usePlanYear } from "../utils/planYearContext";
import React, { useState } from "react";
import type { PlanInput } from "@fire/engine";
import { AddOnChip } from "./AddOnChip";
import { BridgeIncomeList } from "./BridgeIncomeList";
import { OneTimeExpenseList } from "./OneTimeExpenseList";
import { InheritanceList } from "./InheritanceList";
import { QcdCard } from "./QcdCard";

export interface OptionalExtrasDrawerProps {
  plan: PlanInput;
  context: "intake" | "refine";
  onChange: (patch: Partial<PlanInput>) => void;
}

export const OptionalExtrasDrawer: React.FC<OptionalExtrasDrawerProps> = ({
  plan,
  context,
  onChange,
}) => {
  const planYear = usePlanYear();
  const bridges = plan.bridgeIncomes ?? [];
  const expenses = plan.oneTimeExpenses ?? [];
  const inheritances = plan.expectedInheritances ?? [];
  const qcdAdded =
    !!plan.intakeAdded?.qcd ||
    (plan.qcdAnnualA || 0) > 0 ||
    (plan.household === "couple" && (plan.qcdAnnualB || 0) > 0);

  const count = bridges.length + expenses.length + inheritances.length + (qcdAdded ? 1 : 0);
  const [open, setOpen] = useState(context === "refine" && count > 0);

  const addBridge = () =>
    onChange({
      bridgeIncomes: [
        ...bridges,
        {
          id: `bridge-${Date.now()}`,
          label: "Part-time or bridge income",
          owner: "A",
          annualAmount: 0,
          startYear: planYear,
          endYear: planYear + 2,
          inflationAdjusted: true,
          isSelfEmployment: false,
        },
      ],
    });

  const addExpense = () =>
    onChange({
      oneTimeExpenses: [
        ...expenses,
        {
          id: `exp-${Date.now()}`,
          label: "",
          year: planYear + 2,
          amount: 0,
          inflationAdjusted: true,
        },
      ],
    });

  const addInheritance = () =>
    onChange({
      expectedInheritances: [
        ...inheritances,
        {
          id: `inh-${Date.now()}`,
          label: "Cash or brokerage",
          year: planYear + 4,
          amount: 0,
          inflationAdjusted: true,
          type: "cash_or_stepped_up_brokerage",
          recipient: "A",
          decedentWasTakingRmds: true,
          distributionStrategy: "even_10yr",
        },
      ],
    });

  const addQcd = () =>
    onChange({
      intakeAdded: { ...(plan.intakeAdded || {}), qcd: true },
    });

  return (
    <div className="extras-drawer" data-testid="extras-drawer">
      <button
        type="button"
        className="extras-drawer-header"
        aria-expanded={open}
        aria-controls={`${context}-extras-panel`}
        data-testid="extras-drawer-toggle"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="extras-drawer-title">Anything else we should know? (Optional)</span>
        <span className="extras-drawer-right">
          {count > 0 && (
            <span className="extras-count-badge" data-testid="extras-count-badge">
              {count} added
            </span>
          )}
          <span aria-hidden="true">{open ? "▴" : "▾"}</span>
        </span>
      </button>

      {open && (
        <div id={`${context}-extras-panel`} className="extras-drawer-body">
          <div className="addon-chip-row">
            {bridges.length === 0 && (
              <AddOnChip
                label="+ Part-time or bridge income"
                testId="chip-bridge"
                onAdd={addBridge}
              />
            )}
            {expenses.length === 0 && (
              <AddOnChip
                label="+ One-time big expense"
                testId="chip-expense"
                onAdd={addExpense}
              />
            )}
            {inheritances.length === 0 && (
              <AddOnChip
                label="+ Expected inheritance or inherited IRA"
                testId="chip-inheritance"
                onAdd={addInheritance}
              />
            )}
            {!qcdAdded && (
              <AddOnChip
                label="+ QCDs (gifts from your IRA)"
                testId="chip-qcd"
                onAdd={addQcd}
              />
            )}
          </div>

          {bridges.length > 0 && (
            <BridgeIncomeList
              items={bridges}
              household={plan.household}
              context={context}
              onChange={(bridgeIncomes) => onChange({ bridgeIncomes })}
            />
          )}

          {expenses.length > 0 && (
            <OneTimeExpenseList
              items={expenses}
              context={context}
              onChange={(oneTimeExpenses) => onChange({ oneTimeExpenses })}
            />
          )}

          {inheritances.length > 0 && (
            <InheritanceList
              items={inheritances}
              context={context}
              onChange={(expectedInheritances) => onChange({ expectedInheritances })}
            />
          )}

          {qcdAdded && (
            <QcdCard
              plan={plan}
              context={context}
              onChange={onChange}
              onRemove={() =>
                onChange({
                  qcdAnnualA: 0,
                  qcdAnnualB: 0,
                  qcdAnnual: 0,
                  intakeAdded: { ...(plan.intakeAdded || {}), qcd: false },
                })
              }
            />
          )}
        </div>
      )}
    </div>
  );
};
