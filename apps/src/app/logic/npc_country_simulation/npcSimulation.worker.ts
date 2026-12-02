import {
  advanceNpcDailyMetricsWasm,
  calculateFoodMetricsWasm,
  initializeNpcSimulationWasm,
  simulateNpcMaterialsWasm,
} from './npcSimulationWasmBoundary';
import type { NpcWorkerRequest } from './npcSimulationWorkerClient';

type WorkerRequest = NpcWorkerRequest & {
  id: number;
};

interface WorkerResponse {
  id: number;
  result?: unknown;
  error?: string;
}

const workerScope = self as typeof self & {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
};

let wasmInitialization: Promise<unknown> | null = null;

workerScope.onmessage = async ({ data }) => {
  try {
    wasmInitialization ??= initializeNpcSimulationWasm().catch((error: unknown) => {
      wasmInitialization = null;
      throw error;
    });
    await wasmInitialization;
    const result: unknown = data.action === 'daily_metrics'
      ? advanceNpcDailyMetricsWasm(data.input)
      : data.action === 'materials'
        ? simulateNpcMaterialsWasm(data.input)
        : calculateFoodMetricsWasm(data.input);
    workerScope.postMessage({
      id: data.id,
      result,
    });
  } catch (error) {
    workerScope.postMessage({
      id: data.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
