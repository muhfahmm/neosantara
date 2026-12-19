const fs = require('node:fs');
const path = require('node:path');

const localeRoot = path.join(
  __dirname,
  '..',
  'src',
  'app',
  'page',
  'paused_menu',
  'terjemahan_paused_menu'
);

function walkJsonFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkJsonFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      files.push(fullPath);
    }
  }
  return files;
}

function flatten(value, prefix = '', output = {}) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, output);
    }
  } else {
    output[prefix] = value;
  }
  return output;
}

function placeholders(value) {
  if (typeof value !== 'string') return [];
  return (value.match(/\{\{[^{}]+\}\}|\$\{[^{}]+\}|\{[^{}]+\}|%[sd]/g) || []).sort();
}

const languages = process.argv.slice(2);
const selectedLanguages = languages.length > 0 ? languages : ['en', 'ko', 'ar', 'jp', 'ru'];
const idRoot = path.join(localeRoot, 'id');

const idFiles = walkJsonFiles(idRoot).map((file) =>
  path.relative(idRoot, file).replaceAll(path.sep, '/')
);

let exitCode = 0;

for (const language of selectedLanguages) {
  const localeRootForLanguage = path.join(localeRoot, language);
  if (!fs.existsSync(localeRootForLanguage)) {
    console.error(`[${language}] Folder locale tidak ditemukan`);
    exitCode = 1;
    continue;
  }

  const languageFiles = walkJsonFiles(localeRootForLanguage).map((file) =>
    path.relative(localeRootForLanguage, file).replaceAll(path.sep, '/')
  );
  const missingFiles = idFiles.filter((file) => !languageFiles.includes(file));
  const extraFiles = languageFiles.filter((file) => !idFiles.includes(file));
  let missingKeys = [];
  let extraKeys = [];
  let emptyValues = [];
  let identicalValues = [];
  let placeholderMismatches = [];
  let invalidJson = [];

  for (const relativeFile of idFiles) {
    const idPath = path.join(idRoot, relativeFile);
    const languagePath = path.join(localeRootForLanguage, relativeFile);

    let idJson;
    let languageJson;
    try {
      idJson = JSON.parse(fs.readFileSync(idPath, 'utf8'));
    } catch (error) {
      invalidJson.push(`${relativeFile}: id - ${error.message}`);
      continue;
    }

    if (!fs.existsSync(languagePath)) continue;
    try {
      languageJson = JSON.parse(fs.readFileSync(languagePath, 'utf8'));
    } catch (error) {
      invalidJson.push(`${relativeFile}: ${language} - ${error.message}`);
      continue;
    }

    const idValues = flatten(idJson);
    const languageValues = flatten(languageJson);

    for (const key of Object.keys(idValues)) {
      if (!(key in languageValues)) {
        missingKeys.push(`${relativeFile}:${key}`);
        continue;
      }
      const idValue = idValues[key];
      const languageValue = languageValues[key];
      if (typeof languageValue === 'string' && !languageValue.trim()) {
        emptyValues.push(`${relativeFile}:${key}`);
      }
      if (languageValue === idValue) {
        identicalValues.push(`${relativeFile}:${key}`);
      }
      if (JSON.stringify(placeholders(idValue)) !== JSON.stringify(placeholders(languageValue))) {
        placeholderMismatches.push(`${relativeFile}:${key}`);
      }
    }

    for (const key of Object.keys(languageValues)) {
      if (!(key in idValues)) extraKeys.push(`${relativeFile}:${key}`);
    }
  }

  const hasIssues =
    missingFiles.length > 0 ||
    extraFiles.length > 0 ||
    missingKeys.length > 0 ||
    extraKeys.length > 0 ||
    emptyValues.length > 0 ||
    placeholderMismatches.length > 0 ||
    invalidJson.length > 0;

  console.log(`\n[${language}]`);
  console.log(`Files id/locale: ${idFiles.length}/${languageFiles.length}`);
  console.log(`Missing files: ${missingFiles.length}`);
  console.log(`Extra files: ${extraFiles.length}`);
  console.log(`Missing keys: ${missingKeys.length}`);
  console.log(`Extra keys: ${extraKeys.length}`);
  console.log(`Empty values: ${emptyValues.length}`);
  console.log(`Identical values: ${identicalValues.length}`);
  console.log(`Placeholder mismatches: ${placeholderMismatches.length}`);
  console.log(`Invalid JSON: ${invalidJson.length}`);

  if (missingFiles.length) console.log(missingFiles.map((item) => `- missing file: ${item}`).join('\n'));
  if (missingKeys.length) console.log(missingKeys.slice(0, 20).map((item) => `- missing key: ${item}`).join('\n'));
  if (extraKeys.length) console.log(extraKeys.slice(0, 20).map((item) => `- extra key: ${item}`).join('\n'));
  if (emptyValues.length) console.log(emptyValues.slice(0, 20).map((item) => `- empty: ${item}`).join('\n'));
  if (placeholderMismatches.length) {
    console.log(placeholderMismatches.slice(0, 20).map((item) => `- placeholder: ${item}`).join('\n'));
  }
  if (identicalValues.length) {
    console.log(identicalValues.slice(0, 20).map((item) => `- identical: ${item}`).join('\n'));
  }
  if (invalidJson.length) console.log(invalidJson.map((item) => `- invalid: ${item}`).join('\n'));

  if (hasIssues) exitCode = 1;
}

process.exit(exitCode);
