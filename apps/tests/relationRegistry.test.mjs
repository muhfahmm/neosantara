import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  getBaseRelationValue,
  hasBaseRelationDataForPair,
  setBaseRelationData,
} from '../../json/4_database_hubungan_antar_negara/relationsRegistry.ts';

const relationSql = readFileSync(
  new URL('../../json/4_database_hubungan_antar_negara/database_hubungan_antar_negara.pg.sql', import.meta.url),
  'utf8',
);

function normalizeCountry(value) {
  return value
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

test('unknown country pairs use neutral relation instead of fabricated scores', () => {
  assert.equal(getBaseRelationValue('unknown country a', 'unknown country b'), 50);
});

test('relation seed contains one valid, matching value for every bilateral country pair', () => {
  const rows = Array.from(
    relationSql.matchAll(/\((\d+),\s*'([^']+)',\s*(\d+),\s*'([^']+)',\s*(\d+)\)/g),
    (match) => ({
      country_slug: match[2],
      target_country: match[4],
      relation: Number(match[5]),
    }),
  );
  const relations = new Map();
  const countries = new Set();

  for (const row of rows) {
    const source = normalizeCountry(row.country_slug);
    const target = normalizeCountry(row.target_country);
    countries.add(source);
    assert.ok(Number.isInteger(row.relation) && row.relation >= 0 && row.relation <= 100);
    assert.ok(!relations.has(`${source}:${target}`), `duplicate relation ${source} -> ${target}`);
    relations.set(`${source}:${target}`, row.relation);
  }

  assert.equal(rows.length, countries.size * (countries.size - 1));
  for (const [key, relation] of relations) {
    const separator = key.indexOf(':');
    const source = key.slice(0, separator);
    const target = key.slice(separator + 1);
    assert.equal(relations.get(`${target}:${source}`), relation, `asymmetric relation ${source} <-> ${target}`);
  }

  setBaseRelationData(rows);
  assert.equal(
    getBaseRelationValue('afrika selatan', 'aljazair'),
    getBaseRelationValue('aljazair', 'afrika selatan'),
  );
  assert.equal(getBaseRelationValue('afrika selatan', 'afrika_selatan'), 100);
  assert.equal(hasBaseRelationDataForPair('afrika selatan', 'aljazair'), true);

  assert.throws(
    () => setBaseRelationData([{ country_slug: 'afrika_selatan', target_country: 'aljazair', relation: 61 }]),
    /incomplete relations/,
  );
  assert.equal(getBaseRelationValue('afrika selatan', 'aljazair'), 61);
});
