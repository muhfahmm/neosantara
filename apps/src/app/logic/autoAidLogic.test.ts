import assert from "node:assert/strict";
import test from "node:test";
import { AUTO_AID_CONFIG } from "./aidConfig.ts";
import {
  createAutoAidOffer,
  createEmptyAutoAidState,
  ensureAnnualAidPlans,
  getSituationalAidChance,
  countActiveAutoAidDeliveries,
  deferAutoAidPlan,
  hasAutoAidQuota,
  isAutoAidCoolingDown,
  isAutoAidDonorEligible,
  listDueAutoAidPlans,
  markAutoAidPlanSent,
  parseAutoAidScheduleState,
  seededRandom,
  type AutoAidDonor,
} from "./autoAidLogic.ts";

function createDonor(slug: string, hasEmbassy: boolean): AutoAidDonor {
  return {
    slug,
    name: slug,
    hasEmbassy,
    relation: 60,
    embargoWithPlayer: false,
    economicCrisis: false,
    budget: 1_000_000,
  };
}

test("annual aid rates follow embassy and non-embassy probabilities over ten years", () => {
  const donors = [
    ...Array.from({ length: 400 }, (_, index) => createDonor(`embassy-${index}`, true)),
    ...Array.from({ length: 400 }, (_, index) => createDonor(`no-embassy-${index}`, false)),
  ];
  let embassyHits = 0;
  let nonEmbassyHits = 0;
  const samples = 10;
  for (let yearIndex = 0; yearIndex < samples; yearIndex += 1) {
    const year = 2030 + yearIndex;
    const state = ensureAnnualAidPlans(
      createEmptyAutoAidState(year),
      donors,
      `${year}-01-01`,
      "2030-01-01",
      "prop-test",
    );
    embassyHits += Object.values(state.plans).filter(plan =>
      plan.year === year && plan.countrySlug.startsWith("embassy-")
    ).length;
    nonEmbassyHits += Object.values(state.plans).filter(plan =>
      plan.year === year && plan.countrySlug.startsWith("no-embassy-")
    ).length;
  }

  const embassyRate = embassyHits / (400 * samples) * 100;
  const nonEmbassyRate = nonEmbassyHits / (400 * samples) * 100;
  assert.ok(Math.abs(embassyRate - 30) <= 5, `embassy rate was ${embassyRate}%`);
  assert.ok(Math.abs(nonEmbassyRate - 15) <= 5, `non-embassy rate was ${nonEmbassyRate}%`);
});

test("annual schedules are deterministic, avoid the grace period, and respect weighted months", () => {
  const donors = Array.from({ length: 600 }, (_, index) => createDonor(`country-${index}`, true));
  const first = ensureAnnualAidPlans(createEmptyAutoAidState(2024), donors, "2024-01-01", "2024-01-01", "same-seed");
  const second = ensureAnnualAidPlans(createEmptyAutoAidState(2024), donors, "2024-01-01", "2024-01-01", "same-seed");
  assert.deepEqual(first.plans, second.plans);
  assert.deepEqual(
    ensureAnnualAidPlans(first, donors, "2024-01-02", "2024-01-01", "same-seed"),
    first,
  );
  const plans = Object.values(first.plans);
  assert.ok(plans.every(plan => plan.scheduledDate >= "2024-01-31"));
  assert.ok(plans.some(plan => plan.scheduledDate.startsWith("2024-02-")));
  const monthCounts = new Map<number, number>();
  for (const plan of plans) {
    const month = Number(plan.scheduledDate.slice(5, 7));
    monthCounts.set(month, (monthCounts.get(month) || 0) + 1);
  }
  assert.ok(Array.from({ length: 12 }, (_, index) => monthCounts.get(index + 1) || 0)
    .every(count => count >= 5 && count <= 30));
  assert.ok(plans.every(plan => {
    const date = new Date(`${plan.scheduledDate}T00:00:00.000Z`);
    return date.getUTCDate() <= new Date(Date.UTC(2024, date.getUTCMonth() + 1, 0)).getUTCDate();
  }));
  assert.ok(plans.every(plan => dateDayOfYearForTest(plan.scheduledDate) >= 30));

  const lateStart = ensureAnnualAidPlans(
    createEmptyAutoAidState(2024),
    donors,
    "2024-12-15",
    "2024-12-15",
    "late-start",
  );
  assert.ok(Object.values(lateStart.plans).every(plan => plan.scheduledDate >= "2025-01-14"));
  const afterGrace = ensureAnnualAidPlans(
    lateStart,
    donors,
    "2025-01-14",
    "2024-12-15",
    "late-start",
  );
  assert.ok(Object.values(afterGrace.plans).every(plan => plan.scheduledDate >= "2025-01-14"));
});

function dateDayOfYearForTest(date: string): number {
  const value = new Date(`${date}T00:00:00.000Z`);
  return Math.floor((value.getTime() - Date.UTC(value.getUTCFullYear(), 0, 1)) / 86400000);
}

test("embargo, poor relations, sender crises, cooldown, and global quotas gate aid", () => {
  const donor = createDonor("donor", true);
  assert.equal(isAutoAidDonorEligible(donor), true);
  assert.equal(isAutoAidDonorEligible({ ...donor, embargoWithPlayer: true }), false);
  assert.equal(isAutoAidDonorEligible({ ...donor, economicCrisis: true }), false);
  assert.equal(isAutoAidDonorEligible({ ...donor, relation: AUTO_AID_CONFIG.minRelation - 1 }), false);

  const state = createEmptyAutoAidState(2030);
  const plan = {
    id: "once",
    countrySlug: donor.slug,
    year: 2030,
    scheduledDate: "2030-01-01",
    reason: "yearly" as const,
    status: "pending" as const,
  };
  state.plans["yearly:2030:donor"] = plan;
  const sent = markAutoAidPlanSent(state, plan, "2030-01-01", { type: "economic", amount: 5000 });
  assert.equal(sent.history.length, 1);
  assert.equal(markAutoAidPlanSent(sent, plan, "2030-01-01", { type: "economic", amount: 5000 }).history.length, 1);
  assert.equal(listDueAutoAidPlans(sent, "2030-01-02").length, 0);
  assert.equal(isAutoAidCoolingDown(sent, donor.slug, "2030-04-30"), true);
  assert.equal(isAutoAidCoolingDown(sent, donor.slug, "2030-05-01"), false);
  assert.equal(hasAutoAidQuota(sent, "2030-01-02"), true);
  assert.equal(parseAutoAidScheduleState(JSON.parse(JSON.stringify(sent)), 2030).history.length, 1);

  const capped = createEmptyAutoAidState(2030);
  capped.history = Array.from({ length: AUTO_AID_CONFIG.maxAidPerMonth }, (_, index) => ({
    id: `m-${index}`,
    countrySlug: `country-${index}`,
    date: "2030-06-01",
    year: 2030,
    month: "2030-06",
    type: "economic" as const,
    amount: 5000,
  }));
  assert.equal(hasAutoAidQuota(capped, "2030-06-20"), false);
  assert.equal(hasAutoAidQuota(capped, "2030-07-01"), true);
  capped.history = Array.from({ length: AUTO_AID_CONFIG.maxAidPerYear }, (_, index) => ({
    id: `y-${index}`,
    countrySlug: `country-${index}`,
    date: "2030-06-01",
    year: 2030,
    month: "2030-06",
    type: "economic" as const,
    amount: 5000,
  }));
  assert.equal(hasAutoAidQuota(capped, "2030-07-01"), false);
});

test("situational chance is multiplied but capped at sixty percent", () => {
  assert.equal(getSituationalAidChance(30, "disaster"), 60);
  assert.equal(getSituationalAidChance(30, "war"), 45);
  assert.equal(getSituationalAidChance(15, "economicCrisis"), 22.5);
});

test("automatic aid plans queue while one automatic delivery is in transit", () => {
  assert.equal(countActiveAutoAidDeliveries([]), 0);
  assert.equal(countActiveAutoAidDeliveries([
    { id: "route-1", automaticAid: true },
    { id: "manual-route", automaticAid: false },
  ]), 1);
  assert.equal(countActiveAutoAidDeliveries(
    [{ id: "route-1", automaticAid: true }],
    ["route-1"],
  ), 0);

  const state = createEmptyAutoAidState(2030);
  const queuedPlan = {
    id: "queued-plan",
    countrySlug: "queued-donor",
    year: 2030,
    scheduledDate: "2030-06-01",
    reason: "yearly" as const,
    status: "pending" as const,
  };
  state.plans["yearly:2030:queued-donor"] = queuedPlan;
  const deferred = deferAutoAidPlan(state, queuedPlan, "2030-06-01");
  assert.equal(deferred.plans["yearly:2030:queued-donor"].scheduledDate, "2030-06-02");
  assert.equal(deferred.plans["yearly:2030:queued-donor"].status, "pending");
});

test("aid offers require donor budget, obey relation eligibility, and are deterministic", () => {
  const donor = createDonor("funded", true);
  const offer = createAutoAidOffer(donor, { food: true, medical: false, energy: false }, "fixed-plan", false);
  assert.ok(offer);
  assert.ok(offer.amount >= AUTO_AID_CONFIG.amountByRelation.minimum);
  assert.ok(offer.amount <= donor.budget);
  assert.deepEqual(
    createAutoAidOffer(donor, { food: true, medical: false, energy: false }, "fixed-plan", false),
    offer,
  );
  assert.equal(
    createAutoAidOffer({ ...donor, budget: 0 }, { food: true, medical: false, energy: false }, "empty", false),
    null,
  );
  assert.equal(
    createAutoAidOffer({ ...donor, relation: 65 }, { food: false, medical: false, energy: false }, "war-plan", true)?.type === "military",
    false,
  );
  assert.equal(seededRandom("fixed")(), seededRandom("fixed")());
});
