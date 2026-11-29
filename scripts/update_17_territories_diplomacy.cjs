const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require(String.fromCharCode(110, 111, 100, 101, 58, 115, 113, 108, 105, 116, 101));

// Daftar 17 negara teritori otonom & dependensi
const list17 = [
  'bermuda', 'gibraltar', 'guadeloupe', 'guiana_prancis', 'martinique', 'mayotte', 'reunion', 'tahiti',
  'guam', 'puerto_rico', 'samoa_amerika', 'greenland', 'kepulauan_faroe',
  'curacao', 'bonaire_sint_eustatius_dan_saba', 'hong_kong', 'makau'
];

// Pemetaan negara induk masing-masing
const indukMap = {
  'bermuda': 'inggris',
  'gibraltar': 'inggris',
  'guadeloupe': 'prancis',
  'guiana_prancis': 'prancis',
  'martinique': 'prancis',
  'mayotte': 'prancis',
  'reunion': 'prancis',
  'tahiti': 'prancis',
  'guam': 'amerika_serikat',
  'puerto_rico': 'amerika_serikat',
  'samoa_amerika': 'amerika_serikat',
  'greenland': 'denmark',
  'kepulauan_faroe': 'denmark',
  'curacao': 'belanda',
  'bonaire_sint_eustatius_dan_saba': 'belanda',
  'hong_kong': 'china',
  'makau': 'china'
};

const indukList = Array.from(new Set(Object.values(indukMap)));
const all23 = Array.from(new Set([...list17, ...indukList]));

console.log('--- MEMULAI UPDATE HUBUNGAN DIPLOMATIK, KEDUTAAN & PERDAGANGAN ---');
console.log('17 Teritori:', list17);
console.log('6 Negara Induk:', indukList);

// 1. Buka database SQLite neosantara_master.db
const dbPaths = [
  path.resolve(__dirname, '..', 'apps', 'data', 'neosantara_master.db'),
  path.resolve(__dirname, '..', 'data', 'neosantara_master.db')
];

dbPaths.forEach(dbPath => {
  if (!fs.existsSync(dbPath)) return;
  console.log('\n[SQLite] Mengupdate database:', dbPath);
  const db = new DatabaseSync(dbPath);

  const profiles = db.prepare('SELECT id, country_slug, name_id FROM database_profiles_negara').all();
  const profileMap = new Map(profiles.map(p => [p.country_slug, p]));

  // A. Pastikan hubungan bilateral di database_hubungan_antar_negara bernilai tinggi (95 untuk induk, 90 untuk sesama teritori)
  const updateRel = db.prepare(`
    UPDATE database_hubungan_antar_negara 
    SET relation = ? 
    WHERE country_slug = ? AND LOWER(target_country) = ?
  `);

  let relUpdated = 0;
  for (const a of all23) {
    for (const b of all23) {
      if (a === b) continue;
      const bProfile = profileMap.get(b);
      if (!bProfile) continue;
      const bNameLower = bProfile.name_id.toLowerCase();
      const isIndukTeritori = (indukMap[a] === b || indukMap[b] === a);
      const targetScore = isIndukTeritori ? 95 : 90;
      updateRel.run(targetScore, a, bNameLower);
      relUpdated++;
    }
  }
  console.log(`[SQLite] Update database_hubungan_antar_negara: ${relUpdated} baris relasi disetel ke 90-95.`);

  // B. Kedutaan Besar di database_kedutaan_besar
  // Kumpulkan kedutaan eksisting
  const existingEmbassies = new Set();
  const allEmbassies = db.prepare('SELECT country_slug, LOWER(mitra_country) as mitra FROM database_kedutaan_besar').all();
  allEmbassies.forEach(e => existingEmbassies.add(e.country_slug + '->' + e.mitra));

  // Ambil mitra_no max per country
  const maxMitraNoEmb = new Map();
  const embNos = db.prepare('SELECT country_slug, MAX(mitra_no) as max_no FROM database_kedutaan_besar GROUP BY country_slug').all();
  embNos.forEach(e => maxMitraNoEmb.set(e.country_slug, e.max_no || 0));

  const insertEmb = db.prepare(`
    INSERT INTO database_kedutaan_besar (country_id, country_slug, mitra_no, mitra_country, embassy_type, status)
    VALUES (?, ?, ?, ?, 'Kedutaan Besar', 'Aktif')
  `);

  let embAdded = 0;
  for (const a of all23) {
    const aProfile = profileMap.get(a);
    if (!aProfile) continue;

    for (const b of all23) {
      if (a === b) continue;
      const bProfile = profileMap.get(b);
      if (!bProfile) continue;
      const key = a + '->' + bProfile.name_id.toLowerCase();

      if (!existingEmbassies.has(key)) {
        const nextNo = (maxMitraNoEmb.get(a) || 0) + 1;
        maxMitraNoEmb.set(a, nextNo);
        insertEmb.run(aProfile.id, a, nextNo, bProfile.name_id);
        existingEmbassies.add(key);
        embAdded++;
      }
    }
  }
  console.log(`[SQLite] Insert database_kedutaan_besar: ${embAdded} kedutaan baru ditambahkan.`);

  // C. Mitra Perdagangan di database_mitra_perdagangan
  const existingTrades = new Set();
  const allTrades = db.prepare('SELECT country_slug, LOWER(mitra_country) as mitra FROM database_mitra_perdagangan').all();
  allTrades.forEach(t => existingTrades.add(t.country_slug + '->' + t.mitra));

  const maxMitraNoTr = new Map();
  const trNos = db.prepare('SELECT country_slug, MAX(mitra_no) as max_no FROM database_mitra_perdagangan GROUP BY country_slug').all();
  trNos.forEach(t => maxMitraNoTr.set(t.country_slug, t.max_no || 0));

  const insertTr = db.prepare(`
    INSERT INTO database_mitra_perdagangan (country_id, country_slug, mitra_no, mitra_country, trade_type, status)
    VALUES (?, ?, ?, ?, 'Perdagangan', 'Aktif')
  `);

  let trAdded = 0;
  for (const a of all23) {
    const aProfile = profileMap.get(a);
    if (!aProfile) continue;

    for (const b of all23) {
      if (a === b) continue;
      const bProfile = profileMap.get(b);
      if (!bProfile) continue;
      const key = a + '->' + bProfile.name_id.toLowerCase();

      if (!existingTrades.has(key)) {
        const nextNo = (maxMitraNoTr.get(a) || 0) + 1;
        maxMitraNoTr.set(a, nextNo);
        insertTr.run(aProfile.id, a, nextNo, bProfile.name_id);
        existingTrades.add(key);
        trAdded++;
      }
    }
  }
  console.log(`[SQLite] Insert database_mitra_perdagangan: ${trAdded} perjanjian dagang baru ditambahkan.`);

  db.close();
});

console.log('\n[SQLite] Selesai memperbarui database SQLite.');
