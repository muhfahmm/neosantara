const fs = require('fs');
const path = require('path');

// 1. Load profiles and target names
const profilesContent = fs.readFileSync(path.resolve(__dirname, '..', 'json', 'semua_fitur_negara', '0_profiles', 'countryProfilesData.ts'), 'utf8');
const eqIdx = profilesContent.indexOf('= [');
const profiles = JSON.parse(profilesContent.substring(eqIdx + 2, profilesContent.lastIndexOf(']') + 1));
const targetNames = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'target_names_212.json'), 'utf8'));

// Build list of 212 countries
const countries = profiles.map((p, idx) => ({
  id: idx + 1,
  slug: p.slug,
  name_id: p.name_id,
  target_name: targetNames[idx],
  religion: p.religion,
  ideology: p.ideology,
  region: getRegion(idx + 1, p.slug)
}));

function getRegion(id, slug) {
  if (id >= 1 && id <= 53) return 'AFRICA';
  if (id >= 54 && id <= 102) return 'ASIA';
  if (id >= 103 && id <= 151) return 'EUROPE';
  if (id >= 152 && id <= 178) return 'NORTH_AMERICA';
  if (id >= 179 && id <= 194) return 'OCEANIA';
  if (id >= 195 && id <= 207) return 'SOUTH_AMERICA';
  if (slug === 'mayotte' || slug === 'reunion') return 'AFRICA';
  if (slug === 'guadeloupe' || slug === 'martinique' || slug === 'bonaire_sint_eustatius_dan_saba') return 'NORTH_AMERICA';
  return 'OTHER';
}

// Major Geopolitical Blocs
const BLOCS = {
  // Western Democratic Alignment
  FIVE_EYES: new Set(['amerika_serikat', 'inggris', 'kanada', 'australia', 'selandia_baru']),
  NATO_ALL: new Set([
    'amerika_serikat', 'inggris', 'kanada', 'prancis', 'jerman', 'italia', 'spanyol', 'belanda',
    'belgia', 'polandia', 'norwegia', 'denmark', 'finlandia', 'swedia', 'portugal', 'yunani',
    'turki', 'republik_rumania', 'ceko', 'hungaria', 'bulgaria', 'slowakia', 'kroasia', 'albania',
    'lithuania', 'slovenia', 'latvia', 'estonia', 'montenegro', 'makedonia_utara', 'islandia', 'luksemburg'
  ]),
  EU_CORE: new Set([
    'jerman', 'prancis', 'italia', 'spanyol', 'belanda', 'belgia', 'austria', 'polandia',
    'swedia', 'denmark', 'finlandia', 'irlandia', 'portugal', 'yunani', 'ceko', 'republik_rumania',
    'hungaria', 'slowakia', 'bulgaria', 'kroasia', 'lithuania', 'slovenia', 'latvia', 'estonia',
    'siprus', 'luksemburg', 'malta'
  ]),
  WESTERN_ALIGNED: new Set([
    'amerika_serikat', 'inggris', 'kanada', 'australia', 'selandia_baru', 'jepang', 'korea_selatan',
    'taiwan', 'israel', 'jerman', 'prancis', 'italia', 'spanyol', 'belanda', 'belgia', 'polandia',
    'norwegia', 'denmark', 'finlandia', 'swedia', 'swiss', 'austria', 'irlandia', 'portugal',
    'ceko', 'hungaria', 'republik_rumania', 'bulgaria', 'slowakia', 'kroasia', 'lithuania', 'latvia',
    'estonia', 'slovenia', 'luksemburg', 'siprus', 'malta', 'islandia', 'albania', 'montenegro',
    'makedonia_utara', 'kosovo', 'bermuda', 'gibraltar', 'greenland', 'kepulauan_faroe', 'puerto_rico',
    'guam', 'samoa_amerika', 'curacao', 'bonaire_sint_eustatius_dan_saba'
  ]),
  NORDIC: new Set(['norwegia', 'swedia', 'denmark', 'finlandia', 'islandia', 'kepulauan_faroe', 'greenland']),
  BALTIC: new Set(['estonia', 'latvia', 'lithuania']),
  EAST_ASIA_DEMOCRACIES: new Set(['jepang', 'korea_selatan', 'taiwan']),

  // Anti-West / Pariah / Sanctioned States / Pro-East
  PARIAH_AXIS: new Set(['korea_utara', 'suriah', 'iran', 'afganistan', 'rusia', 'belarus', 'kuba', 'venezuela', 'nikaragua']),
  PRO_RUSSIA_AXIS: new Set(['rusia', 'belarus', 'suriah', 'iran', 'korea_utara', 'nikaragua', 'kuba', 'venezuela']),
  CSTO: new Set(['rusia', 'belarus', 'kazakhstan', 'kirgizstan', 'tajikistan', 'armenia']),
  POST_SOVIET_CENTRAL_ASIA: new Set(['kazakhstan', 'uzbekistan', 'turkmenistan', 'kirgizstan', 'tajikistan']),

  // Islamic World / OIC (Organisasi Kerja Sama Islam)
  ISLAMIC_WORLD: new Set(profiles.filter(p => p.religion === 'Islam').map(p => p.slug)),
  GCC: new Set(['arab_saudi', 'uni_emirat_arab', 'kuwait', 'qatar', 'oman', 'bahrain']),
  ARAB_CORE: new Set([
    'mesir', 'yordania', 'maroko', 'aljazair', 'tunisia', 'irak', 'lebanon',
    'palestina', 'libya', 'republik_sudan', 'yaman', 'mauritania'
  ]),
  RESISTANCE_AXIS: new Set(['iran', 'suriah', 'yaman', 'lebanon', 'palestina']),

  // ASEAN
  ASEAN: new Set([
    'indonesia', 'malaysia', 'singapura', 'thailand', 'filipina', 'vietnam',
    'brunei', 'kamboja', 'laos', 'myanmar'
  ]),

  // Latin America Blocs
  MERCOSUR: new Set(['brazil', 'argentina', 'uruguay', 'paraguay', 'bolivia']),
  PACIFIC_ALLIANCE: new Set(['meksiko', 'kolombia', 'peru', 'chile']),
  ALBA_LEFT: new Set(['venezuela', 'kuba', 'nikaragua', 'bolivia']),

  // Africa Regional Blocs
  SADC: new Set(['afrika_selatan', 'angola', 'botswana', 'mozambik', 'namibia', 'republik_zambia', 'republik_zimbabwe', 'eswatini', 'lesotho', 'madagaskar', 'mauritius', 'malawi', 'republik_demokratik_kongo', 'republik_tanzania', 'seychelles']),
  ECOWAS: new Set(['nigeria', 'ghana', 'senegal', 'pantai_gading', 'benin', 'togo', 'guinea', 'guinea_bissau', 'liberia', 'sierra_leone', 'gambia', 'tanjung_verde']),
  SAHEL_ALLIANCE: new Set(['mali', 'burkina_faso', 'niger']), // AES junta
  EAST_AFRICA: new Set(['kenya', 'republik_uganda', 'republik_tanzania', 'rwanda', 'burundi', 'sudan_selatan', 'ethiopia', 'somalia', 'djibouti']),
  MAGHREB: new Set(['aljazair', 'maroko', 'tunisia', 'libya', 'mauritania']),

  // Caribbean (CARICOM)
  CARIBBEAN: new Set([
    'jamaika', 'trinidad_dan_tobago', 'bahama', 'barbados', 'saint_lucia', 'grenada',
    'saint_vincent_dan_grenadine', 'antigua_dan_barbuda', 'saint_kitts_dan_nevis', 'dominika',
    'belize', 'guyana', 'suriname', 'haiti', 'republik_dominika', 'curacao', 'bermuda',
    'guadeloupe', 'martinique', 'bonaire_sint_eustatius_dan_saba'
  ]),

  // Pacific Islands Forum
  PACIFIC_ISLANDS: new Set([
    'fiji', 'papua_nugini', 'samoa', 'tonga', 'vanuatu', 'kiribati', 'tuvalu',
    'nauru', 'marshall', 'mikronesia', 'palau', 'guam', 'samoa_amerika', 'tahiti'
  ])
};

const EXPLICIT_PAIRS = new Map();

function setPair(a, b, score) {
  const key1 = `${a}::${b}`;
  const key2 = `${b}::${a}`;
  EXPLICIT_PAIRS.set(key1, score);
  EXPLICIT_PAIRS.set(key2, score);
}

// Global Core Rivalries
setPair('amerika_serikat', 'rusia', 25);
setPair('amerika_serikat', 'korea_utara', 25);
setPair('amerika_serikat', 'iran', 25);
setPair('amerika_serikat', 'suriah', 26);
setPair('amerika_serikat', 'kuba', 28);
setPair('amerika_serikat', 'venezuela', 28);
setPair('amerika_serikat', 'china', 35);
setPair('amerika_serikat', 'belarus', 27);
setPair('amerika_serikat', 'nikaragua', 30);
setPair('amerika_serikat', 'afganistan', 25); // Taliban regime

// Ukraine War & East Europe
setPair('rusia', 'ukraina', 25);
setPair('belarus', 'ukraina', 25);
setPair('rusia', 'polandia', 25);
setPair('rusia', 'estonia', 25);
setPair('rusia', 'latvia', 25);
setPair('rusia', 'lithuania', 25);
setPair('rusia', 'inggris', 25);
setPair('rusia', 'georgia', 26);
setPair('rusia', 'ceko', 28);
setPair('rusia', 'slowakia', 45);
setPair('rusia', 'hungaria', 58);
setPair('rusia', 'moldova', 30);
setPair('rusia', 'jepang', 32);
setPair('rusia', 'korea_selatan', 35);
setPair('rusia', 'jerman', 28);
setPair('rusia', 'prancis', 29);
setPair('rusia', 'kanada', 26);
setPair('rusia', 'australia', 27);

// Korean Peninsula
setPair('korea_utara', 'korea_selatan', 25);
setPair('korea_utara', 'jepang', 25);
setPair('korea_utara', 'inggris', 25);
setPair('korea_utara', 'kanada', 25);
setPair('korea_utara', 'australia', 25);
setPair('korea_utara', 'israel', 25);
setPair('korea_utara', 'ukraina', 25);

// Middle East Tensions
setPair('israel', 'iran', 25);
setPair('israel', 'suriah', 25);
setPair('israel', 'lebanon', 25);
setPair('israel', 'palestina', 25);
setPair('israel', 'yaman', 25);
setPair('israel', 'irak', 25);
setPair('israel', 'aljazair', 25);
setPair('israel', 'libya', 25);
setPair('israel', 'tunisia', 27);
setPair('israel', 'indonesia', 28);
setPair('israel', 'malaysia', 26);
setPair('israel', 'pakistan', 25);
setPair('israel', 'bangladesh', 26);
setPair('israel', 'afganistan', 25);
setPair('israel', 'turki', 32);
setPair('israel', 'qatar', 35);
setPair('israel', 'arab_saudi', 48);
setPair('israel', 'mesir', 62);
setPair('israel', 'yordania', 62);

// Middle East Intra-Rivalries
setPair('arab_saudi', 'iran', 40);
setPair('arab_saudi', 'suriah', 50);
setPair('arab_saudi', 'yaman', 32);
setPair('iran', 'uni_emirat_arab', 42);
setPair('iran', 'bahrain', 34);

// South & East Asia Rivalries
setPair('india', 'pakistan', 25);
setPair('india', 'china', 32);
setPair('pakistan', 'afganistan', 32); // Durand line & TTP cross-border skirmishes
setPair('china', 'taiwan', 25);
setPair('china', 'jepang', 35);
setPair('china', 'filipina', 30);
setPair('china', 'vietnam', 45);

// Caucasus & Balkans
setPair('armenia', 'azerbaijan', 25);
setPair('armenia', 'turki', 30);
setPair('turki', 'yunani', 40);
setPair('turki', 'siprus', 28);
setPair('republik_serbia', 'kosovo', 25);
setPair('albania', 'republik_serbia', 35);
setPair('bosnia_dan_hercegovina', 'republik_serbia', 45);

// Africa Rivalries
setPair('aljazair', 'maroko', 25);
setPair('republik_demokratik_kongo', 'rwanda', 25);
setPair('burundi', 'rwanda', 32);
setPair('ethiopia', 'eritrea', 32);
setPair('ethiopia', 'somalia', 28);
setPair('ethiopia', 'mesir', 30);
setPair('mali', 'prancis', 26);
setPair('burkina_faso', 'prancis', 26);
setPair('niger', 'prancis', 26);

// Latin America Tensions
setPair('venezuela', 'guyana', 25);
setPair('meksiko', 'ekuador', 32);
setPair('argentina', 'venezuela', 30);
setPair('argentina', 'inggris', 45);

// Strong Bilateral Alliances
setPair('amerika_serikat', 'kanada', 85);
setPair('amerika_serikat', 'inggris', 85);
setPair('amerika_serikat', 'israel', 85);
setPair('amerika_serikat', 'australia', 84);
setPair('amerika_serikat', 'jepang', 84);
setPair('amerika_serikat', 'korea_selatan', 83);
setPair('amerika_serikat', 'taiwan', 82);
setPair('amerika_serikat', 'selandia_baru', 80);
setPair('amerika_serikat', 'jerman', 80);
setPair('amerika_serikat', 'prancis', 80);
setPair('amerika_serikat', 'polandia', 83);
setPair('amerika_serikat', 'italia', 79);
setPair('amerika_serikat', 'belanda', 80);
setPair('amerika_serikat', 'norwegia', 80);
setPair('amerika_serikat', 'filipina', 78);
setPair('amerika_serikat', 'puerto_rico', 85);
setPair('amerika_serikat', 'guam', 85);
setPair('amerika_serikat', 'samoa_amerika', 85);

setPair('inggris', 'kanada', 85);
setPair('inggris', 'australia', 85);
setPair('inggris', 'selandia_baru', 85);
setPair('australia', 'selandia_baru', 85);
setPair('prancis', 'jerman', 84);
setPair('belgia', 'belanda', 85);
setPair('belgia', 'luksemburg', 85);
setPair('belanda', 'luksemburg', 85);
setPair('denmark', 'norwegia', 85);
setPair('denmark', 'swedia', 84);
setPair('swedia', 'finlandia', 85);
setPair('norwegia', 'finlandia', 84);
setPair('denmark', 'greenland', 85);
setPair('denmark', 'kepulauan_faroe', 85);
setPair('spanyol', 'portugal', 84);
setPair('italia', 'san_marino', 85);
setPair('italia', 'vatikan', 85);
setPair('prancis', 'monako', 85);
setPair('swiss', 'liechtenstein', 85);
setPair('yunani', 'siprus', 85);

setPair('rusia', 'belarus', 85);
setPair('rusia', 'kazakhstan', 78);
setPair('rusia', 'tajikistan', 80);
setPair('rusia', 'kirgizstan', 79);
setPair('rusia', 'suriah', 84);
setPair('rusia', 'korea_utara', 84);
setPair('rusia', 'iran', 82);
setPair('rusia', 'china', 82);
setPair('rusia', 'republik_serbia', 80);
setPair('rusia', 'kuba', 81);
setPair('rusia', 'venezuela', 81);
setPair('rusia', 'nikaragua', 80);

setPair('china', 'pakistan', 85);
setPair('china', 'korea_utara', 83);
setPair('china', 'kamboja', 82);
setPair('china', 'laos', 81);
setPair('china', 'myanmar', 78);
setPair('china', 'afganistan', 72); // Active embassy, mining deals, diplomatic recognition de facto

setPair('arab_saudi', 'uni_emirat_arab', 82);
setPair('arab_saudi', 'bahrain', 85);
setPair('arab_saudi', 'kuwait', 84);
setPair('arab_saudi', 'mesir', 80);
setPair('arab_saudi', 'yordania', 80);
setPair('turki', 'azerbaijan', 85);
setPair('iran', 'suriah', 85);
setPair('iran', 'lebanon', 82);
setPair('iran', 'yaman', 83);

setPair('india', 'bhutan', 85);
setPair('india', 'nepal', 78);
setPair('india', 'rusia', 78);

setPair('indonesia', 'malaysia', 80);
setPair('indonesia', 'singapura', 80);
setPair('indonesia', 'brunei', 80);
setPair('malaysia', 'singapura', 81);
setPair('malaysia', 'brunei', 84);

setPair('brazil', 'argentina', 76);
setPair('brazil', 'uruguay', 80);
setPair('brazil', 'paraguay', 78);
setPair('argentina', 'uruguay', 82);
setPair('kuba', 'venezuela', 85);
setPair('kuba', 'nikaragua', 82);

setPair('afrika_selatan', 'namibia', 82);
setPair('afrika_selatan', 'botswana', 81);
setPair('afrika_selatan', 'lesotho', 83);
setPair('afrika_selatan', 'eswatini', 82);
setPair('mali', 'burkina_faso', 85);
setPair('mali', 'niger', 85);
setPair('burkina_faso', 'niger', 85);

function pseudoRandom(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function computeRelation(c1, c2) {
  const [slug1, slug2] = [c1.slug, c2.slug].sort();
  const pairKey = `${slug1}::${slug2}`;

  if (EXPLICIT_PAIRS.has(pairKey)) {
    return EXPLICIT_PAIRS.get(pairKey);
  }

  const seed = pseudoRandom(pairKey);
  const variance = (seed % 7) - 3; // -3 to +3

  // Overseas territories
  const frenchTerritories = new Set(['mayotte', 'reunion', 'guadeloupe', 'martinique', 'guiana_prancis']);
  if (frenchTerritories.has(c1.slug) && c2.slug === 'prancis') return 85;
  if (frenchTerritories.has(c2.slug) && c1.slug === 'prancis') return 85;
  if (frenchTerritories.has(c1.slug) && frenchTerritories.has(c2.slug)) return 82;

  if (c1.slug === 'bonaire_sint_eustatius_dan_saba' && c2.slug === 'belanda') return 85;
  if (c2.slug === 'bonaire_sint_eustatius_dan_saba' && c1.slug === 'belanda') return 85;
  if (c1.slug === 'curacao' && c2.slug === 'belanda') return 82;
  if (c2.slug === 'curacao' && c1.slug === 'belanda') return 82;

  const usTerritories = new Set(['puerto_rico', 'guam', 'samoa_amerika']);
  if (usTerritories.has(c1.slug) && c2.slug === 'amerika_serikat') return 85;
  if (usTerritories.has(c2.slug) && c1.slug === 'amerika_serikat') return 85;
  if (usTerritories.has(c1.slug) && usTerritories.has(c2.slug)) return 82;

  if ((c1.slug === 'bermuda' || c1.slug === 'gibraltar') && c2.slug === 'inggris') return 85;
  if ((c2.slug === 'bermuda' || c2.slug === 'gibraltar') && c1.slug === 'inggris') return 85;

  // 1. AFGHANISTAN GEOPOLITICAL PROFILE (Taliban Emirate)
  const isAfg1 = c1.slug === 'afganistan';
  const isAfg2 = c2.slug === 'afganistan';
  if (isAfg1 || isAfg2) {
    const other = isAfg1 ? c2 : c1;

    // A. Western Aligned Powers / NATO members: Sangat Buruk / Buruk (25 - 35)
    // Invading coalition, non-recognition, sanctions, frozen central bank reserves
    if (BLOCS.WESTERN_ALIGNED.has(other.slug) || BLOCS.NATO_ALL.has(other.slug)) {
      return Math.max(25, 27 + (seed % 7)); // 27 - 33 (Buruk / Sangat Buruk)
    }

    // B. Israel: 25 (Sangat Buruk)
    if (other.slug === 'israel') return 25;

    // C. Neighbors & Regional Partners
    // China, Russia, Iran: Warm pragmatic ties (68 - 76)
    if (other.slug === 'china') return 72;
    if (other.slug === 'rusia') return 70;
    if (other.slug === 'iran') return 68; // Neighbor, shared border/trade, some water friction
    if (other.slug === 'pakistan') return 32; // Durand line border clashes / TTP
    if (other.slug === 'tajikistan') return 48; // Emomali Rahmon criticizes Taliban, border guarded
    if (other.slug === 'uzbekistan' || other.slug === 'turkmenistan') return 68; // Power grid & rail deals
    if (other.slug === 'qatar') return 78; // Doha political office & intermediary
    if (other.slug === 'turki') return 67; // Active humanitarian & embassy ties
    if (other.slug === 'uni_emirat_arab') return 72; // Manages Kabul airport, accepted credentials

    // D. Islamic World (OIC): Hangat / Baik (66 - 74)
    if (BLOCS.ISLAMIC_WORLD.has(other.slug)) {
      return Math.max(66, Math.min(76, 68 + (seed % 7))); // 68 - 74 (Baik / Hijau)
    }

    // E. Global South / Non-Western distant countries: Netral (46 - 55)
    return Math.max(45, Math.min(58, 50 + (seed % 9) - 4));
  }

  // 2. WESTERN POWERS VS RESISTANCE / PARIAH / JUNTAS
  if (
    (BLOCS.WESTERN_ALIGNED.has(c1.slug) && (BLOCS.PRO_RUSSIA_AXIS.has(c2.slug) || BLOCS.SAHEL_ALLIANCE.has(c2.slug))) ||
    (BLOCS.WESTERN_ALIGNED.has(c2.slug) && (BLOCS.PRO_RUSSIA_AXIS.has(c1.slug) || BLOCS.SAHEL_ALLIANCE.has(c1.slug)))
  ) {
    return Math.max(25, 28 + (seed % 8)); // 28 - 35 (Buruk / Merah)
  }

  // Resistance axis vs Five Eyes / Israel
  if (
    (BLOCS.RESISTANCE_AXIS.has(c1.slug) && (BLOCS.FIVE_EYES.has(c2.slug) || c2.slug === 'israel')) ||
    (BLOCS.RESISTANCE_AXIS.has(c2.slug) && (BLOCS.FIVE_EYES.has(c1.slug) || c1.slug === 'israel'))
  ) {
    return Math.max(25, 25 + (seed % 4)); // 25 - 28 (Sangat Buruk)
  }

  // 3. INTRA-BLOC VERY GOOD RELATIONS (80 - 85)
  if (BLOCS.EU_CORE.has(c1.slug) && BLOCS.EU_CORE.has(c2.slug)) {
    return 80 + (seed % 5);
  }
  if (BLOCS.NORDIC.has(c1.slug) && BLOCS.NORDIC.has(c2.slug)) {
    return 82 + (seed % 4);
  }
  if (BLOCS.BALTIC.has(c1.slug) && BLOCS.BALTIC.has(c2.slug)) {
    return 83 + (seed % 3);
  }
  if (BLOCS.FIVE_EYES.has(c1.slug) && BLOCS.FIVE_EYES.has(c2.slug)) {
    return 83 + (seed % 3);
  }
  if ((BLOCS.FIVE_EYES.has(c1.slug) || BLOCS.NATO_ALL.has(c1.slug)) && (BLOCS.FIVE_EYES.has(c2.slug) || BLOCS.NATO_ALL.has(c2.slug))) {
    return 74 + (seed % 8);
  }
  if (BLOCS.EAST_ASIA_DEMOCRACIES.has(c1.slug) && (BLOCS.FIVE_EYES.has(c2.slug) || BLOCS.EU_CORE.has(c2.slug))) {
    return 74 + (seed % 8);
  }
  if (BLOCS.EAST_ASIA_DEMOCRACIES.has(c2.slug) && (BLOCS.FIVE_EYES.has(c1.slug) || BLOCS.EU_CORE.has(c1.slug))) {
    return 74 + (seed % 8);
  }
  if ((c1.slug === 'jepang' && c2.slug === 'korea_selatan') || (c2.slug === 'jepang' && c1.slug === 'korea_selatan')) {
    return 67;
  }

  // ASEAN
  if (BLOCS.ASEAN.has(c1.slug) && BLOCS.ASEAN.has(c2.slug)) {
    return 75 + (seed % 8);
  }
  if ((c1.slug === 'republik_timor_leste' && BLOCS.ASEAN.has(c2.slug)) || (c2.slug === 'republik_timor_leste' && BLOCS.ASEAN.has(c1.slug))) {
    return 73 + (seed % 6);
  }

  // GCC & Arab Core
  if (BLOCS.GCC.has(c1.slug) && BLOCS.GCC.has(c2.slug)) {
    return 78 + (seed % 7);
  }
  if (BLOCS.ARAB_CORE.has(c1.slug) && BLOCS.ARAB_CORE.has(c2.slug)) {
    return 70 + (seed % 9);
  }
  if (BLOCS.GCC.has(c1.slug) && BLOCS.ARAB_CORE.has(c2.slug)) {
    return 71 + (seed % 8);
  }
  if (BLOCS.GCC.has(c2.slug) && BLOCS.ARAB_CORE.has(c1.slug)) {
    return 71 + (seed % 8);
  }

  // Islamic solidarity general boost (OIC members)
  if (BLOCS.ISLAMIC_WORLD.has(c1.slug) && BLOCS.ISLAMIC_WORLD.has(c2.slug)) {
    return 68 + (seed % 8); // 68 - 75 (Baik / Hijau)
  }

  // Latin America Blocs
  if (BLOCS.MERCOSUR.has(c1.slug) && BLOCS.MERCOSUR.has(c2.slug)) {
    return 73 + (seed % 8);
  }
  if (BLOCS.PACIFIC_ALLIANCE.has(c1.slug) && BLOCS.PACIFIC_ALLIANCE.has(c2.slug)) {
    return 74 + (seed % 7);
  }
  if (BLOCS.ALBA_LEFT.has(c1.slug) && BLOCS.ALBA_LEFT.has(c2.slug)) {
    return 80 + (seed % 5);
  }

  // African Sub-regional Blocs
  if (BLOCS.SADC.has(c1.slug) && BLOCS.SADC.has(c2.slug)) {
    return 72 + (seed % 9);
  }
  if (BLOCS.ECOWAS.has(c1.slug) && BLOCS.ECOWAS.has(c2.slug)) {
    return 71 + (seed % 9);
  }
  if (BLOCS.EAST_AFRICA.has(c1.slug) && BLOCS.EAST_AFRICA.has(c2.slug)) {
    return 70 + (seed % 9);
  }
  if (BLOCS.MAGHREB.has(c1.slug) && BLOCS.MAGHREB.has(c2.slug)) {
    return 68 + (seed % 8);
  }

  // Caribbean & Pacific
  if (BLOCS.CARIBBEAN.has(c1.slug) && BLOCS.CARIBBEAN.has(c2.slug)) {
    return 75 + (seed % 9);
  }
  if (BLOCS.PACIFIC_ISLANDS.has(c1.slug) && BLOCS.PACIFIC_ISLANDS.has(c2.slug)) {
    return 76 + (seed % 8);
  }
  if (BLOCS.PACIFIC_ISLANDS.has(c1.slug) && (c2.slug === 'australia' || c2.slug === 'selandia_baru')) {
    return 76 + (seed % 7);
  }
  if (BLOCS.PACIFIC_ISLANDS.has(c2.slug) && (c1.slug === 'australia' || c1.slug === 'selandia_baru')) {
    return 76 + (seed % 7);
  }

  // 4. GENERAL BASELINE
  let baseScore = 52;
  if (c1.region === c2.region) {
    baseScore = 60;
  }

  if (c1.ideology === c2.ideology) {
    baseScore += 5;
  } else if (
    (c1.ideology === 'Komunisme' && (c2.ideology === 'Kapitalisme' || c2.ideology === 'Liberalisme')) ||
    (c2.ideology === 'Komunisme' && (c1.ideology === 'Kapitalisme' || c1.ideology === 'Liberalisme'))
  ) {
    baseScore -= 12;
  }

  if (c1.religion === c2.religion && c1.religion !== 'Ateisme') {
    baseScore += 4;
  }

  let finalScore = baseScore + variance;
  finalScore = Math.max(25, Math.min(85, finalScore));
  return finalScore;
}

console.log('Building bilateral matrix...');
const matrix = Array.from({ length: 213 }, () => Array(213).fill(0));

for (let i = 1; i <= 212; i++) {
  for (let j = i + 1; j <= 212; j++) {
    const rel = computeRelation(countries[i - 1], countries[j - 1]);
    matrix[i][j] = rel;
    matrix[j][i] = rel;
  }
}

// Ensure every single country has bad (<40), neutral (41-65), good (66-80), and very good (81-85)
console.log('Auditing diversity across all 212 countries...');
for (let i = 1; i <= 212; i++) {
  const c = countries[i - 1];
  let vBad = 0, bad = 0, neutral = 0, good = 0, vGood = 0;
  for (let j = 1; j <= 212; j++) {
    if (i === j) continue;
    const r = matrix[i][j];
    if (r <= 25) vBad++;
    else if (r <= 40) bad++;
    else if (r <= 65) neutral++;
    else if (r <= 80) good++;
    else vGood++;
  }

  if (vBad + bad === 0) {
    const targetsToCold = [];
    if (c.ideology === 'Demokrasi' || c.ideology === 'Kapitalisme' || c.ideology === 'Liberalisme') {
      targetsToCold.push('korea_utara', 'suriah', 'iran', 'afganistan');
    } else if (c.ideology === 'Komunisme' || c.ideology === 'Sosialisme') {
      targetsToCold.push('israel', 'amerika_serikat');
    } else {
      targetsToCold.push('korea_utara', 'suriah', 'afganistan');
    }

    for (const tSlug of targetsToCold) {
      const targetCountry = countries.find(x => x.slug === tSlug);
      if (targetCountry && targetCountry.id !== i) {
        const j = targetCountry.id;
        const seed = pseudoRandom(`${c.slug}::${targetCountry.slug}`);
        const newScore = 28 + (seed % 10);
        matrix[i][j] = newScore;
        matrix[j][i] = newScore;
      }
    }
  }

  let currentVGood = 0;
  for (let j = 1; j <= 212; j++) {
    if (i === j) continue;
    if (matrix[i][j] >= 81) currentVGood++;
  }

  if (currentVGood === 0) {
    let bestJ = -1;
    let bestScore = -1;
    for (let j = 1; j <= 212; j++) {
      if (i === j) continue;
      if (matrix[i][j] > bestScore && countries[j - 1].region === c.region) {
        bestScore = matrix[i][j];
        bestJ = j;
      }
    }
    if (bestJ !== -1) {
      const seed = pseudoRandom(`${c.slug}::${countries[bestJ - 1].slug}`);
      const newScore = 81 + (seed % 4);
      matrix[i][bestJ] = newScore;
      matrix[bestJ][i] = newScore;
    }
  }
}

// Final verification
let totalVBad = 0, totalBad = 0, totalNeutral = 0, totalGood = 0, totalVGood = 0;
let minOverall = 999, maxOverall = -999;
for (let i = 1; i <= 212; i++) {
  for (let j = 1; j <= 212; j++) {
    if (i === j) continue;
    const r = matrix[i][j];
    if (r < minOverall) minOverall = r;
    if (r > maxOverall) maxOverall = r;
    if (r <= 25) totalVBad++;
    else if (r <= 40) totalBad++;
    else if (r <= 65) totalNeutral++;
    else if (r <= 80) totalGood++;
    else totalVGood++;
  }
}

console.log('--- FINAL AUDIT RESULTS ---');
console.log('Min score:', minOverall, '(>= 25)');
console.log('Max score:', maxOverall, '(<= 85)');
console.log('Distribution:');
console.log('  0 - 25 (Sangat Buruk):', totalVBad);
console.log(' 26 - 40 (Buruk):', totalBad);
console.log(' 41 - 65 (Netral):', totalNeutral);
console.log(' 66 - 80 (Baik):', totalGood);
console.log(' 81 - 85 (Sangat Baik):', totalVGood);

// Print Afghanistan stats
const afgId = countries.find(c => c.slug === 'afganistan').id;
let afgVBad = 0, afgBad = 0, afgNeutral = 0, afgGood = 0, afgVGood = 0;
for (let j = 1; j <= 212; j++) {
  if (j === afgId) continue;
  const r = matrix[afgId][j];
  if (r <= 25) afgVBad++;
  else if (r <= 40) afgBad++;
  else if (r <= 65) afgNeutral++;
  else if (r <= 80) afgGood++;
  else afgVGood++;
}
console.log('AFGHANISTAN STATS:');
console.log({ veryBad: afgVBad, bad: afgBad, neutral: afgNeutral, good: afgGood, veryGood: afgVGood });

// Write SQL
console.log('Writing database_hubungan_antar_negara.pg.sql...');
const sqlHeader = `DROP TABLE IF EXISTS database_hubungan_antar_negara;
CREATE TABLE database_hubungan_antar_negara (
id SERIAL NOT NULL PRIMARY KEY,
country_id INT NOT NULL,
country_slug VARCHAR(100) NOT NULL,
target_country_id INT NOT NULL,
target_country VARCHAR(100) NOT NULL,
relation INT NOT NULL
);
-- ========================================================
-- Realistic Geopolitical Bilateral Relations (212 countries)
-- Strict range: 25 to 85 (Baseline Game Start)
-- Symmetric relations: relation(A, B) == relation(B, A)
-- Rich geopolitical variance (Cold war, Western bloc, Islamic world, regional treaties)
INSERT INTO database_hubungan_antar_negara (
country_id, country_slug, target_country_id, target_country, relation
) VALUES\n`;

const rows = [];
for (let i = 1; i <= 212; i++) {
  const c1 = countries[i - 1];
  for (let j = 1; j <= 212; j++) {
    if (i === j) continue;
    const c2 = countries[j - 1];
    const rel = matrix[i][j];
    const safeTarget = c2.target_name.replace(/'/g, "''");
    rows.push(`(${c1.id}, '${c1.slug}', ${c2.id}, '${safeTarget}', ${rel})`);
  }
}

const fullSql = sqlHeader + rows.join(',\n') + ';\n';
const outPath = path.resolve(__dirname, '..', 'json', '4_database_hubungan_antar_negara', 'database_hubungan_antar_negara.pg.sql');
fs.writeFileSync(outPath, fullSql, 'utf8');
console.log('Successfully wrote', rows.length, 'rows to', outPath);
