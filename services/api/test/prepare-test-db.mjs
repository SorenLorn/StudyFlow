#!/usr/bin/env node
/**
 * Prepares the dedicated e2e test database:
 * 1. Creates `studyflow_test` (or TEST_DATABASE_URL's database) if missing.
 * 2. Applies committed Prisma migrations with `prisma migrate deploy`.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://studyflow:studyflow_dev@localhost:5433/studyflow_test';

const parsed = new URL(testUrl);
const dbName = parsed.pathname.replace(/^\//, '');
if (!/^[a-z0-9_]+$/i.test(dbName)) {
  console.error(`Invalid test database name: ${dbName}`);
  process.exit(1);
}

const adminUrl = new URL(testUrl);
adminUrl.pathname = '/postgres';
const admin = new PrismaClient({ datasourceUrl: adminUrl.toString() });

try {
  const rows = await admin.$queryRawUnsafe(`SELECT 1 FROM pg_database WHERE datname = '${dbName}'`);
  if (!Array.isArray(rows) || rows.length === 0) {
    await admin.$executeRawUnsafe(`CREATE DATABASE "${dbName}"`);
    console.log(`Created test database ${dbName}`);
  } else {
    console.log(`Test database ${dbName} already exists`);
  }
} finally {
  await admin.$disconnect();
}

const result = spawnSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
  cwd: rootDir,
  env: { ...process.env, DATABASE_URL: testUrl },
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
