// Compatibility module for Database Hubungan Antar Negara

export interface CountryRelation {
  id: number;
  name: string;
  relation: number;
}

export interface NonAggressionPactPeriod {
  country: string;
  partner: string;
  startDate: string;
  endDate?: string;
}

// Memory store for custom relation modifiers or custom scores per pair
// Pair key format: "country_a:country_b" (alphabetical)
const relationModifiersMap = new Map<string, number>();
const relationSourceModifiersMap = new Map<string, Map<string, number>>();
const relationSanctionModifiersMap = new Map<string, number>();
let nonAggressionPactHistory: NonAggressionPactPeriod[] = [];

// Track baseline game start date (defaulting to 1 Jan 2026 if not set)
let baselineStartYear: number = 2026;
let currentSimulationDate: Date = new Date(2026, 0, 1);

// Annual decay rate towards neutral score (50). Default: 1 point shift per year.
const YEARLY_DECAY_RATE = 1;
const NON_AGGRESSION_PACT_DECAY_INTERVAL_YEARS = 3;


/**
 * Normalizes country pair key alphabetically for consistent lookup.
 */
function getPairKey(countryA: string, countryB: string): string {
  const s1 = countryA.trim().toLowerCase();
  const s2 = countryB.trim().toLowerCase();
  return s1 < s2 ? `${s1}:${s2}` : `${s2}:${s1}`;
}

function parseSimulationDate(value: Date | string): Date {
  if (value instanceof Date) return new Date(value);
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnlyMatch) {
    return new Date(
      Number(dateOnlyMatch[1]),
      Number(dateOnlyMatch[2]) - 1,
      Number(dateOnlyMatch[3])
    );
  }
  return new Date(value);
}

function isDateWithinPactPeriod(date: Date, period: NonAggressionPactPeriod): boolean {
  const startDate = parseSimulationDate(period.startDate);
  const endDate = period.endDate ? parseSimulationDate(period.endDate) : null;
  return date >= startDate && (!endDate || date <= endDate);
}

function countNaturalDecayPoints(
  sourceCountry: string,
  targetCountry: string,
  evalDate: Date
): number {
  const source = sourceCountry.trim().toLowerCase();
  const target = targetCountry.trim().toLowerCase();
  const pactPeriods = nonAggressionPactHistory.filter(period => {
    const country = period.country.trim().toLowerCase();
    const partner = period.partner.trim().toLowerCase();
    return ((country === source && partner === target) || (country === target && partner === source)) &&
      !isNaN(parseSimulationDate(period.startDate).getTime());
  });
  let decayPoints = 0;

  for (let year = baselineStartYear + 1; year <= evalDate.getFullYear(); year += 1) {
    const annualMilestone = new Date(year, 0, 1);
    if (annualMilestone <= evalDate &&
      !pactPeriods.some(period => isDateWithinPactPeriod(annualMilestone, period))) {
      decayPoints += YEARLY_DECAY_RATE;
    }
  }

  pactPeriods.forEach(period => {
    const startDate = parseSimulationDate(period.startDate);
    const periodEndDate = period.endDate ? parseSimulationDate(period.endDate) : evalDate;
    const finalDate = periodEndDate < evalDate ? periodEndDate : evalDate;

    for (let yearsElapsed = NON_AGGRESSION_PACT_DECAY_INTERVAL_YEARS;
      yearsElapsed <= finalDate.getFullYear() - startDate.getFullYear() + 1;
      yearsElapsed += NON_AGGRESSION_PACT_DECAY_INTERVAL_YEARS) {
      const anniversary = new Date(startDate);
      anniversary.setFullYear(startDate.getFullYear() + yearsElapsed);
      if (anniversary <= finalDate) {
        decayPoints += YEARLY_DECAY_RATE;
      }
    }
  });

  return decayPoints;
}

export interface BaseRelationRow {
  country_slug: string;
  target_country: string;
  relation: number;
}

let relationsDb: Record<string, Record<string, number>> = {};

const normalizeSlug = (name?: string): string => {
  if (!name) return '';
  return name
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
};

export interface BaseRelationMatrix {
  slugs: string[];
  valuesBase64: string;
}

export function setBaseRelationMatrix(matrix: BaseRelationMatrix): void {
  const slugs = matrix.slugs.map((slug) => normalizeSlug(slug));
  const n = slugs.length;
  if (n === 0 || !matrix.valuesBase64) {
    throw new Error('database_hubungan_antar_negara matrix is empty');
  }

  let bytes: Uint8Array;
  if (typeof Buffer !== 'undefined') {
    bytes = Buffer.from(matrix.valuesBase64, 'base64');
  } else {
    const binary = atob(matrix.valuesBase64);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  }

  if (bytes.length !== n * n) {
    throw new Error(`database_hubungan_antar_negara matrix size mismatch: expected ${n * n}, got ${bytes.length}`);
  }

  const nextRelationsDb: Record<string, Record<string, number>> = {};
  for (let i = 0; i < n; i++) {
    const sourceSlug = slugs[i];
    const sourceRelations: Record<string, number> = {};
    const rowOffset = i * n;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      sourceRelations[slugs[j]] = bytes[rowOffset + j];
    }
    nextRelationsDb[sourceSlug] = sourceRelations;
  }

  relationsDb = nextRelationsDb;
}

export function setBaseRelationData(rows: BaseRelationRow[]): void {
  const nextRelationsDb: Record<string, Record<string, number>> = {};

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const sourceSlug = normalizeSlug(row?.country_slug);
    const targetSlug = normalizeSlug(row?.target_country);
    if (
      !sourceSlug ||
      !targetSlug ||
      sourceSlug === targetSlug ||
      !Number.isInteger(row.relation) ||
      row.relation < 0 ||
      row.relation > 100
    ) {
      throw new Error(`database_hubungan_antar_negara contains an invalid row at index ${i}`);
    }

    const sourceRelations = (nextRelationsDb[sourceSlug] ??= {});
    if (sourceRelations[targetSlug] !== undefined) {
      throw new Error(`database_hubungan_antar_negara contains a duplicate pair: ${sourceSlug} -> ${targetSlug}`);
    }
    sourceRelations[targetSlug] = row.relation;
  }

  if (rows.length === 0) {
    throw new Error('database_hubungan_antar_negara returned no rows');
  }

  const countrySlugs = Object.keys(nextRelationsDb);
  for (const sourceSlug of countrySlugs) {
    const sourceRelations = nextRelationsDb[sourceSlug];
    if (Object.keys(sourceRelations).length !== countrySlugs.length - 1) {
      throw new Error(`database_hubungan_antar_negara has incomplete relations for ${sourceSlug}`);
    }
    for (const [targetSlug, relation] of Object.entries(sourceRelations)) {
      if (nextRelationsDb[targetSlug]?.[sourceSlug] !== relation) {
        throw new Error(`database_hubungan_antar_negara has missing or asymmetric relation: ${sourceSlug} <-> ${targetSlug}`);
      }
    }
  }

  relationsDb = nextRelationsDb;
}

/**
 * Calculates the initial baseline score (0 - 100) from database_hubungan_antar_negara.
 */
export function getBaseRelationValue(sourceCountry?: string, targetCountry?: string): number {
  if (!sourceCountry || !targetCountry) return 50;

  const sourceSlug = normalizeSlug(sourceCountry);
  const targetSlug = normalizeSlug(targetCountry);
  if (sourceSlug === targetSlug) return 100;

  const targetMap = relationsDb[sourceSlug];
  if (targetMap && targetMap[targetSlug] !== undefined) {
    return targetMap[targetSlug];
  }

  return 50;
}

export function hasBaseRelationDataForPair(sourceCountry?: string, targetCountry?: string): boolean {
  if (!sourceCountry || !targetCountry) return false;

  const source = normalizeSlug(sourceCountry);
  const target = normalizeSlug(targetCountry);
  if (source === target) return true;

  const targetMap = relationsDb[source];
  return targetMap?.[target] !== undefined;
}

/**
 * Checks whether an embassy exists between source and target countries.
 * Checks against active embassies array if provided, or defaults to checking relation score.
 */
export function hasEmbassy(sourceCountry?: string, targetCountry?: string, activeEmbassyList?: string[]): boolean {
  if (!sourceCountry || !targetCountry) return false;
  const s1 = sourceCountry.trim().toLowerCase();
  const s2 = targetCountry.trim().toLowerCase();
  if (s1 === s2) return true;

  if (Array.isArray(activeEmbassyList) && activeEmbassyList.length > 0) {
    return activeEmbassyList.some(e => e.trim().toLowerCase() === s2);
  }

  return getRelationValue(sourceCountry, targetCountry) >= 50;
}

/**
 * Sets current simulation date (called when simulation time ticks).
 * Updates yearly relation decay whenever date passes 1 January of a new year.
 */
export function setSimulationDate(date: Date | string): void {
  const parsedDate = parseSimulationDate(date);
  if (!isNaN(parsedDate.getTime())) {
    currentSimulationDate = parsedDate;
  }
}

export function setNonAggressionPactHistory(history: NonAggressionPactPeriod[]): void {
  nonAggressionPactHistory = history.filter(period =>
    typeof period?.country === 'string' &&
    typeof period?.partner === 'string' &&
    typeof period?.startDate === 'string' &&
    !isNaN(parseSimulationDate(period.startDate).getTime()) &&
    (!period.endDate || !isNaN(parseSimulationDate(period.endDate).getTime()))
  );
}

/**
 * Legacy support for updating year directly.
 */
export function setSimulationYear(year: number): void {
  if (year > 0) {
    currentSimulationDate = new Date(year, 0, 1);
  }
}

/**
 * Manual override or adjustment for a relation score (e.g. diplomacy action).
 */
export function setRelationModifier(sourceCountry: string, targetCountry: string, delta: number): void {
  const key = getPairKey(sourceCountry, targetCountry);
  const currentMod = relationModifiersMap.get(key) || 0;
  relationModifiersMap.set(key, currentMod + delta);
}

/**
 * Replaces one named relation effect without accumulating duplicate penalties.
 */
export function setRelationSourceModifier(
  sourceCountry: string,
  targetCountry: string,
  sourceId: string,
  value: number
): void {
  const key = getPairKey(sourceCountry, targetCountry);
  const sourceModifiers = relationSourceModifiersMap.get(key) || new Map<string, number>();
  if (!Number.isFinite(value) || value === 0) {
    sourceModifiers.delete(sourceId);
  } else {
    sourceModifiers.set(sourceId, value);
  }
  if (sourceModifiers.size === 0) {
    relationSourceModifiersMap.delete(key);
  } else {
    relationSourceModifiersMap.set(key, sourceModifiers);
  }
}

/**
 * Sets an exact effective relation score while keeping other relation sources intact.
 */
export function setRelationSourceValue(
  sourceCountry: string,
  targetCountry: string,
  sourceId: string,
  targetValue: number
): void {
  if (!Number.isFinite(targetValue)) return;

  const key = getPairKey(sourceCountry, targetCountry);
  const existingSourceModifier = relationSourceModifiersMap.get(key)?.get(sourceId) || 0;
  const currentValueWithoutSource = getRelationValue(sourceCountry, targetCountry) - existingSourceModifier;
  const desiredValue = Math.min(100, Math.max(0, Math.round(targetValue)));

  setRelationSourceModifier(
    sourceCountry,
    targetCountry,
    sourceId,
    desiredValue - currentValueWithoutSource
  );
}

export function replaceRelationSourceModifiers(
  sourceCountry: string,
  sourceId: string,
  targetModifiers: Record<string, number>
): void {
  const normalizedSource = sourceCountry.trim().toLowerCase();
  for (const [pairKey, sourceModifiers] of relationSourceModifiersMap) {
    if (pairKey.startsWith(`${normalizedSource}:`) || pairKey.endsWith(`:${normalizedSource}`)) {
      sourceModifiers.delete(sourceId);
      if (sourceModifiers.size === 0) relationSourceModifiersMap.delete(pairKey);
    }
  }

  Object.entries(targetModifiers).forEach(([targetCountry, value]) => {
    const target = targetCountry.trim();
    if (!target || !Number.isFinite(value) || value === 0) return;
    const pairKey = getPairKey(sourceCountry, target);
    const sourceModifiers = relationSourceModifiersMap.get(pairKey) || new Map<string, number>();
    sourceModifiers.set(sourceId, value);
    relationSourceModifiersMap.set(pairKey, sourceModifiers);
  });
}

export function setRelationSanctionModifiers(sourceCountry: string, modifiers: Record<string, unknown>): void {
  const normalizedSource = sourceCountry.trim().toLowerCase();
  if (!normalizedSource) {
    relationSanctionModifiersMap.clear();
    return;
  }
  for (const key of relationSanctionModifiersMap.keys()) {
    if (key.startsWith(`${normalizedSource}:`) || key.endsWith(`:${normalizedSource}`)) {
      relationSanctionModifiersMap.delete(key);
    }
  }
  Object.entries(modifiers).forEach(([targetCountry, value]) => {
    const target = targetCountry.trim().toLowerCase();
    const delta = Number(value);
    if (target && Number.isFinite(delta) && delta !== 0) {
      relationSanctionModifiersMap.set(getPairKey(sourceCountry, targetCountry), delta);
    }
  });
}

export function addRelationSanctionModifier(sourceCountry: string, targetCountry: string, delta: number): number {
  const key = getPairKey(sourceCountry, targetCountry);
  const total = (relationSanctionModifiersMap.get(key) || 0) + delta;
  relationSanctionModifiersMap.set(key, total);
  return total;
}

/**
 * Gets effective relation value between two countries factoring:
 * 1. Base initial relation
 * 2. Natural decay once per year, or once every three years while a pact is active
 * 3. Manual diplomatic modifiers
 */
export function getRelationValue(
  sourceCountry?: string,
  targetCountry?: string,
  customDateOrYear?: Date | string | number
): number {
  if (!sourceCountry || !targetCountry) return 50;

  const s1 = sourceCountry.trim().toLowerCase();
  const s2 = targetCountry.trim().toLowerCase();

  if (s1 === s2) return 100;

  const baseScore = getBaseRelationValue(s1, s2);
  const key = getPairKey(s1, s2);
  const sourceModifier = Array.from(relationSourceModifiersMap.get(key)?.values() || [])
    .reduce((total, modifier) => total + modifier, 0);
  const manualModifier =
    (relationModifiersMap.get(key) || 0) +
    sourceModifier +
    (relationSanctionModifiersMap.get(key) || 0);

  // Determine evaluation date
  let evalDate = currentSimulationDate;
  if (typeof customDateOrYear === 'number') {
    evalDate = new Date(customDateOrYear, 0, 1);
  } else if (customDateOrYear instanceof Date) {
    evalDate = customDateOrYear;
  } else if (typeof customDateOrYear === 'string') {
    evalDate = parseSimulationDate(customDateOrYear);
  }

  const naturalDecay = countNaturalDecayPoints(s1, s2, evalDate);
  let yearlyMilestonesPassed = naturalDecay;

  // If current date is in the baseline start year before 1 Jan (not applicable) or 
  // checking if 1st Jan of the current year has already arrived:
  // If we haven't reached 1st Jan of current year yet, minus 1 milestone
  // Natural decay converges the baseline relation score towards neutral.
  let decayedScore = baseScore;
  if (yearlyMilestonesPassed > 0) {
    const totalDecay = yearlyMilestonesPassed * YEARLY_DECAY_RATE;
    if (baseScore > 50) {
      decayedScore = Math.max(50, baseScore - totalDecay);
    } else if (baseScore < 50) {
      decayedScore = Math.min(50, baseScore + totalDecay);
    }
  }

  // Apply manual diplomatic modifiers & clamp score between 0 and 100
  const finalScore = Math.min(100, Math.max(0, decayedScore + manualModifier));

  return Math.round(finalScore);
}

/**
 * Clears all manual relation modifiers, source modifiers, sanction modifiers, and pact history back to initial state.
 */
export function clearAllRelationModifiers(): void {
  relationModifiersMap.clear();
  relationSourceModifiersMap.clear();
  relationSanctionModifiersMap.clear();
  nonAggressionPactHistory = [];
}

export default getRelationValue;

export interface RelationModifiersSnapshot {
  relationModifiers: [string, number][];
  relationSourceModifiers: [string, [string, number][]][];
  relationSanctionModifiers: [string, number][];
  nonAggressionPacts: NonAggressionPactPeriod[];
}

export function exportRelationModifiersSnapshot(): RelationModifiersSnapshot {
  return {
    relationModifiers: Array.from(relationModifiersMap.entries()),
    relationSourceModifiers: Array.from(relationSourceModifiersMap.entries()).map(([k, v]) => [k, Array.from(v.entries())]),
    relationSanctionModifiers: Array.from(relationSanctionModifiersMap.entries()),
    nonAggressionPacts: [...nonAggressionPactHistory],
  };
}

export function restoreRelationModifiersSnapshot(snapshot: Partial<RelationModifiersSnapshot> | null | undefined): void {
  if (!snapshot) return;
  if (Array.isArray(snapshot.relationModifiers)) {
    relationModifiersMap.clear();
    for (const [k, v] of snapshot.relationModifiers) {
      if (typeof k === 'string' && Number.isFinite(v)) relationModifiersMap.set(k, v);
    }
  }
  if (Array.isArray(snapshot.relationSourceModifiers)) {
    relationSourceModifiersMap.clear();
    for (const [k, list] of snapshot.relationSourceModifiers) {
      if (typeof k === 'string' && Array.isArray(list)) {
        const innerMap = new Map<string, number>();
        for (const [srcKey, val] of list) {
          if (typeof srcKey === 'string' && Number.isFinite(val)) innerMap.set(srcKey, val);
        }
        relationSourceModifiersMap.set(k, innerMap);
      }
    }
  }
  if (Array.isArray(snapshot.relationSanctionModifiers)) {
    relationSanctionModifiersMap.clear();
    for (const [k, v] of snapshot.relationSanctionModifiers) {
      if (typeof k === 'string' && Number.isFinite(v)) relationSanctionModifiersMap.set(k, v);
    }
  }
  if (Array.isArray(snapshot.nonAggressionPacts)) {
    nonAggressionPactHistory = [...snapshot.nonAggressionPacts];
  }
}
