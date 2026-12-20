import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = __dirname;
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const ENTRY_FILES = ['index.html', 'privacy.html', 'terms.html', 'styles.css', 'app.js'];
const ASSET_DIR = path.join(ROOT_DIR, 'assets');

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]/u;
const SPARKLES_REGEX = /\bSparkles\b/i;

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function collectFiles(dir, extensions) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function extractIds(html) {
  const ids = new Set();
  const idRegex = /\sid\s*=\s*["']([^"']+)["']/gi;
  let match;
  while ((match = idRegex.exec(html)) !== null) {
    ids.add(match[1]);
  }
  return ids;
}

function verifyHtmlReferences(htmlFiles) {
  const errors = [];
  const idCache = new Map();

  for (const file of htmlFiles) {
    idCache.set(file, extractIds(fs.readFileSync(file, 'utf8')));
  }

  const attrRegex = /<(?:a|link|script|img)\b[^>]*(?:href|src)\s*=\s*["']([^"']+)["'][^>]*>/gi;

  for (const file of htmlFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const relFromDist = path.relative(DIST_DIR, file);
    let match;

    while ((match = attrRegex.exec(content)) !== null) {
      const rawRef = match[1].trim();
      if (
        !rawRef ||
        rawRef.startsWith('http://') ||
        rawRef.startsWith('https://') ||
        rawRef.startsWith('mailto:') ||
        rawRef.startsWith('tel:') ||
        rawRef.startsWith('data:')
      ) {
        continue;
      }

      if (rawRef.startsWith('#')) {
        const targetId = rawRef.slice(1);
        const ids = idCache.get(file);
        if (!ids || !ids.has(targetId)) {
          errors.push(`${relFromDist}: missing fragment target "${rawRef}"`);
        }
        continue;
      }

      const [cleanPath, fragment] = rawRef.split('#');
      const resolved = path.resolve(path.dirname(file), cleanPath);

      if (!resolved.startsWith(DIST_DIR)) {
        errors.push(`${relFromDist}: reference escapes dist/ ("${rawRef}")`);
        continue;
      }

      if (!fs.existsSync(resolved)) {
        errors.push(`${relFromDist}: missing target "${rawRef}"`);
        continue;
      }

      if (fragment && resolved.endsWith('.html')) {
        const targetIds = idCache.get(resolved);
        if (!targetIds || !targetIds.has(fragment)) {
          errors.push(`${relFromDist}: missing target fragment "${rawRef}"`);
        }
      }
    }
  }

  return errors;
}

function verifyEditorialCompliance(files) {
  const errors = [];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT_DIR, file);

    const emojiMatch = text.match(EMOJI_REGEX);
    if (emojiMatch) {
      errors.push(`${rel}: contains forbidden Unicode emoji/codepoint (${emojiMatch[0].codePointAt(0).toString(16)})`);
    }

    if (SPARKLES_REGEX.test(text)) {
      errors.push(`${rel}: contains forbidden "Sparkles" reference`);
    }
  }

  const distCssPath = path.join(DIST_DIR, 'styles.css');
  const cssText = fs.readFileSync(distCssPath, 'utf8').toUpperCase();
  if (!cssText.includes('#FDF8F8')) {
    errors.push('dist/styles.css: missing #FDF8F8 porcelain token');
  }
  if (!cssText.includes('#BD5568')) {
    errors.push('dist/styles.css: missing #BD5568 dusty rose token');
  }

  return errors;
}

function build() {
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  for (const file of ENTRY_FILES) {
    const src = path.join(ROOT_DIR, file);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing required source file: ${file}`);
    }
    fs.copyFileSync(src, path.join(DIST_DIR, file));
  }

  if (!fs.existsSync(ASSET_DIR)) {
    throw new Error('Missing web-promo/assets directory');
  }
  copyRecursive(ASSET_DIR, path.join(DIST_DIR, 'assets'));

  const htmlFiles = collectFiles(DIST_DIR, ['.html']);
  const linkErrors = verifyHtmlReferences(htmlFiles);

  const sourceTextFiles = collectFiles(ROOT_DIR, ['.html', '.css', '.js', '.svg', '.md', '.json', '.toml']);
  const editorialErrors = verifyEditorialCompliance(sourceTextFiles);

  const allErrors = [...linkErrors, ...editorialErrors];
  if (allErrors.length > 0) {
    console.error('web-promo build verification failed:');
    for (const err of allErrors) {
      console.error(` - ${err}`);
    }
    process.exit(1);
  }

  const builtCount = collectFiles(DIST_DIR, ['.html', '.css', '.js', '.png', '.svg']).length;
  console.log(
    `Boundless web-promo built cleanly -> ${path.relative(process.cwd(), DIST_DIR)} (${builtCount} files, ${htmlFiles.length} HTML pages, 0 broken links, 0 emojis, 0 Sparkles, #FDF8F8 & #BD5568 verified)`
  );
}

build();
