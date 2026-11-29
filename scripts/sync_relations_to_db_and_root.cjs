const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require(String.fromCharCode(110, 111, 100, 101, 58, 115, 113, 108, 105, 116, 101));

const sqlPath = path.resolve(__dirname, '..', 'json', '4_database_hubungan_antar_negara', 'database_hubungan_antar_negara.pg.sql');
const sqlContent = fs.readFileSync(sqlPath, 'utf8');

const valuesMatch = sqlContent.match(/\) VALUES\s*([\s\S]*?);\s*$/);
if (!valuesMatch) {
  console.error('Values not matched!');
  process.exit(1);
}

const rawValues = valuesMatch[1];
const rowRegex = /\((\d+),\s*'([^']+)',\s*(\d+),\s*'([^']+)',\s*(\d+)\)/g;

const dbPaths = [
  path.resolve(__dirname, '..', 'apps', 'data', 'neosantara_master.db'),
  path.resolve(__dirname, '..', 'data', 'neosantara_master.db')
];

dbPaths.forEach(dbPath => {
  if (!fs.existsSync(dbPath)) return;
  console.log('Updating SQLite database at:', dbPath);
  const db = new DatabaseSync(dbPath);
  db.exec('BEGIN TRANSACTION;');
  db.exec('DROP TABLE IF EXISTS database_hubungan_antar_negara;');
  db.exec(`CREATE TABLE database_hubungan_antar_negara (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    country_id INTEGER NOT NULL,
    country_slug TEXT NOT NULL,
    target_country_id INTEGER NOT NULL,
    target_country TEXT NOT NULL,
    relation INTEGER NOT NULL
  );`);

  const insertStmt = db.prepare(`INSERT INTO database_hubungan_antar_negara (
    country_id, country_slug, target_country_id, target_country, relation
  ) VALUES (?, ?, ?, ?, ?)`);

  let count = 0;
  let match;
  while ((match = rowRegex.exec(rawValues)) !== null) {
    insertStmt.run(
      parseInt(match[1]),
      match[2],
      parseInt(match[3]),
      match[4],
      parseInt(match[5])
    );
    count++;
  }
  db.exec('COMMIT;');
  console.log('Successfully inserted', count, 'rows into database_hubungan_antar_negara in', dbPath);
  db.close();
});

// Update SECTION di root.pg.sql
console.log('Updating root.pg.sql...');
const rootPath = path.resolve(__dirname, '..', 'json', 'root.pg.sql');
let rootContent = fs.readFileSync(rootPath, 'utf8');

const sRel = '-- SECTION: json/database_hubungan_antar_negara';
const sNext = '-- SECTION: json/database_icbm';

const idxRel = rootContent.indexOf(sRel);
const idxNext = rootContent.indexOf(sNext);

if (idxRel !== -1 && idxNext !== -1) {
  const partBefore = rootContent.substring(0, idxRel);
  const partAfter = rootContent.substring(idxNext);
  const newSectionRel = `${sRel}\\database_hubungan_antar_negara.pg.sql\n${sqlContent}-- ========================================================\n`;
  fs.writeFileSync(rootPath, partBefore + newSectionRel + partAfter, 'utf8');
  console.log('Successfully updated root.pg.sql with new relations data!');
} else {
  console.error('Failed to locate SECTION markers in root.pg.sql');
}
