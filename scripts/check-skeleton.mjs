#!/usr/bin/env node
/**
 * StudyFlow repository skeleton check.
 *
 * Validates that the planned monorepo layout, foundation documents, and
 * infrastructure configuration template are present and self-consistent.
 * Uses Node.js built-ins only so it can run in CI without installing packages.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const requiredFiles = [
  'README.md',
  'LICENSE',
  '.gitignore',
  '.env.example',
  'SECURITY.md',
  'PHASE_0_2_REPORT.md',
  'PHASE_1_REPORT.md',
  'docs/README.md',
  'docs/ARCHITECTURE.md',
  'docs/ROADMAP.md',
  'docs/CONTRIBUTING.md',
  'docs/API_CONTRACT.md',
  'docs/DEVELOPMENT.md',
  'docs/adr/README.md',
  'docs/adr/ADR-0001-monorepo-tooling-and-boundaries.md',
  'docs/adr/ADR-0002-python-dependency-management.md',
  'docs/adr/ADR-0003-service-communication-and-contracts.md',
  'docs/adr/ADR-0004-local-infrastructure-and-object-storage.md',
  'docs/adr/ADR-0005-cross-service-conventions.md',
  'docs/adr/ADR-0006-auth-and-session-strategy.md',
  'docs/adr/ADR-0007-task-orchestration.md',
  'docs/adr/ADR-0008-core-api-ownership-and-contract-freeze.md',
  'infrastructure/docker/docker-compose.yml',
  'infrastructure/docker/README.md',
  '.github/workflows/ci.yml',
  '.github/pull_request_template.md',
  '.github/ISSUE_TEMPLATE/bug_report.md',
  '.github/ISSUE_TEMPLATE/feature_request.md',
  '.github/ISSUE_TEMPLATE/config.yml',
  '.github/CODEOWNERS',
  'package.json',
  'pnpm-workspace.yaml',
  'pnpm-lock.yaml',
  'tsconfig.base.json',
  'eslint.config.mjs',
  '.prettierrc.json',
  '.prettierignore',
  '.editorconfig',
  'scripts/README.md',
  'scripts/check-skeleton.mjs',
  'scripts/check-boundaries.mjs',
];

const requiredDirs = [
  'apps/web',
  'apps/desktop',
  'apps/mobile',
  'services/api',
  'services/ai',
  'packages/contracts',
  'packages/sdk',
  'packages/ui',
  'infrastructure/docker',
  'docs',
  'scripts',
  '.github/workflows',
];

const requiredEnvKeys = [
  'DATABASE_URL',
  'REDIS_URL',
  'QDRANT_URL',
  'S3_ENDPOINT',
  'S3_ACCESS_KEY',
  'S3_SECRET_KEY',
  'S3_BUCKET',
  'MINIO_ROOT_USER',
  'MINIO_ROOT_PASSWORD',
  'AI_SERVICE_URL',
  'INTERNAL_SERVICE_TOKEN',
  'NEXT_PUBLIC_API_URL',
];

const requiredComposeServices = ['postgres:', 'redis:', 'qdrant:', 'minio:'];

const errors = [];

function exists(relPath) {
  return fs.existsSync(path.join(rootDir, relPath));
}

for (const file of requiredFiles) {
  if (!exists(file) || !fs.statSync(path.join(rootDir, file)).isFile()) {
    errors.push(`Missing required file: ${file}`);
  }
}

for (const dir of requiredDirs) {
  if (!exists(dir) || !fs.statSync(path.join(rootDir, dir)).isDirectory()) {
    errors.push(`Missing required directory: ${dir}`);
  }
}

if (exists('.env.example')) {
  const envText = fs.readFileSync(path.join(rootDir, '.env.example'), 'utf8');
  for (const key of requiredEnvKeys) {
    const pattern = new RegExp(`^${key}=`, 'm');
    if (!pattern.test(envText)) {
      errors.push(`.env.example is missing required key: ${key}`);
    }
  }
}

if (exists('infrastructure/docker/docker-compose.yml')) {
  const composeText = fs.readFileSync(
    path.join(rootDir, 'infrastructure/docker/docker-compose.yml'),
    'utf8'
  );
  for (const service of requiredComposeServices) {
    if (!composeText.includes(service)) {
      errors.push(`docker-compose.yml is missing expected service: ${service.replace(':', '')}`);
    }
  }
}

if (exists('README.md')) {
  const readme = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf8');
  if (readme.trim().length < 500) {
    errors.push('README.md appears unexpectedly short');
  }
}

if (errors.length > 0) {
  console.error('StudyFlow skeleton check failed:');
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
  process.exit(1);
}

console.log(
  `StudyFlow skeleton check passed (${requiredFiles.length} files, ${requiredDirs.length} directories).`
);
