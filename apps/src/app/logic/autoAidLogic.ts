import { AUTO_AID_CONFIG, type AutoAidType } from "./aidConfig.ts";

export type AutoAidSituation = "disaster" | "pandemic" | "economicCrisis" | "war";

export interface AutoAidDonor {
  slug: string;
  name: string;
  hasEmbassy: boolean;
  relation: number;
  embargoWithPlayer: boolean;
  economicCrisis: boolean;
  budget: number;
}

export interface AutoAidPlan {
  id: string;
  countrySlug: string;
  year: number;
  scheduledDate: string;
  reason: AutoAidSituation | "yearly";
  status: "pending" | "sent" | "cancelled";
}

export interface AutoAidHistory {
  id: string;
  countrySlug: string;
  date: string;
  year: number;
  month: string;
  type: AutoAidType;
  amount: number;
}

export interface AutoAidScheduleState {
  version: 1;
  year: number;
  plans: Record<string, AutoAidPlan>;
  rolledSituations: Record<string, "miss" | string>;
  history: AutoAidHistory[];
  lastAidDateByCountry: Record<string, string>;
  warActive?: boolean;
}

export interface AutoAidNeed {
  food: boolean;
  medical: boolean;
  energy: boolean;
}

export interface AutoAidOffer {
  type: AutoAidType;
  amount: number;
}

export interface AutoAidSituationInput {
  id: string;
  type: AutoAidSituation;
}

export function createEmptyAutoAidState(year: number): AutoAidScheduleState {
  return {
    version: 1,
    year,
    plans: {},
    rolledSituations: {},
    history: [],
    lastAidDateByCountry: {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAutoAidPlan(value: unknown): value is AutoAidPlan {
  if (!isRecord(value)) return false;
  return typeof value.id === "string" &&
    typeof value.countrySlug === "string" &&
    typeof value.year === "number" &&
    typeof value.scheduledDate === "string" &&
    (value.reason === "disaster" || value.reason === "pandemic" ||
      value.reason === "economicCrisis" || value.reason === "war" || value.reason === "yearly") &&
    (value.status === "pending" || value.status === "sent" || value.status === "cancelled");
}

export function parseAutoAidScheduleState(
  value: unknown,
  fallbackYear: number,
): AutoAidScheduleState {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.plans) ||
      !isRecord(value.rolledSituations) || !Array.isArray(value.history) ||
      !isRecord(value.lastAidDateByCountry)) {
    return createEmptyAutoAidState(fallbackYear);
  }
  const plans = Object.fromEntries(
    Object.entries(value.plans).filter((entry): entry is [string, AutoAidPlan] => isAutoAidPlan(entry[1])),
  );
  const rolledSituations = Object.fromEntries(
    Object.entries(value.rolledSituations).filter((entry): entry is [string, string] =>
      entry[1] === "miss" || typeof entry[1] === "string"
    ),
  );
  const history = value.history.filter((entry): entry is AutoAidHistory => {
    if (!isRecord(entry)) return false;
    return typeof entry.id === "string" &&
      typeof entry.countrySlug === "string" &&
      typeof entry.date === "string" &&
      typeof entry.year === "number" &&
      typeof entry.month === "string" &&
      (entry.type === "economic" || entry.type === "food" || entry.type === "medical" ||
        entry.type === "military" || entry.type === "energy") &&
      typeof entry.amount === "number" && Number.isFinite(entry.amount);
  });
  const lastAidDateByCountry = Object.fromEntries(
    Object.entries(value.lastAidDateByCountry).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
  return {
    version: 1,
    year: typeof value.year === "number" ? value.year : fallbackYear,
    plans,
    rolledSituations,
    history,
    lastAidDateByCountry,
    ...(typeof value.warActive === "boolean" ? { warActive: value.warActive } : {}),
  };
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

export function seededRandom(seed: string): () => number {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function formatDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function parseDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function addDays(date: string, days: number): string {
  const result = parseDate(date);
  result.setUTCDate(result.getUTCDate() + days);
  return formatDate(result);
}

function dayOfYear(date: Date): number {
  return Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) -
    Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000);
}

function dateForWeightedDay(
  year: number,
  dateFrom: string,
  random: () => number,
): string | null {
  if (dateFrom > `${year}-12-31`) return null;
  const monthRanges: Array<{ month: number; firstDay: number; lastDay: number; weight: number }> = [];
  let totalWeight = 0;
  const start = parseDate(dateFrom);
  for (let month = 1; month <= 12; month += 1) {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const firstEligibleDay = year === start.getUTCFullYear() && month === start.getUTCMonth() + 1
      ? start.getUTCDate()
      : year === start.getUTCFullYear() && month < start.getUTCMonth() + 1
        ? lastDay + 1
        : 1;
    if (firstEligibleDay > lastDay) continue;
    const monthWeight = AUTO_AID_CONFIG.monthlyWeights[month as keyof typeof AUTO_AID_CONFIG.monthlyWeights];
    if (monthWeight <= 0) continue;
    monthRanges.push({ month, firstDay: firstEligibleDay, lastDay, weight: monthWeight });
    totalWeight += monthWeight;
  }
  if (totalWeight <= 0) return null;

  let monthRoll = random() * totalWeight;
  const selected = monthRanges.find(range => {
    monthRoll -= range.weight;
    return monthRoll < 0;
  }) || monthRanges[monthRanges.length - 1];
  const dayCount = selected.lastDay - selected.firstDay + 1;
  const day = selected.firstDay + Math.floor(random() * dayCount);
  return `${year}-${String(selected.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function deterministicPlanId(seed: string): string {
  return `auto-aid-${hashSeed(seed).toString(36)}`;
}

export function ensureAnnualAidPlans(
  inputState: AutoAidScheduleState,
  donors: readonly AutoAidDonor[],
  date: string,
  gameStartDate: string,
  seedSalt: string,
): AutoAidScheduleState {
  const year = parseDate(date).getUTCFullYear();
  const state: AutoAidScheduleState = {
    ...inputState,
    version: 1,
    year,
    plans: { ...inputState.plans },
    rolledSituations: { ...inputState.rolledSituations },
    history: [...inputState.history],
    lastAidDateByCountry: { ...inputState.lastAidDateByCountry },
  };
  const yearStart = `${year}-01-01`;
  const graceEnd = addDays(gameStartDate || yearStart, 30);
  const scheduleFrom = [yearStart, date, graceEnd].sort().pop() || date;
  for (const donor of donors) {
    const planKey = `yearly:${year}:${donor.slug}`;
    if (
      Object.prototype.hasOwnProperty.call(state.plans, planKey) ||
      Object.prototype.hasOwnProperty.call(state.rolledSituations, planKey)
    ) continue;
    const random = seededRandom(`${seedSalt}:${year}:${donor.slug}:yearly`);
    const chance = donor.hasEmbassy
      ? AUTO_AID_CONFIG.yearlyChance.withEmbassy
      : AUTO_AID_CONFIG.yearlyChance.withoutEmbassy;
    if (random() * 100 >= chance) {
      state.rolledSituations[planKey] = "miss";
      continue;
    }
    const scheduledDate = dateForWeightedDay(year, scheduleFrom, random);
    if (!scheduledDate) {
      state.rolledSituations[planKey] = "miss";
      continue;
    }
    const plan: AutoAidPlan = {
      id: deterministicPlanId(`${seedSalt}:${year}:${donor.slug}:yearly`),
      countrySlug: donor.slug,
      year,
      scheduledDate,
      reason: "yearly",
      status: "pending",
    };
    state.plans[planKey] = plan;
    state.rolledSituations[planKey] = plan.id;
  }
  return state;
}

export function getSituationalAidChance(
  baseChance: number,
  situation: AutoAidSituation,
): number {
  const multiplier = AUTO_AID_CONFIG.situationalBoost[situation];
  return Math.min(AUTO_AID_CONFIG.situationalChanceCap, baseChance * multiplier);
}

export function ensureSituationalAidPlans(
  inputState: AutoAidScheduleState,
  donors: readonly AutoAidDonor[],
  situations: readonly AutoAidSituationInput[],
  date: string,
  seedSalt: string,
): AutoAidScheduleState {
  const state: AutoAidScheduleState = {
    ...inputState,
    plans: { ...inputState.plans },
    rolledSituations: { ...inputState.rolledSituations },
  };
  const year = parseDate(date).getUTCFullYear();

  for (const situation of situations) {
    for (const donor of donors) {
      if (!donor.hasEmbassy || donor.relation < AUTO_AID_CONFIG.minRelation ||
          donor.embargoWithPlayer || donor.economicCrisis) continue;
      const rollKey = `${year}:${situation.id}:${donor.slug}`;
      if (Object.prototype.hasOwnProperty.call(state.rolledSituations, rollKey)) continue;
      const baseChance = AUTO_AID_CONFIG.yearlyChance.withEmbassy;
      const chance = getSituationalAidChance(baseChance, situation.type);
      const seed = `${seedSalt}:${year}:${donor.slug}:situation:${situation.id}`;
      if (seededRandom(seed)() * 100 >= chance) {
        state.rolledSituations[rollKey] = "miss";
        continue;
      }
      const plan: AutoAidPlan = {
        id: deterministicPlanId(seed),
        countrySlug: donor.slug,
        year,
        scheduledDate: date,
        reason: situation.type,
        status: "pending",
      };
      state.plans[`situation:${rollKey}`] = plan;
      state.rolledSituations[rollKey] = plan.id;
    }
  }
  return state;
}

export function isAutoAidDonorEligible(donor: AutoAidDonor): boolean {
  return donor.relation >= AUTO_AID_CONFIG.minRelation &&
    !(AUTO_AID_CONFIG.blockedIf.embargoWithPlayer && donor.embargoWithPlayer) &&
    !(AUTO_AID_CONFIG.blockedIf.economicCrisisInSender && donor.economicCrisis);
}

export function isAutoAidCoolingDown(
  state: AutoAidScheduleState,
  countrySlug: string,
  date: string,
): boolean {
  const lastDate = state.lastAidDateByCountry[countrySlug];
  if (!lastDate) return false;
  return (parseDate(date).getTime() - parseDate(lastDate).getTime()) / 86400000 <
    AUTO_AID_CONFIG.perCountryCooldownDays;
}

export function hasAutoAidQuota(
  state: AutoAidScheduleState,
  date: string,
): boolean {
  const year = parseDate(date).getUTCFullYear();
  const month = date.slice(0, 7);
  const monthlyCount = state.history.filter(entry => entry.month === month).length;
  const yearlyCount = state.history.filter(entry => entry.year === year).length;
  return monthlyCount < AUTO_AID_CONFIG.maxAidPerMonth &&
    yearlyCount < AUTO_AID_CONFIG.maxAidPerYear;
}

function amountForRelation(available: number, relation: number): number {
  const band = AUTO_AID_CONFIG.amountByRelation.relationBands.find(item =>
    relation >= item.minimumRelation && relation <= item.maximumRelation
  );
  if (!band || available < AUTO_AID_CONFIG.amountByRelation.minimum) return 0;
  const desired = Math.min(
    AUTO_AID_CONFIG.amountByRelation.maximum,
    Math.max(AUTO_AID_CONFIG.amountByRelation.minimum, Math.floor(available * band.fraction)),
  );
  return Math.min(available, desired);
}

export function createAutoAidOffer(
  donor: AutoAidDonor,
  needs: AutoAidNeed,
  planId: string,
  playerAtWar: boolean,
): AutoAidOffer | null {
  const availableBudget = Math.max(0, donor.budget);
  if (availableBudget < AUTO_AID_CONFIG.amountByRelation.minimum) return null;

  const random = seededRandom(planId);
  const candidates: Array<{ type: AutoAidType; weight: number }> = [];
  for (const type of ["economic", "food", "medical", "energy"] as const) {
    const needBoost = type === "food" ? (needs.food ? 2 : 1)
      : type === "medical" ? (needs.medical ? 2 : 1)
        : type === "energy" ? (needs.energy ? 2 : 1)
          : 1;
    candidates.push({ type, weight: AUTO_AID_CONFIG.aidTypes[type] * needBoost });
  }
  if (playerAtWar && donor.relation >= AUTO_AID_CONFIG.militaryAidMinimumRelation) {
    candidates.push({ type: "military", weight: AUTO_AID_CONFIG.aidTypes.military });
  }

  const totalWeight = candidates.reduce((total, item) => total + item.weight, 0);
  let typeRoll = random() * totalWeight;
  const selected = candidates.find(item => {
    typeRoll -= item.weight;
    return typeRoll < 0;
  }) || candidates[candidates.length - 1];
  const amount = amountForRelation(availableBudget, donor.relation);
  if (amount < AUTO_AID_CONFIG.amountByRelation.minimum) return null;
  return { type: selected.type, amount };
}

export function deferAutoAidPlan(
  state: AutoAidScheduleState,
  plan: AutoAidPlan,
  date: string,
): AutoAidScheduleState {
  const key = Object.keys(state.plans).find(id => state.plans[id].id === plan.id);
  if (!key) return state;
  return {
    ...state,
    plans: {
      ...state.plans,
      [key]: { ...plan, scheduledDate: addDays(date, 1) },
    },
  };
}

export function markAutoAidPlanCancelled(
  state: AutoAidScheduleState,
  plan: AutoAidPlan,
): AutoAidScheduleState {
  const key = Object.keys(state.plans).find(id => state.plans[id].id === plan.id);
  if (!key) return state;
  return {
    ...state,
    plans: { ...state.plans, [key]: { ...plan, status: "cancelled" } },
  };
}

export function markAutoAidPlanSent(
  state: AutoAidScheduleState,
  plan: AutoAidPlan,
  date: string,
  offer: AutoAidOffer,
): AutoAidScheduleState {
  const key = Object.keys(state.plans).find(id => state.plans[id].id === plan.id);
  if (!key || state.plans[key].status !== "pending") return state;
  const parsedDate = parseDate(date);
  return {
    ...state,
    plans: { ...state.plans, [key]: { ...plan, status: "sent" } },
    history: [
      ...state.history,
      {
        id: plan.id,
        countrySlug: plan.countrySlug,
        date,
        year: parsedDate.getUTCFullYear(),
        month: date.slice(0, 7),
        type: offer.type,
        amount: offer.amount,
      },
    ],
    lastAidDateByCountry: { ...state.lastAidDateByCountry, [plan.countrySlug]: date },
  };
}

export function listDueAutoAidPlans(
  state: AutoAidScheduleState,
  date: string,
): AutoAidPlan[] {
  return Object.values(state.plans)
    .filter(plan => plan.status === "pending" && plan.scheduledDate <= date)
    .sort((left, right) =>
      Number(left.reason === "yearly") - Number(right.reason === "yearly") ||
      left.scheduledDate.localeCompare(right.scheduledDate) ||
      left.id.localeCompare(right.id)
    );
}

export function countActiveAutoAidDeliveries(
  deliveries: readonly unknown[],
  receivedIds: readonly string[] = [],
): number {
  const received = new Set(receivedIds);
  return deliveries.filter(delivery => {
    if (!isRecord(delivery) || delivery.automaticAid !== true || typeof delivery.id !== "string") {
      return false;
    }
    return !received.has(delivery.id);
  }).length;
}

export function getAidReasonKey(reason: AutoAidPlan["reason"]): string {
  const reasonKeys: Record<AutoAidPlan["reason"], string> = {
    disaster: "disaster",
    pandemic: "pandemic",
    economicCrisis: "economicCrisis",
    war: "war",
    yearly: "yearly",
  };
  return `side_inbox.dynamicNotifications.autoAidDelivery.reasons.${reasonKeys[reason]}`;
}

export function getAidTypeKey(type: AutoAidType): string {
  return `side_inbox.dynamicNotifications.autoAidDelivery.types.${type}`;
}

export function nextAutoAidRetryDate(date: string): string {
  return addDays(date, 1);
}

export function dateDayOfYear(date: string): number {
  return dayOfYear(parseDate(date));
}
