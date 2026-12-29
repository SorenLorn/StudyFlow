#!/usr/bin/env node
/**
 * StudyFlow workspace boundary check.
 *
 * Verifies pnpm workspace membership and, once workspace manifests exist,
 * enforces the dependency direction documented in docs/ARCHITECTURE.md.
 * Uses Node.js built-ins only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const errors = [];

function read(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

function exists(relPath) {
  return fs.existsSync(path.join(rootDir, relPath));
}

// 1. Workspace configuration must exist and must not include the Python service.
const workspaceFile = 'pnpm-workspace.yaml';
if (!exists(workspaceFile)) {
  errors.push('Missing pnpm-workspace.yaml');
} else {
  const workspaceText = read(workspaceFile);
  for (const expected of ['apps/*', 'services/api', 'packages/*']) {
    if (!workspaceText.includes(`'${expected}'`) && !workspaceText.includes(`"${expected}"`)) {
      errors.push(`pnpm-workspace.yaml must include the package glob: ${expected}`);
    }
  }
  if (/services\/ai\b/.test(workspaceText.replace(/^\s*#.*$/gm, ''))) {
    errors.push('services/ai must not be part of the pnpm workspace (managed by uv)');
  }
}

// 2. Root package manager and scripts.
if (!exists('package.json')) {
  errors.push('Missing root package.json');
} else {
  const pkg = JSON.parse(read('package.json'));
  if (pkg.private !== true) errors.push('Root package.json must set "private": true');
  if (!pkg.packageManager || !String(pkg.packageManager).startsWith('pnpm@')) {
    errors.push('Root package.json must pin pnpm in "packageManager"');
  }
  if (!pkg.scripts || !pkg.scripts.check) {
    errors.push('Root package.json must define a "check" script');
  }
}

// 3. Shared tooling configuration files.
for (const file of [
  'tsconfig.base.json',
  'eslint.config.mjs',
  '.prettierrc.json',
  '.prettierignore',
  '.editorconfig',
  'pnpm-workspace.yaml',
]) {
  if (!exists(file)) errors.push(`Missing shared tooling file: ${file}`);
}

// 4. Dependency boundaries for workspace manifests that exist today or in the future.
const workspaceDirs = ['apps', 'services/api', 'packages'];
const manifests = [];
for (const base of workspaceDirs) {
  const absBase = path.join(rootDir, base);
  if (!fs.existsSync(absBase) || !fs.statSync(absBase).isDirectory()) continue;
  const entries =
    base === 'services/api'
      ? [absBase]
      : fs
          .readdirSync(absBase, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => path.join(absBase, entry.name));
  for (const dir of entries) {
    const manifestPath = path.join(dir, 'package.json');
    if (!fs.existsSync(manifestPath)) continue;
    const rel = path.relative(rootDir, dir).replaceAll('\\', '/');
    manifests.push({ rel, pkg: JSON.parse(fs.readFileSync(manifestPath, 'utf8')) });
  }
}

// Map workspace package names (for example `@studyflow/contracts`) to their
// repository paths so dependency rules can be compared against paths.
const packageNameToRel = new Map();
for (const { rel, pkg } of manifests) {
  if (typeof pkg.name === 'string' && pkg.name.length > 0) {
    packageNameToRel.set(pkg.name, rel);
  }
}

function workspaceDeps(pkg) {
  return Object.entries({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) })
    .filter(([, version]) => String(version).startsWith('workspace:'))
    .map(([name]) => name);
}

function resolveDepPath(dep) {
  return packageNameToRel.get(dep) ?? dep;
}

const forbidden = {
  'apps/web': ['services/api', 'services/ai', 'packages/ui-internal'],
  'apps/desktop': ['services/api', 'services/ai'],
  'apps/mobile': ['services/api', 'services/ai', 'packages/ui'],
  'packages/contracts': ['apps/web', 'apps/desktop', 'apps/mobile', 'services/api', 'services/ai'],
  'packages/sdk': [
    'apps/web',
    'apps/desktop',
    'apps/mobile',
    'services/api',
    'services/ai',
    'packages/ui',
  ],
  'packages/ui': ['apps/web', 'apps/desktop', 'apps/mobile', 'services/api', 'services/ai'],
  'services/api': ['apps/web', 'apps/desktop', 'apps/mobile', 'packages/ui', 'services/ai'],
};

for (const { rel, pkg } of manifests) {
  const deps = workspaceDeps(pkg);
  const depPaths = deps.map(resolveDepPath);
  for (const depPath of depPaths) {
    if (forbidden[rel]?.includes(depPath)) {
      errors.push(`Boundary violation: ${rel} must not depend on ${depPath}`);
    }
    if (rel.startsWith('packages/') && depPath.startsWith('apps/')) {
      errors.push(`Boundary violation: ${rel} must not depend on an app package (${depPath})`);
    }
    if (rel.startsWith('packages/') && depPath.startsWith('services/')) {
      errors.push(`Boundary violation: ${rel} must not depend on a service package (${depPath})`);
    }
  }
  // apps must not depend on apps; packages must not depend on apps.
  if (rel.startsWith('services/api') && depPaths.some((d) => d.startsWith('apps/'))) {
    errors.push(`Boundary violation: ${rel} must not depend on an app package`);
  }
  // services/api may depend on packages/contracts and packages/sdk only.
  if (rel === 'services/api') {
    for (const depPath of depPaths) {
      if (depPath !== 'packages/contracts' && depPath !== 'packages/sdk') {
        errors.push(
          `Boundary violation: services/api may only depend on packages/contracts or packages/sdk (found ${depPath})`
        );
      }
    }
  }
}

if (errors.length > 0) {
  console.error('StudyFlow boundary check failed:');
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`StudyFlow boundary check passed (workspace manifests scanned: ${manifests.length}).`);
