import { slugify } from '../company/define.ts';
import { localDay } from '../time.ts';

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
 * A piece of work as a Markdown file: a name to save it under and its contents, with a short
 * header that holds what a reader or a website needs to list the work without opening it.
 * Where the file goes is the store's business.
 */
export function workFile(work: Work): { name: string; text: string } {
  const day = localDay(work.date);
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
  return { name: `${day}-${slugify(work.title, 50)}`, text: `${header}\n\n${notice}${work.text.trim()}\n` };
}
