import fs from 'node:fs';
import path from 'node:path';
import { slugify } from '../company/define.ts';
import { localDay } from '../time.ts';
import type { Workspace } from '../workspace/paths.ts';

export interface Work {
  team: string;
  job: string;
  title: string;
  text: string;
  status: 'done' | 'blocked';
  lead: string;
  checker: string;
  date: Date;
  /** True for demo runs, whose text was scripted. The file says so at the top. */
  simulated: boolean;
}

/**
 * Saves a team's work as a Markdown file with a short header, and returns its path.
 * The header holds what a reader or a website needs to list the work without opening it.
 */
export function saveWork(workspace: Workspace, work: Work): string {
  const dir = path.join(workspace.work, work.team);
  fs.mkdirSync(dir, { recursive: true });

  const day = localDay(work.date);
  const file = freePath(dir, `${day}-${slugify(work.title, 50)}`);

  const header = [
    '---',
    `title: ${JSON.stringify(work.title)}`,
    `team: ${work.team}`,
    `job: ${work.job}`,
    `date: ${day}`,
    `lead: ${JSON.stringify(work.lead)}`,
    `checked_by: ${JSON.stringify(work.checker)}`,
    `status: ${work.status}`,
    ...(work.simulated ? ['demo: true'] : []),
    '---',
  ].join('\n');
  const notice = work.simulated ? '> Demo run. This text was scripted for the demo and was not written by a model.\n\n' : '';

  fs.writeFileSync(file, `${header}\n\n${notice}${work.text.trim()}\n`);
  return file;
}

/** Two pieces of work can share a day and a title. The second gets "-2", and so on. */
function freePath(dir: string, name: string): string {
  let candidate = path.join(dir, `${name}.md`);
  for (let n = 2; fs.existsSync(candidate); n++) candidate = path.join(dir, `${name}-${n}.md`);
  return candidate;
}
