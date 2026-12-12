import { convertBarakToSoldiers } from "@/app/page/navigasi_menu/2_navigasi_bawah/6_pertahanan/4_armada/logic/1_barak_logic";

export type UnitKind =
  | "infanteri"
  | "tank"
  | "apcIfv"
  | "artileriBerat"
  | "peluncurRoket"
  | "pertahananUdaraMobile"
  | "kendaraanTaktis"
  | "kapalInduk"
  | "kapalIndukNuklir"
  | "destroyer"
  | "korvet"
  | "kapalSelamNuklir"
  | "kapalSelamReguler"
  | "kapalRanjau"
  | "kapalLogistik"
  | "jetTempurSiluman"
  | "jetTempurInterceptor"
  | "pesawatPengebom"
  | "helikopterSerang"
  | "pesawatPengintai"
  | "droneIntaiUav"
  | "droneKamikaze"
  | "pesawatAngkut";

export type WarUnitGroup = "darat" | "laut" | "udara";

export interface WarUnit {
  kind: UnitKind;
  group: WarUnitGroup;
  catalogKey: string;
  quantity: number;
  echelon?: "I" | "II" | "III";
  instanceId?: string;
}

const UNIT_CATALOG: Record<WarUnitGroup, Array<{ key: string; kind: UnitKind }>> = {
  darat: [
    { key: "barak", kind: "infanteri" },
    { key: "tank_tempur_utama", kind: "tank" },
    { key: "apc_ifv", kind: "apcIfv" },
    { key: "artileri_berat", kind: "artileriBerat" },
    { key: "sistem_peluncur_roket", kind: "peluncurRoket" },
    { key: "pertahanan_udara_mobile", kind: "pertahananUdaraMobile" },
    { key: "kendaraan_taktis", kind: "kendaraanTaktis" },
  ],
  laut: [
    { key: "kapal_induk", kind: "kapalInduk" },
    { key: "kapal_induk_nuklir", kind: "kapalIndukNuklir" },
    { key: "kapal_destroyer", kind: "destroyer" },
    { key: "kapal_korvet", kind: "korvet" },
    { key: "kapal_selam_nuklir", kind: "kapalSelamNuklir" },
    { key: "kapal_selam_regular", kind: "kapalSelamReguler" },
    { key: "kapal_ranjau", kind: "kapalRanjau" },
    { key: "kapal_logistik", kind: "kapalLogistik" },
  ],
  udara: [
    { key: "jet_tempur_siluman", kind: "jetTempurSiluman" },
    { key: "jet_tempur_interceptor", kind: "jetTempurInterceptor" },
    { key: "pesawat_pengebom", kind: "pesawatPengebom" },
    { key: "helikopter_serang", kind: "helikopterSerang" },
    { key: "pesawat_pengintai", kind: "pesawatPengintai" },
    { key: "drone_intai_uav", kind: "droneIntaiUav" },
    { key: "drone_kamikaze", kind: "droneKamikaze" },
    { key: "pesawat_angkut", kind: "pesawatAngkut" },
  ],
};

const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" ? value as Record<string, unknown> : {};

const numericValue = (value: unknown): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

const firstPositive = (...values: unknown[]): number =>
  values.map(numericValue).find((value) => value > 0) ?? 0;

const resolveUnitQuantity = (
  source: Record<string, unknown>,
  group: WarUnitGroup,
  key: string,
): number => {
  const payload = asRecord(source.armada);
  const armada = Object.keys(payload).length > 0 ? payload : source;
  const groupData = asRecord(armada[group]);

  if (key === "barak") {
    const storedInfantry = firstPositive(
      groupData.pasukan_infanteri,
      asRecord(payload[group]).pasukan_infanteri,
      armada.pasukan_infanteri,
      payload.pasukan_infanteri,
      asRecord(source[group]).pasukan_infanteri,
      source.pasukan_infanteri,
    );
    if (storedInfantry > 0) return storedInfantry;

    return convertBarakToSoldiers(
      firstPositive(source.barak, armada.barak, groupData.barak),
    );
  }

  return firstPositive(
    groupData[key],
    payload[key],
    asRecord(source[group])[key],
    asRecord(asRecord(source.armada)[group])[key],
    source[key],
  );
};

export function getWarUnitComposition(
  countryDetail: unknown,
  deploymentConfig: Record<string, unknown>,
  applyDeployment: boolean,
): WarUnit[] {
  const source = asRecord(countryDetail);
  const hasDeploymentConfig = Object.values(deploymentConfig).some(
    (value) => typeof value === "number"
  );

  return (Object.entries(UNIT_CATALOG) as Array<[WarUnitGroup, typeof UNIT_CATALOG[WarUnitGroup]]>)
    .flatMap(([group, units]) => units.flatMap(({ key, kind }) => {
      const rawQuantity = resolveUnitQuantity(source, group, key);
      const deployedPercent = deploymentConfig[key];
      const quantity = applyDeployment && hasDeploymentConfig
        ? Math.round((rawQuantity * (typeof deployedPercent === "number" ? deployedPercent : 0)) / 100)
        : rawQuantity;

      return quantity > 0 ? [{ kind, group, catalogKey: key, quantity }] : [];
    }));
}

export function formatUnitQuantity(quantity: number): string {
  if (quantity >= 1_000_000) return `${(quantity / 1_000_000).toFixed(1)}m`;
  if (quantity >= 1_000) return `${(quantity / 1_000).toFixed(1)}k`;
  return String(Math.round(quantity));
}

export function formatUnitMarkerQuantity(quantity: number): string {
  return Math.round(quantity).toLocaleString('id-ID');
}
