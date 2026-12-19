"use client";

import { useEffect, useState } from "react";
import { fetchAllCountriesData } from "@/lib/allCountriesCache";
import {
  calculateNetBalanceWithEconomicEmbargo,
  getEconomicEmbargoProductionMultiplier,
} from "@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/3_economicEmbargoLogic";
import { findBuildingMetadata } from "@/app/page/navigasi_menu/2_navigasi_bawah/5_pembangunan/build_logic/build_logic";
import {
  applyKementerianKebudayaanDecayMultiplierBonus,
  getProductionBonusMultiplier,
} from "@/app/page/bonus_logic";
import { FOOD_CONSUMPTION_PER_CAPITA } from "@/app/page/navigasi_menu/2_navigasi_bawah/3_produksi_konsumsi/2_industri_pangan/logic/produksiKonsumsiLogic";
import { getTotalIndustrialMaterialConsumption } from "@/app/page/navigasi_menu/2_navigasi_bawah/5_pembangunan/1_produksi/construction_support/1_produksi/industrialMaterialLogic";
import { getActiveProductionBanForResource } from "@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/5_laranganProduksiLogic";
import {
  simulateNpcMaterialsInRust,
  type NpcMaterialWorkerRules,
} from "./npcSimulationWorkerClient";
import {
  calculateDailyPopulationChange,
  updateDailyPopulation,
} from "@/app/logic/populations_logic/population_logic";
import {
  calculateKepuasan,
  calculateKeterbukaanScore,
  createSatisfactionSectorBaseline,
  countLowSatisfactionSectors,
} from "@/app/logic/kepuasanCalculator";
import {
  calculateKesejahteraan,
} from "@/app/logic/kesejahteraanCalculator";
import { getMonthsDifference } from "@/app/logic/peringkatCalculator";
import { runNpcCountryBrain } from "@/app/logic/npc_ai_brain/orchestrator";
import { evaluateAndControlDemographics } from "@/app/logic/npc_ai_brain/demographics/demographicControllerAI";
import { isNegaraNuklirBawaan, getNegaraNuklirBaseIcbm } from "@/app/logic/npc_ai_brain/military/nuclearControllerAI";
import {
  advanceNpcDailyMetricsInRust,
  type NpcDailyMetricsWorkerCountry,
} from "./npcSimulationWorkerClient";
import { normalizeCountryFinancialState, roundNeo } from "@/app/logic/economic_logic/neoCurrency";

export const NPC_COUNTRY_SIMULATION_UPDATED_EVENT = "neosantara:npc-country-simulation-updated";

export type CountryRecord = Record<string, any> & { jumlah_penduduk: number };

export interface NpcSimulationState {
  version: 1;
  playerCountrySlug: string;
  lastSimulatedDate: string;
  countries: Record<string, Record<string, unknown>>;
}

interface PendingSimulationJob {
  playerCountrySlug: string;
  currentDate: string;
  countries: CountryRecord[];
  metadata: Record<string, any>;
}

let activeNpcSimulationState: NpcSimulationState | null = null;
let currentNpcSimulationPlayerSlug = "";
const pendingNpcCountryStateUpdates = new Map<string, Record<string, unknown>>();
let simulationQueue: Promise<void> = Promise.resolve();
let pendingSimulationJob: PendingSimulationJob | null = null;
let pendingSimulationTimer: number | null = null;
let simulationGeneration = 0;

function normalizeSlug(value: unknown): string {
  return String(value || "").trim().toLowerCase();
}

function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function toDateString(value: Date | string): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
  return match && isValidDateString(match[1]) ? match[1] : null;
}

function nextDate(date: string): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

export function clearActiveNpcCountrySimulationState(): void {
  simulationGeneration += 1;
  activeNpcSimulationState = null;
  currentNpcSimulationPlayerSlug = "";
  pendingNpcCountryStateUpdates.clear();
  pendingSimulationJob = null;
  if (pendingSimulationTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(pendingSimulationTimer);
  }
  pendingSimulationTimer = null;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NPC_COUNTRY_SIMULATION_UPDATED_EVENT));
  }
}

function applyPendingNpcCountryStateUpdates(state: NpcSimulationState): void {
  for (const [slug, updates] of pendingNpcCountryStateUpdates) {
    if (slug === normalizeSlug(state.playerCountrySlug)) continue;
    state.countries[slug] = normalizeCountryFinancialState({
      ...(state.countries[slug] || {}),
      ...updates,
    });
  }
  pendingNpcCountryStateUpdates.clear();
}

function getConcurrentCountryStateUpdates(
  initial: Record<string, unknown> | undefined,
  latest: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!initial || !latest || initial === latest) return {};

  return Object.fromEntries(
    Object.entries(latest).filter(([key, value]) => !Object.is(value, initial[key])),
  );
}

export function hasNpcCountrySimulationState(): boolean {
  return Boolean(activeNpcSimulationState);
}

export function getNpcCountrySimulationReadOnly(): Readonly<NpcSimulationState> | null {
  return activeNpcSimulationState;
}

export function getNpcCountrySimulationSnapshot(): NpcSimulationState | null {
  if (!activeNpcSimulationState) return null;
  return JSON.parse(JSON.stringify(activeNpcSimulationState)) as NpcSimulationState;
}

export function updateNpcCountrySimulationState(
  countrySlug: string,
  updates: Record<string, unknown>,
): boolean {
  const state = activeNpcSimulationState;
  const slug = normalizeSlug(countrySlug);
  if (
    !slug ||
    slug === normalizeSlug(state?.playerCountrySlug) ||
    slug === currentNpcSimulationPlayerSlug
  ) {
    return false;
  }

  if (!state) {
    pendingNpcCountryStateUpdates.set(slug, {
      ...(pendingNpcCountryStateUpdates.get(slug) || {}),
      ...updates,
    });
    return true;
  }

  state.countries[slug] = {
    ...normalizeCountryFinancialState({
      ...(state.countries[slug] || {}),
      ...updates,
    }),
  };
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NPC_COUNTRY_SIMULATION_UPDATED_EVENT));
  }
  return true;
}

export function restoreNpcCountrySimulationState(value: unknown): void {
  simulationGeneration += 1;
  pendingSimulationJob = null;
  if (pendingSimulationTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(pendingSimulationTimer);
  }
  pendingSimulationTimer = null;
  if (value === null || value === undefined) {
    activeNpcSimulationState = null;
    return;
  }

  if (!value || typeof value !== "object") {
    throw new Error("Format state simulasi NPC di save tidak valid.");
  }
  const state = value as Partial<NpcSimulationState>;
  if (
    state.version !== 1 ||
    typeof state.playerCountrySlug !== "string" ||
    typeof state.lastSimulatedDate !== "string" ||
    !isValidDateString(state.lastSimulatedDate) ||
    !state.countries ||
    typeof state.countries !== "object" ||
    Array.isArray(state.countries)
  ) {
    throw new Error("Format state simulasi NPC di save tidak valid.");
  }
  activeNpcSimulationState = {
    ...(state as NpcSimulationState),
    countries: Object.fromEntries(
      Object.entries(state.countries).map(([slug, country]) => [
        slug,
        normalizeCountryFinancialState(country as Record<string, unknown>),
      ]),
    ),
  };
  currentNpcSimulationPlayerSlug = normalizeSlug(activeNpcSimulationState.playerCountrySlug);
  applyPendingNpcCountryStateUpdates(activeNpcSimulationState);
}

function getMutableCountryState(country: CountryRecord): Record<string, unknown> {
  return normalizeCountryFinancialState(Object.fromEntries(
    Object.entries(country).filter(([key]) =>
      key === "anggaran" ||
      key === "jumlah_penduduk" ||
      key === "accumulated_births" ||
      key === "accumulated_deaths" ||
      key === "laju_pertumbuhan" ||
      key === "food_supply_ratio" ||
      key === "food_deficit_tier" ||
      key === "housing_fulfillment" ||
      key === "housing_deficit_tier" ||
      key === "overpop_tier" ||
      key === "health_tier" ||
      key === "population_status" ||
      key === "armada" ||
      key === "annexed_forces_ledger" ||
      key === "ideology" ||
      key === "isPuppet" ||
      key === "kepuasan" ||
      key === "npc_country_metrics_initialized" ||
      key === "satisfaction_sector_baseline" ||
      key === "presidentRating" ||
      key === "rating_month_counter" ||
      key === "last_rating_threshold" ||
      key === "kesejahteraan" ||
      key === "kesejahteraan_bonus" ||
      key === "kesejahteraan_decay" ||
      key === "kesejahteraan_month_counter" ||
      key === "last_kesejahteraan_threshold" ||
      key === "sector_deficit_month_counter" ||
      key === "sector_deficit_kepuasan_penalty" ||
      key === "ai_brain_state" ||
      key === "ai_civilian_construction_queue" ||
      key === "ai_military_infra_queue" ||
      key === "ai_military_unit_queue" ||
      key === "ai_nuclear_queue" ||
      key === "programNuklirActive" ||
      key === "icbm_status" ||
      key === "icbm_jumlah" ||
      key === "icbmBuildTask" ||
      key === "ongoingConstructions" ||
      key === "opennessIndex" ||
      key === "speechScore" ||
      key === "religionScore" ||
      key === "demoScore" ||
      key === "transparencyScore" ||
      key === "mediaScore" ||
      key === "internetScore" ||
      key === "borderScore" ||
      key === "tradeScore" ||
      key === "diplomacyScore" ||
      key === "pajak" ||
      key === "ppn" ||
      key === "corporate" ||
      key === "income_tax" ||
      key === "cigarette_tax" ||
      key === "environment_tax" ||
      key === "harga" ||
      key === "sistem_ekonomi_val" ||
      key.startsWith("policy_") ||
      key === "subsidy_states" ||
      key.startsWith("inventory_") ||
      key.startsWith("build_date_") ||
      key.startsWith("last_update_date_") ||
      typeof country[key] === "number" // izinkan penambahan jumlah bangunan oleh AI
    )
  ));
}

function initializeNpcCountryMetrics(
  country: CountryRecord,
  metadata: Record<string, any>,
): CountryRecord {
  const initialized: CountryRecord = { ...country };
  const wasInitialized = initialized.npc_country_metrics_initialized === true;
  initialized.kepuasan = Number(initialized.kepuasan ?? 50);
  initialized.presidentRating = Number(
    initialized.presidentRating ??
    initialized.president_rating ??
    initialized.rating_presiden ??
    initialized.peringkat ??
    50
  );
  initialized.rating_month_counter = Number(initialized.rating_month_counter ?? 0);
  initialized.last_rating_threshold = Number(initialized.last_rating_threshold ?? 12);
  initialized.kesejahteraan = Number(
    initialized.kesejahteraan ?? initialized.indeks_kesejahteraan ?? 50
  );
  initialized.kesejahteraan_bonus = Number(initialized.kesejahteraan_bonus ?? 0);
  initialized.kesejahteraan_decay = Number(initialized.kesejahteraan_decay ?? 0);
  initialized.kesejahteraan_month_counter = Number(initialized.kesejahteraan_month_counter ?? 0);
  initialized.last_kesejahteraan_threshold = Number(initialized.last_kesejahteraan_threshold ?? 12);
  initialized.sector_deficit_month_counter = Number(initialized.sector_deficit_month_counter ?? 0);
  initialized.sector_deficit_kepuasan_penalty = Number(initialized.sector_deficit_kepuasan_penalty ?? 0);
  initialized.satisfaction_sector_baseline ??= createSatisfactionSectorBaseline(initialized, metadata);
  initialized.anggaran = roundNeo(
    initialized.anggaran ??
    initialized.kas_negara ??
    initialized.kas ??
    100_000
  );
  initialized.jumlah_penduduk = Number(
    initialized.jumlah_penduduk ??
    initialized.populasi ??
    10_000_000
  );
  if (!wasInitialized) {
    initialized.kepuasan = calculateKepuasan(initialized, metadata);
    initialized.kesejahteraan = calculateKesejahteraan(
      initialized,
      metadata,
      initialized.kesejahteraan,
    ).overallScore;
    initialized.npc_country_metrics_initialized = true;
  }

  // Jika negara adalah salah satu dari 5 negara pemilik nuklir default dunia (AS, Rusia, China, Korut, India),
  // pastikan status Program Nuklir selalu AKTIF dan bersih dari antrean riset program nuklir!
  const isDefaultNuclear = isNegaraNuklirBawaan(
    String(initialized.country_slug || ""),
    String(initialized.name_id || initialized.nama_negara || initialized.country || ""),
    String(initialized.iso || "")
  );
  if (isDefaultNuclear) {
    initialized.programNuklirActive = true;
    const baseIcbm = getNegaraNuklirBaseIcbm(
      String(initialized.country_slug || ""),
      String(initialized.name_id || initialized.nama_negara || initialized.country || ""),
      String(initialized.iso || "")
    );
    if (initialized.icbm_jumlah === undefined || initialized.icbm_jumlah === null || Number(initialized.icbm_jumlah) < baseIcbm) {
      initialized.icbm_jumlah = baseIcbm;
      initialized.icbm_status = baseIcbm > 0;
    }
    if (Array.isArray(initialized.ai_nuclear_queue)) {
      initialized.ai_nuclear_queue = initialized.ai_nuclear_queue.filter((q: any) => q.type !== "program_nuklir");
    }
    if (Array.isArray(initialized.ongoingConstructions)) {
      initialized.ongoingConstructions = initialized.ongoingConstructions.filter((c: any) => c.buildingKey !== "program_nuklir");
    }
  }

  return initialized;
}

function getNpcMaterialRules(
  country: CountryRecord,
  metadata: Record<string, any>,
): Record<string, NpcMaterialWorkerRules> {
  const rules: Record<string, NpcMaterialWorkerRules> = {};
  for (const resourceKey of Object.keys(metadata)) {
    const buildingCount = Number(country[resourceKey]) || 0;
    const productionBan = getActiveProductionBanForResource(resourceKey);
    const isFoodCommodity = FOOD_CONSUMPTION_PER_CAPITA[resourceKey] !== undefined;
    if (buildingCount === 0 && !(productionBan && isFoodCommodity)) continue;

    const buildingMetadata = findBuildingMetadata(metadata, resourceKey);
    if (!productionBan && !buildingMetadata?.produksi) continue;

    const productionBonusMultiplier = getProductionBonusMultiplier(country, resourceKey);
    const externalProductionMultiplier = getEconomicEmbargoProductionMultiplier(
      String(country.name_id || country.nama_negara || country.country || country.country_name || ""),
      resourceKey,
    );
    const dailyProduction =
      (Number(buildingMetadata?.produksi) || 0) *
      buildingCount *
      productionBonusMultiplier *
      externalProductionMultiplier;
    rules[resourceKey] = {
      is_banned: Boolean(productionBan),
      ban_finished_at: productionBan?.finishedAt ?? null,
      production_bonus_multiplier: productionBonusMultiplier,
      external_production_multiplier: externalProductionMultiplier,
      industrial_consumption_per_day: isFoodCommodity
        ? 0
        : getTotalIndustrialMaterialConsumption(country, resourceKey, dailyProduction),
    };
  }
  return rules;
}

export async function calculatePlayerDailyMaterialsInRust(
  country: CountryRecord,
  metadata: Record<string, any>,
  currentDate: string,
  fallbackDate: string,
): Promise<Record<string, unknown>> {
  const slug = normalizeSlug(country.country_slug || country.slug) || "player-country";
  const results = await simulateNpcMaterialsInRust({
    current_date: currentDate,
    fallback_date: fallbackDate,
    metadata,
    countries: [{ ...country, country_slug: slug }],
    resource_rules: {
      [slug]: getNpcMaterialRules(country, metadata),
    },
  });
  const result = results.find(entry => normalizeSlug(entry.slug) === slug);
  if (!result) {
    throw new Error("Rust daily material simulation returned no player-country result.");
  }
  return result.updates;
}

interface PreparedCountryDay {
  countryName: string;
  withPopulation: CountryRecord;
  netDailyChange: number;
}

function createDailyMetricsInput(
  country: CountryRecord,
  date: string,
  previousDate: string,
  metadata: Record<string, unknown>,
): NpcDailyMetricsWorkerCountry {
  const monthsPassed = Math.max(0, getMonthsDifference(previousDate, date));
  const lowSectorCount = countLowSatisfactionSectors(country, metadata);
  const keterbukaanScore = calculateKeterbukaanScore(country);
  return {
    slug: normalizeSlug(country.country_slug),
    months_passed: monthsPassed,
    low_sector_count: lowSectorCount,
    satisfaction: Number(country.kepuasan ?? 50),
    sector_deficit_month_counter: Math.max(
      0,
      Number(country.sector_deficit_month_counter) || 0,
    ),
    sector_deficit_kepuasan_penalty: Math.max(
      0,
      Number(country.sector_deficit_kepuasan_penalty) || 0,
    ),
    openness_score: keterbukaanScore,
    president_rating: Number(country.presidentRating ?? 50),
    rating_month_counter: Number(country.rating_month_counter) || 0,
    last_rating_threshold: Number(country.last_rating_threshold) || 1.0,
    rating_bonus_multiplier: applyKementerianKebudayaanDecayMultiplierBonus(1, country),
    kesejahteraan: Number(country.kesejahteraan ?? 50),
    kesejahteraan_decay: Number(country.kesejahteraan_decay) || 0,
    kesejahteraan_month_counter: Number(country.kesejahteraan_month_counter) || 0,
    last_kesejahteraan_threshold: Number(country.last_kesejahteraan_threshold) || 12,
  };
}

function prepareCountryDay(
  country: CountryRecord,
  date: string,
  previousDate: string,
  metadata: Record<string, any>,
  materialUpdates: Record<string, unknown>,
): PreparedCountryDay {
  const countryName = String(
    country.name_id || country.nama_negara || country.country || country.country_name || ""
  );
  const withProduction = Object.keys(materialUpdates).length > 0
    ? { ...country, ...materialUpdates }
    : country;

  const populationMetrics = calculateDailyPopulationChange(
    withProduction,
    countryName,
    metadata,
    previousDate
  );
  const withPopulation: CountryRecord = {
    ...withProduction,
    ...updateDailyPopulation(
      withProduction,
      populationMetrics,
      countryName,
      metadata,
      date
    ),
  };

  return {
    countryName,
    withPopulation,
    netDailyChange: populationMetrics.netDailyChange,
  };
}

function finishCountryDay(
  prepared: PreparedCountryDay,
  metrics: Record<string, number>,
  date: string,
  metadata: Record<string, unknown>,
): CountryRecord {
  const withSatisfaction: CountryRecord = {
    ...prepared.withPopulation,
    kepuasan: metrics.kepuasan,
    sector_deficit_month_counter: metrics.sector_deficit_month_counter,
    sector_deficit_kepuasan_penalty: metrics.sector_deficit_kepuasan_penalty,
  };
  const currentTreasury = roundNeo(withSatisfaction.anggaran);
  const dailyNetBalance = calculateNetBalanceWithEconomicEmbargo(
    withSatisfaction,
    prepared.countryName,
  );
  const withSimulation: CountryRecord = {
    ...withSatisfaction,
    presidentRating: metrics.presidentRating,
    rating_month_counter: metrics.rating_month_counter,
    last_rating_threshold: metrics.last_rating_threshold,
    kesejahteraan: metrics.kesejahteraan,
    kesejahteraan_bonus: Number(prepared.withPopulation.kesejahteraan_bonus) || 0,
    kesejahteraan_decay: metrics.kesejahteraan_decay,
    kesejahteraan_month_counter: metrics.kesejahteraan_month_counter,
    last_kesejahteraan_threshold: metrics.last_kesejahteraan_threshold,
    anggaran: currentTreasury,
  };

  // Eksekusi Otak AI Negara NPC (9 Indikator & Pembangunan Sektor)
  const brainExecution = runNpcCountryBrain(withSimulation, metadata, date);
  const updatedNpcCountry = brainExecution.updatedCountry as CountryRecord;
  updatedNpcCountry.anggaran = roundNeo(
    (Number(updatedNpcCountry.anggaran) || 0) + roundNeo(dailyNetBalance),
  );

  // Evaluasi dan Kontrol Demografi Cerdas oleh AI (Pajak, Harga, Sistem Ekonomi, Subsidi)
  // Memastikan laju pertumbuhan tidak boleh minus, menjaga rentang minimal +1 s/d +500 jiwa/hari
  const currentNetGrowth = Number(
    updatedNpcCountry.laju_pertumbuhan ?? prepared.netDailyChange ?? 0,
  );
  const currentPop = Math.max(0, Number(updatedNpcCountry.jumlah_penduduk) || 10_000_000);
  evaluateAndControlDemographics(updatedNpcCountry, currentNetGrowth, currentPop);

  return updatedNpcCountry;
}

function yieldToBrowser(): Promise<void> {
  return new Promise(resolve => {
    window.setTimeout(resolve, 0);
  });
}

async function yieldUntilMapPanEnds(generation: number): Promise<boolean> {
  while (
    generation === simulationGeneration &&
    (window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active
  ) {
    await new Promise<void>(resolve => {
      const onPanEnded = () => {
        window.clearTimeout(timeoutId);
        resolve();
      };
      const timeoutId = window.setTimeout(() => {
        window.removeEventListener("neosantara:map-pan-ended", onPanEnded);
        resolve();
      }, 100);
      window.addEventListener("neosantara:map-pan-ended", onPanEnded, { once: true });
    });
  }
  await yieldToBrowser();
  return generation === simulationGeneration;
}

async function persistNpcSimulation(
  playerCountrySlug: string,
  currentDate: string,
  sourceCountries: CountryRecord[],
  metadata: Record<string, any>
): Promise<void> {
  currentNpcSimulationPlayerSlug = normalizeSlug(playerCountrySlug);
  const generation = simulationGeneration;
  const previousState = activeNpcSimulationState?.playerCountrySlug === playerCountrySlug
    ? activeNpcSimulationState
    : null;
  const state: NpcSimulationState = previousState ?? {
    version: 1,
    playerCountrySlug,
    lastSimulatedDate: currentDate,
    countries: {},
  };

  if (!previousState) {
    for (const country of sourceCountries) {
      const slug = normalizeSlug(country.country_slug);
      if (!slug || slug === playerCountrySlug) continue;
      state.countries[slug] = getMutableCountryState(
        initializeNpcCountryMetrics(country, metadata),
      );
    }
    applyPendingNpcCountryStateUpdates(state);
    activeNpcSimulationState = state;
    window.dispatchEvent(new CustomEvent(NPC_COUNTRY_SIMULATION_UPDATED_EVENT));
    return;
  }
  // Jika permainan sedang dijeda (paused), AI tidak boleh melakukan aktivitas/simulasi pertambahan hari
  const isGlobalPaused = typeof window !== "undefined" && Boolean((window as any).neosantara_is_paused);
  if (isGlobalPaused) return;

  if (currentDate < state.lastSimulatedDate) return;
  if (
    currentDate === state.lastSimulatedDate &&
    sourceCountries.every(country => {
      const slug = normalizeSlug(country.country_slug);
      return !slug || slug === playerCountrySlug ||
        state.countries[slug]?.npc_country_metrics_initialized === true;
    })
  ) {
    return;
  }

  const initialCountryStates = new Map(Object.entries(state.countries));
  const simulatedCountries = new Map<string, CountryRecord>();
  let preparationStartedAt = performance.now();
  const annexedCountries =
    (window as Window & { neosantara_annexed_countries?: Record<string, unknown> })
      .neosantara_annexed_countries || {};
  for (const baseline of sourceCountries) {
    const slug = normalizeSlug(baseline.country_slug);
    if (!slug || slug === playerCountrySlug) continue;
    const countryName = normalizeSlug(
      baseline.name_id || baseline.nama_negara || baseline.country || baseline.country_name
    );
    const countryIso = normalizeSlug(baseline.iso);
    if (
      annexedCountries[slug] ||
      annexedCountries[countryName] ||
      annexedCountries[countryName.replace(/[^a-z0-9]/g, "")] ||
      (countryIso && (annexedCountries[countryIso] || annexedCountries[`iso_${countryIso}`]))
    ) {
      continue;
    }

    simulatedCountries.set(slug, initializeNpcCountryMetrics({
      ...baseline,
      ...(state.countries[slug] || {}),
      religion: baseline.religion,
    }, metadata));
    if (performance.now() - preparationStartedAt >= 2) {
      if (!(await yieldUntilMapPanEnds(generation))) return;
      preparationStartedAt = performance.now();
    }
  }

  let simulationDate = state.lastSimulatedDate;
  while (simulationDate < currentDate) {
    const previousDate = simulationDate;
    simulationDate = nextDate(simulationDate);
    const countriesForDay = Array.from(simulatedCountries.values());
    const resourceRules: Record<string, Record<string, NpcMaterialWorkerRules>> = {};
    let sliceStartedAt = performance.now();
    for (const country of countriesForDay) {
      resourceRules[normalizeSlug(country.country_slug)] = getNpcMaterialRules(country, metadata);
      if (performance.now() - sliceStartedAt >= 2) {
        if (!(await yieldUntilMapPanEnds(generation))) return;
        sliceStartedAt = performance.now();
      }
    }
    if (!(await yieldUntilMapPanEnds(generation))) return;
    const materialResults = await simulateNpcMaterialsInRust({
      current_date: simulationDate,
      fallback_date: previousDate,
      metadata,
      countries: countriesForDay,
      resource_rules: resourceRules,
    });
    const materialUpdatesBySlug = new Map(
      materialResults.map(result => [normalizeSlug(result.slug), result.updates]),
    );

    if (!(await yieldUntilMapPanEnds(generation))) return;
    const dailyMetricsInputs: NpcDailyMetricsWorkerCountry[] = [];
    sliceStartedAt = performance.now();
    for (const country of simulatedCountries.values()) {
      dailyMetricsInputs.push(createDailyMetricsInput(country, simulationDate, previousDate, metadata));
      if (performance.now() - sliceStartedAt >= 2) {
        if (!(await yieldUntilMapPanEnds(generation))) return;
        sliceStartedAt = performance.now();
      }
    }
    if (!(await yieldUntilMapPanEnds(generation))) return;
    const dailyMetricsResults = await advanceNpcDailyMetricsInRust(dailyMetricsInputs);
    const dailyMetricsBySlug = new Map(
      dailyMetricsResults.map(result => [normalizeSlug(result.slug), result.updates]),
    );
    if (
      dailyMetricsBySlug.size !== simulatedCountries.size ||
      Array.from(simulatedCountries.keys()).some(slug => !dailyMetricsBySlug.has(slug))
    ) {
      throw new Error("Rust NPC worker returned an incomplete daily metrics batch.");
    }

    sliceStartedAt = performance.now();
    for (const [slug, country] of simulatedCountries) {
      if (generation !== simulationGeneration) return;
      if ((window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active) {
        if (!(await yieldUntilMapPanEnds(generation))) return;
        if (generation !== simulationGeneration) return;
        sliceStartedAt = performance.now();
      }
      const metrics = dailyMetricsBySlug.get(slug);
      if (!metrics) {
        throw new Error(`Rust NPC worker omitted daily metrics for ${slug}.`);
      }
      const prepared = prepareCountryDay(
        country,
        simulationDate,
        previousDate,
        metadata,
        materialUpdatesBySlug.get(slug) || {},
      );
      simulatedCountries.set(
        slug,
        finishCountryDay(prepared, metrics, simulationDate, metadata),
      );

      if (performance.now() - sliceStartedAt >= 2) {
        if (!(await yieldUntilMapPanEnds(generation))) return;
        sliceStartedAt = performance.now();
      }
    }
    if (!(await yieldUntilMapPanEnds(generation))) return;
  }

  for (const [slug, country] of simulatedCountries) {
    const simulatedState = getMutableCountryState(country);
    const concurrentUpdates = getConcurrentCountryStateUpdates(
      initialCountryStates.get(slug),
      state.countries[slug],
    );
    state.countries[slug] = { ...simulatedState, ...concurrentUpdates };
  }
  if (!(await yieldUntilMapPanEnds(generation))) return;
  state.lastSimulatedDate = currentDate;
  if (generation !== simulationGeneration) return;
  activeNpcSimulationState = state;
  window.dispatchEvent(new CustomEvent(NPC_COUNTRY_SIMULATION_UPDATED_EVENT));
}

function applyCountrySimulationState<T extends Record<string, any>>(
  country: T,
  state: NpcSimulationState | null
): T {
  if (!state) return country;

  const slug = normalizeSlug(country.country_slug);
  if (!slug || slug === state.playerCountrySlug) return country;
  const countryState = state.countries[slug];
  if (!countryState) return country;

  return {
    ...country,
    ...countryState,
    religion: country.religion,
  };
}

export function applyNpcCountrySimulationStates<T extends Record<string, any>>(
  countries: readonly T[]
): T[] {
  const result = countries.map(country => applyCountrySimulationState(country, activeNpcSimulationState));
  return result;
}

export function applyNpcCountrySimulationState<T extends Record<string, any>>(country: T): T {
  return applyNpcCountrySimulationStates([country])[0] ?? country;
}

export function useNpcCountrySimulation(
  currentDate: Date | string | null | undefined,
  playerCountrySlug: unknown,
  metadata: Record<string, any>,
  isPaused: boolean = false
): void {
  const [countries, setCountries] = useState<CountryRecord[]>([]);
  const [loadedForPlayerSlug, setLoadedForPlayerSlug] = useState("");
  const normalizedPlayerSlug = normalizeSlug(playerCountrySlug);
  currentNpcSimulationPlayerSlug = normalizedPlayerSlug;
  const currentDateString = currentDate ? toDateString(currentDate) : null;

  useEffect(() => {
    if (!normalizedPlayerSlug) {
      setCountries([]);
      setLoadedForPlayerSlug("");
      return;
    }

    if (loadedForPlayerSlug === normalizedPlayerSlug && countries.length > 0) {
      return;
    }

    let isCurrent = true;
    let idleCallbackId: number | null = null;
    let timeoutId: number | null = null;
    const loadCountries = () => {
      void fetchAllCountriesData()
      .then(data => {
        if (!Array.isArray(data)) {
          throw new Error("Data negara NPC dari API bukan berupa daftar.");
        }
        if (isCurrent) {
          setCountries(data);
          setLoadedForPlayerSlug(normalizedPlayerSlug);
        }
      })
      .catch(error => {
        console.error("NPC simulation could not load country data:", error);
      });
    };
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (idleWindow.requestIdleCallback) {
      idleCallbackId = idleWindow.requestIdleCallback(() => {
        idleCallbackId = null;
        loadCountries();
      }, { timeout: 2000 });
    } else {
      timeoutId = window.setTimeout(() => {
        timeoutId = null;
        loadCountries();
      }, 250);
    }

    return () => {
      isCurrent = false;
      if (idleCallbackId !== null) idleWindow.cancelIdleCallback?.(idleCallbackId);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [normalizedPlayerSlug, loadedForPlayerSlug, countries.length]);

  useEffect(() => {
    // Saat paused, inisialisasi state awal tetap diperlukan, tetapi simulasi AI tidak dijalankan.
    const isGamePaused = isPaused || (typeof window !== "undefined" && Boolean((window as any).neosantara_is_paused));
    if (isGamePaused && activeNpcSimulationState?.playerCountrySlug === normalizedPlayerSlug) {
      if (pendingSimulationTimer !== null && typeof window !== "undefined") {
        window.clearTimeout(pendingSimulationTimer);
        pendingSimulationTimer = null;
      }
      pendingSimulationJob = null;
      return;
    }

    if (
      typeof window === "undefined" ||
      !normalizedPlayerSlug ||
      loadedForPlayerSlug !== normalizedPlayerSlug ||
      !currentDateString ||
      countries.length === 0 ||
      Object.keys(metadata).length === 0
    ) {
      return;
    }

    pendingSimulationJob = {
      playerCountrySlug: normalizedPlayerSlug,
      currentDate: currentDateString,
      countries,
      metadata,
    };
    if (pendingSimulationTimer !== null) window.clearTimeout(pendingSimulationTimer);
    pendingSimulationTimer = null;

    const triggerFlush = () => {
      pendingSimulationTimer = null;
      if ((window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active) {
        window.addEventListener("neosantara:map-pan-ended", triggerFlush, { once: true });
        return;
      }
      void flushNpcCountrySimulation().catch(error => {
        console.error("Failed to run the NPC simulation:", error);
      });
    };

    if ((window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active) {
      window.addEventListener("neosantara:map-pan-ended", triggerFlush, { once: true });
      return () => {
        window.removeEventListener("neosantara:map-pan-ended", triggerFlush);
      };
    }

    triggerFlush();
  }, [normalizedPlayerSlug, loadedForPlayerSlug, currentDateString, countries, metadata, isPaused]);
}

export async function flushNpcCountrySimulation(): Promise<void> {
  if (pendingSimulationTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(pendingSimulationTimer);
    pendingSimulationTimer = null;
  }
  const job = pendingSimulationJob;
  pendingSimulationJob = null;
  let jobPromise = simulationQueue;
  if (job) {
    jobPromise = simulationQueue
      .catch(error => {
        console.error("The previous NPC simulation failed:", error);
      })
      .then(() => persistNpcSimulation(
        job.playerCountrySlug,
        job.currentDate,
        job.countries,
        job.metadata
      ));
    simulationQueue = jobPromise;
  }
  await jobPromise;
}
