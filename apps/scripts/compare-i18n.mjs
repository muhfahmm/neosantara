import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localeRoot = path.resolve(
  __dirname,
  '../src/app/page/paused_menu/terjemahan_paused_menu'
);
const sourceRoot = path.join(localeRoot, 'id');
const localeArgument = process.argv.find((argument) => argument.startsWith('--locale='));
const targetLocale = localeArgument?.slice('--locale='.length) || 'en';
const targetRoot = path.join(localeRoot, targetLocale);
const summaryOnly = process.argv.includes('--summary');

function listJsonFiles(directory) {
  if (!fs.existsSync(directory)) {
    return [];
  }

  return fs.readdirSync(directory, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        return listJsonFiles(entryPath);
      }
      return entry.isFile() && entry.name.endsWith('.json') ? [entryPath] : [];
    });
}

function flatten(value, prefix = '', result = new Map()) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      flatten(item, prefix ? `${prefix}.${index}` : String(index), result);
    });
  } else if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, result);
    }
  } else if (prefix) {
    result.set(prefix, value);
  }
  return result;
}

function placeholderSignature(value) {
  if (typeof value !== 'string') {
    return [];
  }
  return (value.match(/\{\{[^{}]+\}\}|\$\{[^{}]+\}|\{[^{}]+\}|%[sdif]|<\/?[A-Za-z][^>]*>/g) || [])
    .sort();
}

function loadJson(filePath, relativePath, locale) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    console.error(`Invalid ${locale} JSON ${relativePath}: ${error.message}`);
    return undefined;
  }
}

const sourceFiles = listJsonFiles(sourceRoot);
const targetFiles = listJsonFiles(targetRoot);
const sourceByName = new Map(
  sourceFiles.map((filePath) => [path.relative(sourceRoot, filePath), filePath])
);
const targetByName = new Map(
  targetFiles.map((filePath) => [path.relative(targetRoot, filePath), filePath])
);
const allNames = [...new Set([...sourceByName.keys(), ...targetByName.keys()])]
  .sort((left, right) => left.localeCompare(right));
const issues = {
  missingFiles: [],
  extraFiles: [],
  missingKeys: [],
  extraKeys: [],
  emptyValues: [],
  identicalValues: [],
  placeholderMismatches: [],
  invalidJson: [],
};
const fileCounts = [];
let sourceTotal = 0;
let targetTotal = 0;

for (const relativePath of allNames) {
  const sourceFile = sourceByName.get(relativePath);
  const targetFile = targetByName.get(relativePath);
  if (!sourceFile) {
    issues.extraFiles.push(relativePath);
    const targetJson = loadJson(targetFile, relativePath, targetLocale);
    if (targetJson !== undefined) {
      const targetEntries = flatten(targetJson);
      targetTotal += targetEntries.size;
      fileCounts.push({ file: relativePath, id: 0, en: targetEntries.size });
      for (const key of targetEntries.keys()) {
        issues.extraKeys.push(`${relativePath}:${key}`);
      }
    } else {
      issues.invalidJson.push(`${targetLocale}/${relativePath}`);
    }
    continue;
  }
  if (!targetFile) {
    issues.missingFiles.push(relativePath);
    const sourceJson = loadJson(sourceFile, relativePath, 'id');
    if (sourceJson !== undefined) {
      const sourceEntries = flatten(sourceJson);
      sourceTotal += sourceEntries.size;
      fileCounts.push({ file: relativePath, id: sourceEntries.size, en: 0 });
      for (const key of sourceEntries.keys()) {
        issues.missingKeys.push(`${relativePath}:${key}`);
      }
    } else {
      issues.invalidJson.push(`id/${relativePath}`);
    }
    continue;
  }

  const sourceJson = loadJson(sourceFile, relativePath, 'id');
  const targetJson = loadJson(targetFile, relativePath, targetLocale);
  if (sourceJson === undefined || targetJson === undefined) {
    if (sourceJson === undefined) issues.invalidJson.push(`id/${relativePath}`);
    if (targetJson === undefined) issues.invalidJson.push(`${targetLocale}/${relativePath}`);
    continue;
  }

  const sourceEntries = flatten(sourceJson);
  const targetEntries = flatten(targetJson);
  sourceTotal += sourceEntries.size;
  targetTotal += targetEntries.size;
  fileCounts.push({
    file: relativePath,
    id: sourceEntries.size,
    en: targetEntries.size,
  });

  for (const [key, sourceValue] of sourceEntries) {
    if (!targetEntries.has(key)) {
      issues.missingKeys.push(`${relativePath}:${key}`);
      continue;
    }
    const targetValue = targetEntries.get(key);
    if (
      targetValue === null ||
      targetValue === undefined ||
      (typeof targetValue === 'string' && targetValue.trim() === '')
    ) {
      issues.emptyValues.push(`${relativePath}:${key}`);
    }
    if (sourceValue === targetValue) {
      issues.identicalValues.push(`${relativePath}:${key} = ${JSON.stringify(targetValue)}`);
    }
    if (
      JSON.stringify(placeholderSignature(sourceValue)) !==
      JSON.stringify(placeholderSignature(targetValue))
    ) {
      issues.placeholderMismatches.push(`${relativePath}:${key}`);
    }
  }

  for (const key of targetEntries.keys()) {
    if (!sourceEntries.has(key)) {
      issues.extraKeys.push(`${relativePath}:${key}`);
    }
  }
}

for (const relativePath of targetByName.keys()) {
  if (!sourceByName.has(relativePath) && !issues.extraFiles.includes(relativePath)) {
    issues.extraFiles.push(relativePath);
  }
}

console.log(`| File | Jumlah key id | Jumlah key ${targetLocale} | Selisih | Status |`);
console.log('|---|---:|---:|---:|---|');
for (const count of fileCounts) {
  const difference = count.en - count.id;
  console.log(
    `| ${count.file} | ${count.id} | ${count.en} | ${difference} | ${difference === 0 ? 'OK' : 'BERBEDA'} |`
  );
}
console.log(`\nTotal file: id=${sourceFiles.length}, ${targetLocale}=${targetFiles.length}`);
console.log(`Total key: id=${sourceTotal}, ${targetLocale}=${targetTotal}, selisih=${targetTotal - sourceTotal}`);

for (const [label, values] of Object.entries(issues)) {
  console.log(`\n${label} (${values.length})`);
  if (!summaryOnly) {
    for (const value of values) {
      console.log(`- ${value}`);
    }
  }
}

const hasBlockingIssues =
  issues.missingFiles.length > 0 ||
  issues.extraFiles.length > 0 ||
  issues.missingKeys.length > 0 ||
  issues.extraKeys.length > 0 ||
  issues.emptyValues.length > 0 ||
  issues.placeholderMismatches.length > 0 ||
  issues.invalidJson.length > 0;

if (hasBlockingIssues) {
  process.exitCode = 1;
}
