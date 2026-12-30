import { useEffect, useRef, useState } from "react";
import { computeModel as calculateModel, disableUnsupportedFilingStatus, hasRequiredHousehold, planForEngine, type ModelResult, type PlanInput } from "@fire/engine";
import type { WorkerRequest, WorkerResponse } from "./engine.worker";

const computeModel = (plan: PlanInput) => calculateModel(disableUnsupportedFilingStatus(plan));

export function useEngineWorker(input: PlanInput): {
  model: ModelResult | null;
  computing: boolean;
  elapsedMs: number;
  workerError: string | null;
} {
  const ready = hasRequiredHousehold(input);
  const [model, setModel] = useState<ModelResult | null>(() => (ready ? computeModel(input) : null));
  const [computing, setComputing] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [workerError, setWorkerError] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    if (typeof Worker === "undefined") return;
    const w = new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = w;
    w.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.id !== seqRef.current) return;
      setComputing(false);
      setElapsedMs(msg.elapsedMs);
      if (msg.ok && msg.result) {
        setModel(msg.result);
        setWorkerError(null);
      } else {
        setWorkerError(msg.error ?? "Engine worker failed");
      }
    };
    w.onerror = (e) => {
      setComputing(false);
      setWorkerError(e.message || "Worker error");
    };
    return () => {
      w.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const nextId = ++seqRef.current;
    if (!hasRequiredHousehold(input)) {
      setModel(null);
      setComputing(false);
      setWorkerError(null);
      return;
    }
    const w = workerRef.current;
    if (!w) {
      const t0 = performance.now();
      setModel(computeModel(input));
      setComputing(false);
      setElapsedMs(performance.now() - t0);
      return;
    }
    setComputing(true);
    const req: WorkerRequest = { id: nextId, input };
    w.postMessage({ ...req, input: planForEngine(req.input) });
  }, [input]);

  return { model: ready ? model : null, computing: ready && computing, elapsedMs, workerError };
}
