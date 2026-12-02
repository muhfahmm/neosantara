import initializeWasm, {
  advance_npc_daily_metrics,
  calculate_food_metrics,
  simulate_npc_materials,
} from '../../../wasm/npc-simulation/npc_simulation.js';
import type {
  FoodMetricsWorkerInput,
  NpcDailyMetricsWorkerInput,
  NpcMaterialWorkerInput,
} from './npcSimulationWorkerClient';

export const initializeNpcSimulationWasm = initializeWasm;

export function advanceNpcDailyMetricsWasm(input: NpcDailyMetricsWorkerInput): unknown {
  return advance_npc_daily_metrics(input);
}

export function calculateFoodMetricsWasm(input: FoodMetricsWorkerInput): unknown {
  return calculate_food_metrics(input);
}

export function simulateNpcMaterialsWasm(input: NpcMaterialWorkerInput): unknown {
  return simulate_npc_materials(input);
}
