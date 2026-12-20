import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TS_CANDIDATE_EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.mjs', '.js'];

function isNodeModulesPath(filePath) {
  return filePath.includes(`${path.sep}node_modules${path.sep}`) || filePath.includes('/node_modules/');
}

function resolveFileCandidate(basePath) {
  if (fs.existsSync(basePath) && fs.statSync(basePath).isFile()) {
    return basePath;
  }

  for (const candidateExt of TS_CANDIDATE_EXTENSIONS) {
    const withExt = `${basePath}${candidateExt}`;
    if (fs.existsSync(withExt) && fs.statSync(withExt).isFile()) {
      return withExt;
    }
  }

  if (fs.existsSync(basePath) && fs.statSync(basePath).isDirectory()) {
    for (const candidateExt of TS_CANDIDATE_EXTENSIONS) {
      const indexFile = path.join(basePath, `index${candidateExt}`);
      if (fs.existsSync(indexFile) && fs.statSync(indexFile).isFile()) {
        return indexFile;
      }
    }
  }

  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const parentPath = context.parentURL
      ? context.parentURL.startsWith('file://')
        ? fileURLToPath(context.parentURL)
        : context.parentURL
      : null;

    if (parentPath && isNodeModulesPath(parentPath)) {
      return nextResolve(specifier, context);
    }

    const isRelative = specifier.startsWith('./') || specifier.startsWith('../');
    const isAlias = specifier.startsWith('@/');

    if (!isRelative && !isAlias) {
      return nextResolve(specifier, context);
    }

    const baseDir = isAlias
      ? process.cwd()
      : parentPath
        ? path.dirname(parentPath)
        : process.cwd();
    const targetBase = path.resolve(
      baseDir,
      isAlias ? specifier.slice(2) : specifier
    );
    const resolvedFile = resolveFileCandidate(targetBase);

    if (resolvedFile && !isNodeModulesPath(resolvedFile)) {
      const isRequire = context.conditions?.includes('require') && !context.conditions?.includes('import');
      const nextSpecifier = isRequire ? resolvedFile : pathToFileURL(resolvedFile).href;
      return nextResolve(nextSpecifier, context);
    }

    return nextResolve(specifier, context);
  },
});
