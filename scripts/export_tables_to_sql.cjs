const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require(String.fromCharCode(110, 111, 100, 101, 58, 115, 113, 108, 105, 116, 101));

const dbPath = path.resolve(__dirname, '..', 'apps', 'data', 'neosantara_master.db');
const db = new DatabaseSync(dbPath);

console.log('[Export SQL] Membaca tabel dari SQLite...');

// 1. Ekspor database_kedutaan_besar
function exportEmbassies() {
  const rows = db.prepare('SELECT country_id, country_slug, mitra_no, mitra_country, embassy_type, status FROM database_kedutaan_besar ORDER BY country_id, mitra_no').all();
  console.log(`[Export SQL] database_kedutaan_besar: ${rows.length} baris.`);

  let sql = 'DROP TABLE IF EXISTS database_kedutaan_besar;\n' +
    'CREATE TABLE database_kedutaan_besar (\n' +
    'id SERIAL NOT NULL PRIMARY KEY,\n' +
    'country_id INT NOT NULL,\n' +
    'country_slug VARCHAR(100) NOT NULL,\n' +
    'mitra_no INT NOT NULL,\n' +
    'mitra_country VARCHAR(100) NOT NULL,\n' +
    'embassy_type VARCHAR(100) NOT NULL,\n' +
    'status VARCHAR(50) NOT NULL\n' +
    ');\n' +
    'INSERT INTO database_kedutaan_besar (\n' +
    'country_id, country_slug, mitra_no, mitra_country, embassy_type, status\n' +
    ') VALUES\n';

  const values = rows.map((r, i) => {
    const escapedMitra = r.mitra_country.replace(/'/g, "''");
    return `(${r.country_id}, '${r.country_slug}', ${r.mitra_no}, '${escapedMitra}', '${r.embassy_type}', '${r.status}')`;
  });

  sql += values.join(',\n') + ';\n';
  fs.writeFileSync(path.resolve(__dirname, '..', 'json', '6_database_kedutaan_besar', 'database_kedutaan_besar.pg.sql'), sql, 'utf8');
  console.log('[Export SQL] Berhasil menulis json/6_database_kedutaan_besar/database_kedutaan_besar.pg.sql');
  return sql;
}

// 2. Ekspor database_mitra_perdagangan
function exportTrades() {
  const rows = db.prepare('SELECT country_id, country_slug, mitra_no, mitra_country, trade_type, status FROM database_mitra_perdagangan ORDER BY country_id, mitra_no').all();
  console.log(`[Export SQL] database_mitra_perdagangan: ${rows.length} baris.`);

  let sql = 'DROP TABLE IF EXISTS database_mitra_perdagangan;\n' +
    'CREATE TABLE database_mitra_perdagangan (\n' +
    'id SERIAL NOT NULL PRIMARY KEY,\n' +
    'country_id INT NOT NULL,\n' +
    'country_slug VARCHAR(100) NOT NULL,\n' +
    'mitra_no INT NOT NULL,\n' +
    'mitra_country VARCHAR(100) NOT NULL,\n' +
    'trade_type VARCHAR(100) NOT NULL,\n' +
    'status VARCHAR(50) NOT NULL\n' +
    ');\n' +
    'INSERT INTO database_mitra_perdagangan (\n' +
    'country_id, country_slug, mitra_no, mitra_country, trade_type, status\n' +
    ') VALUES\n';

  const values = rows.map((r, i) => {
    const escapedMitra = r.mitra_country.replace(/'/g, "''");
    return `(${r.country_id}, '${r.country_slug}', ${r.mitra_no}, '${escapedMitra}', '${r.trade_type}', '${r.status}')`;
  });

  sql += values.join(',\n') + ';\n';
  fs.writeFileSync(path.resolve(__dirname, '..', 'json', '9_database_mitra_perdagangan', 'database_mitra_perdagangan.pg.sql'), sql, 'utf8');
  console.log('[Export SQL] Berhasil menulis json/9_database_mitra_perdagangan/database_mitra_perdagangan.pg.sql');
  return sql;
}

// 3. Ekspor database_hubungan_antar_negara
function exportRelations() {
  const rows = db.prepare('SELECT country_id, country_slug, target_country_id, target_country, relation FROM database_hubungan_antar_negara ORDER BY country_id, target_country_id').all();
  console.log(`[Export SQL] database_hubungan_antar_negara: ${rows.length} baris.`);

  let sql = 'DROP TABLE IF EXISTS database_hubungan_antar_negara;\n' +
    'CREATE TABLE database_hubungan_antar_negara (\n' +
    'id SERIAL NOT NULL PRIMARY KEY,\n' +
    'country_id INT NOT NULL,\n' +
    'country_slug VARCHAR(100) NOT NULL,\n' +
    'target_country_id INT NOT NULL,\n' +
    'target_country VARCHAR(100) NOT NULL,\n' +
    'relation INT NOT NULL\n' +
    ');\n-- ========================================================\n' +
    'INSERT INTO database_hubungan_antar_negara (\n' +
    'country_id, country_slug, target_country_id, target_country, relation\n' +
    ') VALUES\n';

  const values = rows.map((r, i) => {
    const escapedTarget = r.target_country.replace(/'/g, "''");
    return `(${r.country_id}, '${r.country_slug}', ${r.target_country_id}, '${escapedTarget}', ${r.relation})`;
  });

  sql += values.join(',\n') + ';\n';
  fs.writeFileSync(path.resolve(__dirname, '..', 'json', '4_database_hubungan_antar_negara', 'database_hubungan_antar_negara.pg.sql'), sql, 'utf8');
  console.log('[Export SQL] Berhasil menulis json/4_database_hubungan_antar_negara/database_hubungan_antar_negara.pg.sql');
  return sql;
}

const embassySql = exportEmbassies();
const tradeSql = exportTrades();
const relationSql = exportRelations();

// 4. Update file json/root.pg.sql
console.log('[Export SQL] Mengupdate json/root.pg.sql...');
const rootPath = path.resolve(__dirname, '..', 'json', 'root.pg.sql');
let rootContent = fs.readFileSync(rootPath, 'utf8');

const sTr = '-- SECTION: json/database_mitra_perdagangan';
const sEmb = '-- SECTION: json/database_kedutaan_besar';
const sRel = '-- SECTION: json/database_hubungan_antar_negara';
const sNext = '-- SECTION: json/database_icbm';

const idxTr = rootContent.indexOf(sTr);
const idxEmb = rootContent.indexOf(sEmb);
const idxRel = rootContent.indexOf(sRel);
const idxNext = rootContent.indexOf(sNext);

if (idxTr !== -1 && idxEmb !== -1 && idxRel !== -1 && idxNext !== -1) {
  const partBefore = rootContent.substring(0, idxTr);
  const partAfter = rootContent.substring(idxNext);

  const newSectionTr = `${sTr}\\database_mitra_perdagangan.pg.sql\n${tradeSql}-- ========================================================\n`;
  const newSectionEmb = `${sEmb}\\database_kedutaan_besar.pg.sql\n${embassySql}-- ========================================================\n`;
  const newSectionRel = `${sRel}\\database_hubungan_antar_negara.pg.sql\n${relationSql}-- ========================================================\n`;

  const newRoot = partBefore + newSectionTr + newSectionEmb + newSectionRel + partAfter;
  fs.writeFileSync(rootPath, newRoot, 'utf8');
  console.log('[Export SQL] Berhasil memperbarui json/root.pg.sql!');
} else {
  console.error('[Export SQL] Gagal menemukan section markers di root.pg.sql!');
}

db.close();
console.log('[Export SQL] Selesai.');
