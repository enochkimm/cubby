import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Company } from './types.ts';

/**
 * Imports a company file and returns its default export.
 *
 * The file is TypeScript and is imported as it is: Node strips the types itself, so there is
 * no build step between editing a company and running it.
 */
export async function loadCompany(file: string): Promise<Company> {
  const absolute = path.resolve(file);
  if (!fs.existsSync(absolute)) throw new Error(`No company file at ${file}.`);

  const module = (await import(pathToFileURL(absolute).href)) as { default?: unknown };
  const company = module.default;
  if (!isCompany(company)) {
    throw new Error(`${file} must have a default export made with defineCompany().`);
  }
  return company;
}

function isCompany(value: unknown): value is Company {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<Company>;
  return typeof candidate.slug === 'string' && Array.isArray(candidate.teams) && typeof candidate.budget === 'object';
}
