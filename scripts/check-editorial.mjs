import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();

const SCAN_DIRS = [
  'app',
  'components',
  'constants',
  'data',
  'lib',
  'stores',
  'utils',
  'ios-widgets',
  'plugins',
  'supabase',
  'web-promo',
];

const EXCLUDED_SEGMENTS = new Set([
  'node_modules',
  '.git',
  'android',
  '.expo',
]);

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.html',
  '.css',
  '.svg',
  '.swift',
  '.m',
  '.h',
  '.sql',
  '.json',
  '.md',
  '.toml',
]);

// Matches actual Unicode emoji codepoints/variation selectors in UTF-8 source text.
// Preserves ASCII `\uXXXX` escape-sequence decoders such as LEGACY_REACTION_KEYS in chat.tsx.
const EMOJI_CODEPOINT_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/u;
const SPARKLES_REGEX = /\bSparkles\b/i;
const ABSOLUTE_FILL_OBJECT_REGEX = /\bStyleSheet\.absoluteFillObject\b/;
const ABSOLUTE_FILL_REGEX = /\bStyleSheet\.absoluteFill(?!Object)\b/;

function collectSourceFiles(dirPath) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (EXCLUDED_SEGMENTS.has(entry.name)) continue;

    const fullPath = path.join(dirPath, entry.name);
    const relPath = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');

    if (relPath === 'web-promo/dist' || relPath.startsWith('web-promo/dist/')) {
      continue;
    }

    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      results.push({ fullPath, relPath });
    }
  }

  return results;
}

function findLineNumber(text, index) {
  if (index < 0) return 1;
  return text.slice(0, index).split('\n').length;
}

function run() {
  const files = SCAN_DIRS.flatMap((dir) => collectSourceFiles(path.join(ROOT_DIR, dir)));

  const emojiViolations = [];
  const sparklesViolations = [];
  const absoluteFillObjectViolations = [];
  const absoluteFillViolations = [];
  const tokenViolations = [];

  for (const { fullPath, relPath } of files) {
    const content = fs.readFileSync(fullPath, 'utf8');

    const emojiMatch = EMOJI_CODEPOINT_REGEX.exec(content);
    if (emojiMatch) {
      const cp = emojiMatch[0].codePointAt(0)?.toString(16).toUpperCase() || 'unknown';
      const line = findLineNumber(content, emojiMatch.index);
      emojiViolations.push(`${relPath}:${line} (U+${cp})`);
    }

    // web-promo/build.mjs contains its own Sparkles guard regex and log string
    if (relPath !== 'web-promo/build.mjs') {
      const sparklesMatch = SPARKLES_REGEX.exec(content);
      if (sparklesMatch) {
        const line = findLineNumber(content, sparklesMatch.index);
        sparklesViolations.push(`${relPath}:${line}`);
      }
    }

    const absObjMatch = ABSOLUTE_FILL_OBJECT_REGEX.exec(content);
    if (absObjMatch) {
      const line = findLineNumber(content, absObjMatch.index);
      absoluteFillObjectViolations.push(`${relPath}:${line}`);
    }

    const absMatch = ABSOLUTE_FILL_REGEX.exec(content);
    if (absMatch) {
      const line = findLineNumber(content, absMatch.index);
      absoluteFillViolations.push(`${relPath}:${line}`);
    }
  }

  const tokenChecks = [
    { file: 'constants/theme.ts', tokens: ['#FDF8F8', '#BD5568'] },
    { file: 'web-promo/styles.css', tokens: ['#FDF8F8', '#BD5568'] },
  ];

  for (const { file, tokens } of tokenChecks) {
    const full = path.join(ROOT_DIR, file);
    if (!fs.existsSync(full)) {
      tokenViolations.push(`${file}: file missing`);
      continue;
    }
    const upper = fs.readFileSync(full, 'utf8').toUpperCase();
    for (const token of tokens) {
      if (!upper.includes(token)) {
        tokenViolations.push(`${file}: missing editorial token ${token}`);
      }
    }
  }

  const allViolations = [
    ...emojiViolations.map((v) => `[emoji] ${v}`),
    ...sparklesViolations.map((v) => `[Sparkles] ${v}`),
    ...absoluteFillObjectViolations.map((v) => `[StyleSheet.absoluteFillObject] ${v}`),
    ...absoluteFillViolations.map((v) => `[StyleSheet.absoluteFill] ${v}`),
    ...tokenViolations.map((v) => `[token] ${v}`),
  ];

  if (allViolations.length > 0) {
    console.error(`Editorial check failed across ${files.length} scanned files:`);
    for (const violation of allViolations) {
      console.error(` - ${violation}`);
    }
    process.exit(1);
  }

  console.log(
    `Editorial guard passed (${files.length} files scanned: 0 emojis, 0 Sparkles, 0 StyleSheet.absoluteFillObject, 0 StyleSheet.absoluteFill, #FDF8F8 & #BD5568 verified)`
  );
}

run();
