import fs from 'node:fs';
import path from 'node:path';
import type { Approval } from '../approvals/gate.ts';
import type { CostEntry } from '../cost/log.ts';
import { workFile } from '../job/work-file.ts';
import type { Workspace } from '../workspace/paths.ts';
import type { Store } from './types.ts';

/**
 * Keeps everything as plain files in a workspace folder (see workspace/paths.ts for the
 * layout). The logs are append-only, one JSON object per line, so a crash mid-job leaves
 * every finished call and event on disk and any tool can read them.
 */
export function fileStore(workspace: Workspace): Store {
  const append = (file: string, value: unknown) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${JSON.stringify(value)}\n`);
  };

  return {
    appendCost: (entry) => append(workspace.costs, entry),

    costs() {
      if (!fs.existsSync(workspace.costs)) return [];
      return fs
        .readFileSync(workspace.costs, 'utf8')
        .split('\n')
        .filter((line) => line.trim())
        .map((line) => JSON.parse(line) as CostEntry);
    },

    loadApprovals() {
      if (!fs.existsSync(workspace.approvals)) return [];
      return JSON.parse(fs.readFileSync(workspace.approvals, 'utf8')) as Approval[];
    },

    saveApprovals(all) {
      fs.mkdirSync(path.dirname(workspace.approvals), { recursive: true });
      fs.writeFileSync(workspace.approvals, `${JSON.stringify(all, null, 2)}\n`);
    },

    saveWork(work) {
      const dir = path.join(workspace.work, work.team);
      fs.mkdirSync(dir, { recursive: true });
      const { name, text } = workFile(work);
      // Two pieces of work can share a day and a title. The second gets "-2", and so on.
      let file = path.join(dir, `${name}.md`);
      for (let n = 2; fs.existsSync(file); n++) file = path.join(dir, `${name}-${n}.md`);
      fs.writeFileSync(file, text);
      return file;
    },

    saveAsset(team, name, bytes) {
      const dir = path.join(workspace.work, team);
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, name);
      fs.writeFileSync(file, bytes);
      return file;
    },

    appendEvent: (job, event) => append(path.join(workspace.jobs, `${job}.events.jsonl`), event),

    saveJob(record) {
      fs.mkdirSync(workspace.jobs, { recursive: true });
      fs.writeFileSync(path.join(workspace.jobs, `${record.id}.json`), `${JSON.stringify(record, null, 2)}\n`);
    },
  };
}
