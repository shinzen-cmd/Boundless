import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const PROMO_DIR = path.join(ROOT_DIR, 'web-promo');
const DIST_DIR = path.join(PROMO_DIR, 'dist');

describe('web-promo — promotional webpage build & deployment readiness', () => {
  it('builds cleanly into web-promo/dist with zero errors and complete assets', () => {
    const stdout = execFileSync(process.execPath, [path.join(PROMO_DIR, 'build.mjs')], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    });
    assert.match(stdout, /built cleanly/i);

    const expectedFiles = [
      'index.html',
      'privacy.html',
      'terms.html',
      'styles.css',
      'app.js',
      'assets/favicon.png',
      'assets/icon.png',
    ];
    for (const rel of expectedFiles) {
      const target = path.join(DIST_DIR, rel);
      assert.ok(fs.existsSync(target), `Missing built artifact: web-promo/dist/${rel}`);
      assert.ok(fs.statSync(target).size > 0, `Built artifact is empty: web-promo/dist/${rel}`);
    }
  });

  it('enforces #FDF8F8 porcelain & #BD5568 dusty rose palette and editorial compliance', () => {
    const css = fs.readFileSync(path.join(DIST_DIR, 'styles.css'), 'utf8').toUpperCase();
    assert.ok(css.includes('#FDF8F8'), 'Missing #FDF8F8 porcelain token in dist/styles.css');
    assert.ok(css.includes('#BD5568'), 'Missing #BD5568 dusty rose token in dist/styles.css');

    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/u;
    const textFiles = ['index.html', 'privacy.html', 'terms.html', 'styles.css', 'app.js'];
    for (const file of textFiles) {
      const content = fs.readFileSync(path.join(DIST_DIR, file), 'utf8');
      assert.equal(emojiRegex.test(content), false, `Emoji found in dist/${file}`);
      assert.equal(/\bSparkles\b/i.test(content), false, `Sparkles reference found in dist/${file}`);
    }
  });

  it('verifies HTML link & fragment integrity across built pages', () => {
    const htmlPages = ['index.html', 'privacy.html', 'terms.html'];
    const idMap = new Map<string, Set<string>>();
    const idRegex = /\sid\s*=\s*["']([^"']+)["']/gi;

    for (const page of htmlPages) {
      const html = fs.readFileSync(path.join(DIST_DIR, page), 'utf8');
      const ids = new Set<string>();
      let m: RegExpExecArray | null;
      while ((m = idRegex.exec(html)) !== null) {
        ids.add(m[1]);
      }
      idMap.set(path.join(DIST_DIR, page), ids);
    }

    const attrRegex = /<(?:a|link|script|img)\b[^>]*(?:href|src)\s*=\s*["']([^"']+)["'][^>]*>/gi;
    for (const page of htmlPages) {
      const fullPage = path.join(DIST_DIR, page);
      const html = fs.readFileSync(fullPage, 'utf8');
      let m: RegExpExecArray | null;
      while ((m = attrRegex.exec(html)) !== null) {
        const ref = m[1].trim();
        if (
          !ref ||
          ref.startsWith('http://') ||
          ref.startsWith('https://') ||
          ref.startsWith('mailto:') ||
          ref.startsWith('data:')
        ) {
          continue;
        }
        if (ref.startsWith('#')) {
          const id = ref.slice(1);
          assert.ok(idMap.get(fullPage)?.has(id), `${page}: missing fragment #${id}`);
          continue;
        }
        const [cleanPath, fragment] = ref.split('#');
        const resolved = path.resolve(DIST_DIR, cleanPath);
        assert.ok(fs.existsSync(resolved), `${page}: broken link/asset "${ref}"`);
        if (fragment && resolved.endsWith('.html')) {
          assert.ok(idMap.get(resolved)?.has(fragment), `${page}: missing target fragment "${ref}"`);
        }
      }
    }
  });

  it('includes ready-to-use custom domain deployment configs and documentation', () => {
    const deployDoc = fs.readFileSync(path.join(PROMO_DIR, 'DEPLOYMENT.md'), 'utf8');
    assert.match(deployDoc, /CNAME/i);
    assert.match(deployDoc, /Vercel/i);
    assert.match(deployDoc, /Netlify/i);

    const vercelRaw = fs.readFileSync(path.join(PROMO_DIR, 'vercel.json'), 'utf8');
    const vercel = JSON.parse(vercelRaw);
    assert.equal(vercel.outputDirectory, 'dist');

    const netlify = fs.readFileSync(path.join(PROMO_DIR, 'netlify.toml'), 'utf8');
    assert.match(netlify, /publish\s*=\s*"dist"/);

    const cname = fs.readFileSync(path.join(PROMO_DIR, 'CNAME.example'), 'utf8').trim();
    assert.ok(cname.length > 0 && !cname.includes('http'));
  });
});
