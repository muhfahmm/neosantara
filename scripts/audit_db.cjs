const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');

const db = new DatabaseSync('apps/data/neosantara_master.db');
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();

console.log('TOTAL TABEL:', tables.length);
tables.forEach(t => {
  const count = db.prepare(`SELECT COUNT(*) as c FROM "${t.name}"`).get().c;
  const cols = db.prepare(`PRAGMA table_info("${t.name}")`).all().map(c => c.name);
  console.log(`- ${t.name} (${count} baris)`);
  console.log(`    Kolom: [${cols.slice(0, 8).join(', ')}]`);
});
