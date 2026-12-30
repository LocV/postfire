import { assertHouseholdComplete, computeModel, disableUnsupportedFilingStatus, type ModelResult, type PlanInput } from "@fire/engine";

export interface WorkerRequest {
  id: number;
  input: PlanInput;
}

export interface WorkerResponse {
  id: number;
  ok: boolean;
  result?: ModelResult;
  elapsedMs: number;
  error?: string;
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, input } = event.data;
  const t0 = performance.now();
  try {
    const supported = disableUnsupportedFilingStatus(input);
    assertHouseholdComplete(supported);
    const result = computeModel(supported);
    const response: WorkerResponse = {
      id,
      ok: true,
      result,
      elapsedMs: Math.round(performance.now() - t0),
    };
    self.postMessage(response);
  } catch (err) {
    const response: WorkerResponse = {
      id,
      ok: false,
      elapsedMs: Math.round(performance.now() - t0),
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
