import { existsSync } from 'node:fs';

/** Loads ./.env for local CLI usage (never overrides variables already set in the environment). */
export function loadDotEnv(): void {
  if (existsSync('.env')) process.loadEnvFile('.env');
}
