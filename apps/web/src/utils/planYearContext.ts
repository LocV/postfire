import { createContext, useContext } from "react";

export const PlanYearContext = createContext<number>(2026);
export const usePlanYear = (): number => useContext(PlanYearContext);
