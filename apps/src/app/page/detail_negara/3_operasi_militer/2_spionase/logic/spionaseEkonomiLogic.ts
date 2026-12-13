import { calculateTotalTaxIncome } from '@/app/logic/economic_logic/treasuryUpdater';
import { applyNpcCountrySimulationState } from '@/app/logic/npc_country_simulation/npcCountrySimulation';
import { countryPaths } from '@/app/page/map_system/mapDataAssets';

export interface SpionaseEconomicTaxIntel {
  id: string;
  rate: number;
}

export interface SpionaseEconomicIntelReport {
  targetCountry: string;
  budget: number;
  estimatedDailyTaxRevenue: number;
  taxRates: SpionaseEconomicTaxIntel[];
}

const TAX_FIELDS = [
  {
    id: 'income_tax',
    nestedKey: 'penghasilan',
    flatKey: 'income_tax',
    legacyKey: 'tarif_penghasilan',
  },
  {
    id: 'corporate_tax',
    nestedKey: 'korporasi',
    flatKey: 'corporate',
    legacyKey: 'tarif_korporasi',
  },
  {
    id: 'vat',
    nestedKey: 'ppn',
    flatKey: 'ppn',
    legacyKey: 'tarif_ppn',
  },
  {
    id: 'cigarette_tax',
    nestedKey: 'bea_cukai',
    flatKey: 'cigarette_tax',
    legacyKey: 'tarif_bea_cukai',
  },
  {
    id: 'environment_tax',
    nestedKey: 'lingkungan',
    flatKey: 'environment_tax',
    legacyKey: 'tarif_lingkungan',
  },
] as const;

function normalizeCountryName(name: unknown): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export async function collectSpionaseEconomicIntel(
  targetCountryName: string,
): Promise<SpionaseEconomicIntelReport | null> {
  const normalizedTarget = normalizeCountryName(targetCountryName);
  const countryPath = Object.entries(countryPaths as Record<string, string>).find(
    ([name]) => normalizeCountryName(name) === normalizedTarget,
  )?.[1];

  if (!countryPath) {
    console.error('[EspionageEconomy] Target country data path was not found.', {
      targetCountryName,
    });
    return null;
  }

  try {
    const response = await fetch(`/api/country-data?path=${encodeURIComponent(countryPath)}`);
    if (!response.ok) {
      console.error(`[EspionageEconomy] Failed to load target data (${response.status}).`, {
        targetCountryName,
      });
      return null;
    }

    const countryData = asRecord(await response.json());
    if (!countryData) {
      console.error('[EspionageEconomy] Target data has an invalid format.', {
        targetCountryName,
      });
      return null;
    }

    const targetDetail = applyNpcCountrySimulationState(countryData);
    const taxData = asRecord(targetDetail.pajak);
    const taxRates = TAX_FIELDS.map(field => {
      const nestedTax = asRecord(taxData?.[field.nestedKey]);
      const rate = Number(
        nestedTax?.tarif ??
        targetDetail[field.flatKey] ??
        targetDetail[field.legacyKey] ??
        0,
      );
      return {
        id: field.id,
        rate: Number.isFinite(rate) ? rate : 0,
      };
    });
    const budget = Number(targetDetail.anggaran);

    return {
      targetCountry: targetCountryName,
      budget: Number.isFinite(budget) ? budget : 0,
      estimatedDailyTaxRevenue: calculateTotalTaxIncome(targetDetail),
      taxRates,
    };
  } catch (error) {
    console.error('[EspionageEconomy] Failed to collect the target economic report.', error);
    return null;
  }
}
