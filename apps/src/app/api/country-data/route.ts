import { NextResponse } from 'next/server';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';
import { queryDb } from '@/lib/db';
import { getTempatWisataFallback } from '@/lib/tempatWisataFallback';
import { COUNTRIES_DATA } from '@/app/page/map_system/map-data';
import path from 'path';
import {
  getCachedResponse,
  setCachedResponse,
  buildCachedApiResponse,
} from '@/lib/apiResponseCache';

const CACHE_KEY_ALL = 'api_country_data_all';
const CACHE_KEY_SUMMARY = 'api_country_data_summary';
const CACHE_TTL = 120 * 1000;
// Data level kabinet dibaca dari MySQL (database_level_kabinet table) via kabinetMap

async function buildCountryDetailResponse(
  request: Request,
  country: Record<string, unknown>,
  startedAt: number,
): Promise<Response> {
  const slug = normalizeKey(String(country.country_slug ?? country.__fileName ?? ''));
  const cacheKey = `api_country_data_detail_${slug}`;
  const cached = getCachedResponse(cacheKey, CACHE_TTL);
  const payload = cached ?? await setCachedResponse(cacheKey, country);
  const response = buildCachedApiResponse(
    request,
    payload,
    'public, max-age=60, stale-while-revalidate=300',
  );
  response.headers.set('Server-Timing', `application;dur=${(performance.now() - startedAt).toFixed(1)}`);
  return response;
}

const extractFileOrder = (fileName: string): number => {
  const match = fileName.match(/^(\d+)_/);
  return match ? parseInt(match[1], 10) : 9999;
};

const CONTINENT_EN_TO_ID: Record<string, string> = {
  Africa: 'Afrika',
  Asia: 'Asia',
  Europe: 'Eropa',
  'North America': 'Amerika Utara',
  'South America': 'Amerika Selatan',
  Oceania: 'Oceania',
};

const COUNTRY_CONTINENT_MAP = new Map<string, string>();
for (const country of COUNTRIES_DATA) {
  const continentId = CONTINENT_EN_TO_ID[country.continent] || country.continent;
  if (country.iso) {
    COUNTRY_CONTINENT_MAP.set(country.iso.toLowerCase().trim(), continentId);
  }
  if (country.country) {
    COUNTRY_CONTINENT_MAP.set(country.country.toLowerCase().trim().replace(/[\s-]+/g, '_'), continentId);
    COUNTRY_CONTINENT_MAP.set(country.country.toLowerCase().trim().replace(/[\s_-]+/g, ''), continentId);
  }
}

const getContinentForCountry = (slug: string, iso?: string, fallbackOrder?: number): string => {
  if (iso) {
    const byIso = COUNTRY_CONTINENT_MAP.get(iso.toLowerCase().trim());
    if (byIso) return byIso;
  }
  if (slug) {
    const cleanSlug = slug.toLowerCase().trim().replace(/[\s-]+/g, '_');
    const bySlug = COUNTRY_CONTINENT_MAP.get(cleanSlug) || COUNTRY_CONTINENT_MAP.get(cleanSlug.replace(/_/g, ''));
    if (bySlug) return bySlug;
  }
  if (typeof fallbackOrder === 'number') {
    if (fallbackOrder >= 1 && fallbackOrder <= 53) return 'Afrika';
    if (fallbackOrder >= 54 && fallbackOrder <= 102) return 'Asia';
    if (fallbackOrder >= 103 && fallbackOrder <= 151) return 'Eropa';
    if (fallbackOrder >= 152 && fallbackOrder <= 178) return 'Amerika Utara';
    if (fallbackOrder >= 179 && fallbackOrder <= 194) return 'Oceania';
    if (fallbackOrder >= 195 && fallbackOrder <= 212) return 'Amerika Selatan';
  }
  return 'Lainnya';
};

interface ProfileRow {
  id?: number | string;
  country_slug?: string;
  country_name?: string;
  [key: string]: any;
}

const normalizeKey = (val: string) => (typeof val === 'string' ? val.trim().toLowerCase().replace(/[\s_-]+/g, '') : '');

let cachedAllCountries: any[] | null = null;
const cachedCountryMap = new Map<string, any>();

async function loadAllCountriesFromMySQL(forceRefresh: boolean = false) {
  if (!forceRefresh && cachedAllCountries && cachedAllCountries.length > 0) {
    return cachedAllCountries;
  }

  cachedAllCountries = null;
  cachedCountryMap.clear();

  try {
    // 1. Core Profile & Basic Info
    const queryOptional = (sql: string) => queryDb<any[]>(sql).catch(() => []);
    const [
      profiles,
      taxes,
      kabinet,
      sda,
      harga,
      doktrin,
      alokasiSubsidi,
      sistemEkonomi,
      kepemilikanProduksi,
      databaseTempatWisata,
      listrik,
      mineral,
      manufaktur,
      peternakan,
      agrikultur,
      perikanan,
      olahan,
      infrastruktur,
      pendidikan,
      kesehatan,
      hukum,
      olahraga,
      komersial,
      hiburan,
      hunian,
      militer,
      pertahanan,
    ] = await Promise.all([
      queryDb<ProfileRow[]>('SELECT * FROM database_profiles_negara'),
      queryOptional('SELECT * FROM database_pajak_negara'),
      queryOptional('SELECT * FROM database_level_kabinet'),
      queryOptional('SELECT * FROM database_sda'),
      queryOptional('SELECT * FROM database_harga_barang'),
      queryOptional('SELECT * FROM database_doktrin_keterbukaan'),
      queryOptional('SELECT * FROM database_alokasi_subsidi'),
      queryOptional('SELECT * FROM database_sistem_ekonomi'),
      queryOptional('SELECT * FROM database_kepemilikian_produksi'),
      queryOptional('SELECT * FROM database_tempat_wisata'),
      queryOptional('SELECT * FROM database_sektor_listrik_nasional'),
      queryOptional('SELECT * FROM database_sektor_mineral_kritis'),
      queryOptional('SELECT * FROM database_manufaktur'),
      queryOptional('SELECT * FROM database_sektor_peternakan'),
      queryOptional('SELECT * FROM database_sektor_agrikultur'),
      queryOptional('SELECT * FROM database_sektor_perikanan'),
      queryOptional('SELECT * FROM database_sektor_olahan_pangan'),
      queryOptional('SELECT * FROM database_infrastruktur'),
      queryOptional('SELECT * FROM database_pendidikan'),
      queryOptional('SELECT * FROM database_kesehatan'),
      queryOptional('SELECT * FROM database_hukum'),
      queryOptional('SELECT * FROM database_olahraga'),
      queryOptional('SELECT * FROM database_komersial'),
      queryOptional('SELECT * FROM database_hiburan'),
      queryOptional('SELECT * FROM database_hunian_permukiman'),
      queryOptional('SELECT * FROM database_armada_militer'),
      queryOptional('SELECT * FROM database_manajemen_pertahanan'),
    ]);
    let tempatWisata = databaseTempatWisata;
    if (!tempatWisata || tempatWisata.length === 0) {
      tempatWisata = await getTempatWisataFallback();
    }

    // Helper map build function
    const makeMap = (arr: any[]) => {
      const m = new Map<any, any>();
      for (const item of arr) {
        if (item.id !== undefined) m.set(Number(item.id), item);
        if (item.country_slug) {
          m.set(normalizeKey(item.country_slug), item);
          m.set(item.country_slug.toLowerCase(), item);
        }
      }
      return m;
    };

    const taxMap = makeMap(taxes);
    const kabinetMap = makeMap(kabinet);
    const sdaMap = makeMap(sda);
    const hargaMap = makeMap(harga);
    const doktrinMap = makeMap(doktrin);

    const listrikMap = makeMap(listrik);
    const mineralMap = makeMap(mineral);
    const manufakturMap = makeMap(manufaktur);
    const peternakanMap = makeMap(peternakan);
    const agrikulturMap = makeMap(agrikultur);
    const perikananMap = makeMap(perikanan);
    const olahanMap = makeMap(olahan);

    const infraMap = makeMap(infrastruktur);
    const pendMap = makeMap(pendidikan);
    const kesMap = makeMap(kesehatan);
    const hukumMap = makeMap(hukum);
    const olahMap = makeMap(olahraga);
    const komMap = makeMap(komersial);
    const hibMap = makeMap(hiburan);
    const hunMap = makeMap(hunian);

    const militerMap = makeMap(militer);
    const pertahananMap = makeMap(pertahanan);

    const subMap = new Map<string, any>();
    for (const item of alokasiSubsidi) {
      if (item.country_slug) {
        subMap.set(normalizeKey(item.country_slug), item);
      }
    }

    const sistemEkonomiMap = new Map<string, any>();
    for (const item of sistemEkonomi) {
      if (item.country_slug) {
        sistemEkonomiMap.set(normalizeKey(item.country_slug), item);
      }
    }

    const kepemilikanProduksiMap = makeMap(kepemilikanProduksi);

    const tourismMap = new Map<string, { total_wisata_penghasilan: number; total_tempat_wisata: number; tempat_wisata: any[] }>();
    for (const item of tempatWisata) {
      if (item.country_slug) {
        const key = normalizeKey(item.country_slug);
        if (!tourismMap.has(key)) {
          tourismMap.set(key, { total_wisata_penghasilan: 0, total_tempat_wisata: 0, tempat_wisata: [] });
        }
        const group = tourismMap.get(key)!;
        const p = Number(item.penghasilan) || 0;
        group.total_wisata_penghasilan += p;
        group.total_tempat_wisata += 1;
        group.tempat_wisata.push({
          id: Number(item.id) || 0,
          nama_wisata: item.nama_wisata || '',
          penghasilan: p,
        });
      }
    }

    const mergedList: any[] = [];

    for (const prof of profiles) {
      const id = Number(prof.id);
      const order = id;
      const slug = prof.country_slug || '';
      const normSlug = normalizeKey(slug);
      const underscoreSlug = slug.toLowerCase().replace(/[\s-]+/g, '_');
      const fileName = `${id}_${slug}.ts`;

      const t = taxMap.get(id) || (slug ? taxMap.get(normSlug) : {}) || {};
      const kFromDb = (slug ? kabinetMap.get(normSlug) : null) || kabinetMap.get(id) || {};
      const k = { ...kFromDb };

      const s = sdaMap.get(id) || (slug ? sdaMap.get(normSlug) : {}) || {};
      const h = hargaMap.get(id) || (slug ? hargaMap.get(normSlug) : {}) || {};
      const d = doktrinMap.get(id) || (slug ? doktrinMap.get(normSlug) : {}) || {};

      const lis = (slug ? listrikMap.get(normSlug) : null) || listrikMap.get(id) || {};
      const min = (slug ? mineralMap.get(normSlug) : null) || mineralMap.get(id) || {};
      const man = manufakturMap.get(id) || {};
      const pet = peternakanMap.get(id) || {};
      const agr = agrikulturMap.get(id) || {};
      const per = perikananMap.get(id) || {};
      const olh = olahanMap.get(id) || {};

      const inf = infraMap.get(id) || {};
      const pen = pendMap.get(id) || {};
      const kes = kesMap.get(id) || {};
      const huk = hukumMap.get(id) || {};
      const olg = olahMap.get(id) || {};
      const kom = komMap.get(id) || {};
      const hib = hibMap.get(id) || {};
      const hun = hunMap.get(id) || {};

      const mil = militerMap.get(id) || {};
      const pth = pertahananMap.get(id) || {};

      // Cabinet Level fields
      const levelFields: Record<string, number> = {};
      Object.keys(k).forEach((col) => {
        if (col.startsWith('kem_') || col.startsWith('keamanan_') || col.startsWith('layanan_')) {
          const val = Number(k[col]) || 0;
          const deptName = col.replace(/^kem_/, '').replace(/^keamanan_/, '').replace(/^layanan_/, '');
          levelFields[`level_${deptName}`] = val;
          levelFields[col] = val;
        }
      });

      // Production & Construction numerical counts
      const numericFields: Record<string, number> = {};

      const extractNums = (obj: any) => {
        Object.keys(obj).forEach((key) => {
          if (!['id', 'country', 'country_slug', 'name_en', 'ideology'].includes(key)) {
            const val = Number(obj[key]);
            if (!isNaN(val)) {
              numericFields[key] = val;
            }
          }
        });
      };

      extractNums(lis);
      extractNums(min);
      extractNums(man);
      extractNums(pet);
      extractNums(agr);
      extractNums(per);
      extractNums(olh);
      extractNums(inf);
      extractNums(pen);
      extractNums(kes);
      extractNums(huk);
      extractNums(olg);
      extractNums(kom);
      extractNums(hib);
      extractNums(hun);
      extractNums(mil);
      extractNums(pth);

      const countryObj: any = {
        __fileName: fileName,
        __fileOrder: order,
        __continent: getContinentForCountry(slug, prof.iso, order),

        country: prof.country || prof.name_id || prof.name_en || slug,
        country_slug: slug,
        country_name: prof.country || prof.name_id || prof.name_en || slug,
        name: prof.name_id || prof.country || slug,
        nama_negara: prof.name_id || prof.country || slug,
        iso: prof.iso || slug,
        name_id: prof.name_id || prof.country || slug,
        name_en: prof.name_en || prof.name_id || slug,
        capital: prof.capital || '',
        lon: Number(prof.lon) || 0,
        lat: Number(prof.lat) || 0,
        flag: prof.flag || '🏳️',
        jumlah_penduduk: Number(prof.jumlah_penduduk) || 0,
        anggaran: Number(prof.anggaran) || 0,
        pendapatan_nasional: String(prof.pendapatan_nasional || '0'),
        religion: prof.religion || 'Lainnya',
        ideology: prof.ideology || 'Demokrasi',

        un_vote: Number(prof.un_vote) || 0,
        reputasi_diplomatik: prof.reputasi_diplomatik || 'Netral',
        pengaruh_global: Number(prof.pengaruh_global) || 0,
        peringkat_diplomasi: Number(prof.peringkat_diplomasi) || 100,
        sikap: prof.sikap || 'Netral',

        pengaruh_internasional: {
          kekuatan_lunak: Number(prof.kekuatan_lunak) || 0,
          kekuatan_keras: Number(prof.kekuatan_keras) || 0,
          prestise_diplomatik: Number(prof.prestise_diplomatik) || 0,
        },

        doktrin_keterbukaan: {
          speechScore: Number(d.speech_score) || 75,
          religionScore: Number(d.religion_score) || 80,
          demoScore: Number(d.demo_score) || 70,
          transparencyScore: Number(d.transparency_score) || 75,
          mediaScore: Number(d.media_score) || 75,
          internetScore: Number(d.internet_score) || 80,
          borderScore: Number(d.border_score) || 60,
          tradeScore: Number(d.trade_score) || 75,
          diplomacyScore: Number(d.diplomacy_score) || 70,
          opennessIndex: Number(d.openness_index) || 73,
        },

        pajak: {
          ppn: { tarif: Number(t.tarif_ppn) || 0 },
          korporasi: { tarif: Number(t.tarif_korporasi) || 0 },
          penghasilan: { tarif: Number(t.tarif_penghasilan) || 0 },
          bea_cukai: { tarif: Number(t.tarif_bea_cukai) || 0 },
          lingkungan: { tarif: Number(t.tarif_lingkungan) || 0 },
        },

        subsidy_states: (() => {
          const sub = subMap.get(normalizeKey(slug)) || {};
          const states: Record<string, boolean> = {};
          [
            'sub_bbm', 'sub_listrik', 'sub_lpg', 'sub_pdam', 'sub_pupuk', 'sub_sembako',
            'sub_bantuan_pangan', 'sub_pendidikan', 'sub_bpjs', 'sub_vaksin',
            'sub_transport_publik', 'sub_perumahan', 'sub_ev', 'sub_kur',
            'sub_pajak_umkm', 'sub_blt', 'sub_pensiun', 'sub_bencana'
          ].forEach((k) => {
            if (sub[k] !== undefined) {
              states[k] = Boolean(sub[k]);
            }
          });
          return Object.keys(states).length > 0 ? states : undefined;
        })(),

        ...(() => {
          const sys = sistemEkonomiMap.get(normalizeKey(slug)) || {};
          return {
            sistem_ekonomi_val: sys.spektrum_val !== undefined ? Number(sys.spektrum_val) : 50,
            sistem_ekonomi_name: sys.system_title || 'Ekonomi Campuran (Mixed Economy)',
            policy_price_control: sys.policy_price_control === 'Pasar Bebas' ? 'B' : 'A',
            policy_strategic_ownership: sys.policy_strategic_ownership === 'Pasar Bebas' ? 'B' : 'A',
            policy_trade_policy: sys.policy_trade === 'Pasar Bebas' ? 'B' : 'A',
            policy_labor_regulation: sys.policy_labor === 'Pasar Bebas' ? 'B' : 'A',
            policy_land_property_rights: sys.policy_land_property_rights === 'Pasar Bebas' ? 'B' : 'A',
            policy_labor_unions_rights: sys.policy_labor_unions_rights === 'Pasar Bebas' ? 'B' : 'A',
            policy_monetary_banking: sys.policy_monetary_banking === 'Pasar Bebas' ? 'B' : 'A',
          };
        })(),

        sector_nationalization: (() => {
          const ownership = kepemilikanProduksiMap.get(normSlug) || {};
          return {
            kelistrikan: Number(ownership.kelistrikan) || 0,
            mineral_energi: Number(ownership.mineral_energi) || 0,
            manufaktur: Number(ownership.manufaktur) || 0,
            peternakan: Number(ownership.peternakan) || 0,
            agrikultur: Number(ownership.agrikultur) || 0,
            perikanan: Number(ownership.perikanan) || 0,
            olahan_pangan: Number(ownership.olahan_pangan) || 0,
          };
        })(),

        ...(() => {
          const TOURISM_ALIAS: Record<string, string> = {
            "amerikaserikat": "americaserikat",
            "brazil": "brasil",
            "chile": "chili",
            "bolivia": "dinasti",
            "costarica": "kostrika",
            "komoro": "komori",
            "republikdemokratikkongo": "demokratikkongo",
            "saintlucia": "santolucia",
            "saintkittsdannevis": "santokittsnevis",
            "saintvincentdangrenadine": "santovincentgrenadines",
            "saintvincentdangrenadines": "santovincentgrenadines",
            "selandiabaru": "negaraneuzelandi",
            "trinidaddantobago": "trinidattobago",
            "capeverde": "caboverde",
            "tanjungverde": "caboverde",
            "madagaskar": "madagascar",
            "tahiti": "fijiprancis",
            "polinesiaprancis": "fijiprancis",
            "republikdominika": "dominikarepublik",
            "kongo": "congo",
            "sudan": "sudan",
            "republiksudan": "sudan",
            "republiktanzania": "tanzania",
            "republikuganda": "uganda",
            "republikzambia": "zambia",
            "republikzimbabwe": "zimbabwe",
            "samoaamerika": "samoa",
            "guianaprancis": "besar",
          };
          const resolvedSlug = TOURISM_ALIAS[normSlug] || normSlug;
          const tour = tourismMap.get(resolvedSlug) || tourismMap.get(normSlug) || { total_wisata_penghasilan: 0, total_tempat_wisata: 0, tempat_wisata: [] };
          return {
            total_wisata_penghasilan: tour.total_wisata_penghasilan,
            wisata_penghasilan: tour.total_wisata_penghasilan,
            total_tempat_wisata: tour.total_tempat_wisata,
            tempat_wisata: tour.tempat_wisata,
          };
        })(),

        sda: {
          emas: Boolean(s.emas),
          uranium: Boolean(s.uranium),
          batu_bara: Boolean(s.batu_bara),
          minyak_bumi: Boolean(s.minyak_bumi),
          gas_alam: Boolean(s.gas_alam),
          garam: Boolean(s.garam),
          litium: Boolean(s.litium),
          logam_tanah_jarang: Boolean(s.logam_tanah_jarang),
          bijih_besi: Boolean(s.bijih_besi),
        },

        harga: {
          harga_beras: Number(h.harga_beras) || 0,
          harga_daging_sapi: Number(h.harga_daging_sapi) || 0,
          harga_ayam: Number(h.harga_ayam) || 0,
          harga_minyak_goreng: Number(h.harga_minyak_goreng) || 0,
          harga_gula: Number(h.harga_gula) || 0,
          harga_telur: Number(h.harga_telur) || 0,
          harga_listrik: Number(h.harga_listrik) || 0,
          harga_air: Number(h.harga_air) || 0,
        },

        ...levelFields,
        ...numericFields,
      };

      mergedList.push(countryObj);

      // Cache keys
      const key1 = normalizeKey(prof.name_id || '');
      const key2 = normalizeKey(prof.name_en || '');
      const key3 = normalizeKey(slug);
      if (key1) cachedCountryMap.set(key1, countryObj);
      if (key2) cachedCountryMap.set(key2, countryObj);
      if (key3) cachedCountryMap.set(key3, countryObj);
    }

    cachedAllCountries = mergedList;
    return mergedList;
  } catch (error) {
    console.error('Error fetching country data from PostgreSQL:', error);
    throw error;
  }
}

export async function GET(request: Request) {
  const startedAt = performance.now();
  const { searchParams } = new URL(request.url);
  const countryPath = searchParams.get('path');
  const requestAll = searchParams.get('all') === 'true';
  const requestSummary = searchParams.get('summary') === 'true';
  const forceRefresh = searchParams.get('force') === 'true';

  try {
    if (requestSummary) {
      if (!forceRefresh) {
        const cached = getCachedResponse(CACHE_KEY_SUMMARY, CACHE_TTL);
        if (cached) {
          return buildCachedApiResponse(request, cached);
        }
      }

      const rows = await queryDb<Array<{
        id: number;
        country_slug: string;
        name_id: string;
        name_en: string;
        capital: string;
        jumlah_penduduk: number | string;
        anggaran: number | string;
        religion: string;
        ideology: string;
      }>>(
        `SELECT id, country_slug, name_id, name_en, capital, jumlah_penduduk, anggaran, religion, ideology
         FROM database_profiles_negara
         ORDER BY id`
      );
      const summaries = rows.map(row => ({
        ...row,
        jumlah_penduduk: Number(row.jumlah_penduduk),
        anggaran: Number(row.anggaran),
      }));

      const payload = await setCachedResponse(CACHE_KEY_SUMMARY, summaries);
      return buildCachedApiResponse(request, payload);
    }

    if (requestAll || !countryPath) {
      if (!forceRefresh) {
        const cached = getCachedResponse(CACHE_KEY_ALL, CACHE_TTL);
        if (cached) {
          return buildCachedApiResponse(request, cached);
        }
      }

      const allData = await loadAllCountriesFromMySQL(forceRefresh);
      const payload = await setCachedResponse(CACHE_KEY_ALL, allData);
      return buildCachedApiResponse(request, payload);
    }

    const allData = await loadAllCountriesFromMySQL(forceRefresh);

    const baseName = path.basename(countryPath).replace(/\.ts$/, '');
    const normInput = normalizeKey(baseName);
    const slugOnly = normalizeKey(baseName.replace(/^\d+_/, ''));

    if (cachedCountryMap.has(normInput)) {
      return buildCountryDetailResponse(request, cachedCountryMap.get(normInput), startedAt);
    }
    if (cachedCountryMap.has(slugOnly)) {
      return buildCountryDetailResponse(request, cachedCountryMap.get(slugOnly), startedAt);
    }

    const matched = allData.find((c) => {
      const fileNameNorm = normalizeKey(c.__fileName.replace(/\.ts$/, ''));
      const fileSlugOnly = normalizeKey(c.__fileName.replace(/\.ts$/, '').replace(/^\d+_/, ''));
      const slugNorm = normalizeKey(c.country_slug || '');
      const nameIdNorm = normalizeKey(c.name_id || '');
      const nameEnNorm = normalizeKey(c.name_en || '');
      return (
        fileNameNorm === normInput ||
        fileSlugOnly === slugOnly ||
        slugNorm === slugOnly ||
        slugNorm === normInput ||
        nameIdNorm === normInput ||
        nameEnNorm === normInput ||
        nameIdNorm === slugOnly ||
        nameEnNorm === slugOnly
      );
    });

    if (matched) {
      cachedCountryMap.set(normInput, matched);
      if (slugOnly) cachedCountryMap.set(slugOnly, matched);
      return buildCountryDetailResponse(request, matched, startedAt);
    }

    return NextResponse.json({ error: 'Country not found', requestedPath: countryPath }, { status: 404 });
  } catch (e: any) {
    console.error('Failed to load country data from PostgreSQL:', e.message);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH() {
  return NextResponse.json(
    createApiErrorPayload(API_ERROR_CODES.countryProfileReadOnly),
    { status: 405 }
  );
}
