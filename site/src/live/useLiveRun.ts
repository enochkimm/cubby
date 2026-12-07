import { useCallback, useRef, useState } from 'react';
import { ApprovalGate } from '../../../src/approvals/gate.ts';
import type { Company } from '../../../src/company/types.ts';
import { newJobId, runJob } from '../../../src/job/run.ts';
import type { RecordedWork } from '../../../src/recording.ts';
import { readRequest } from '../../../src/request/read.ts';
import { memoryStore } from '../../../src/store/memory.ts';
import { applyEvent, initialState } from '../replay/state.ts';
import type { OfficeState } from '../replay/state.ts';

export interface LiveRun {
  state: OfficeState;
  running: boolean;
  /** The work saved so far, with its text, for the reader. */
  work: RecordedWork[];
  /** A problem that stopped the run before it began, in words for the visitor. */
  problem: string | null;
  start: (apiKey: string, request: string) => Promise<void>;
}

/**
 * Runs a request for real, in the visitor's own browser, on the visitor's own API key.
 *
 * This is the same engine the command line uses, with two differences: everything it
 * produces is kept in memory, and the model is called straight from the page. The key is
 * passed to the model client and to nothing else. It is never put in component state, in
 * storage, or in a URL, and it is gone when the tab closes.
 *
 * The model client is loaded only when a run starts, so visitors who only watch recorded
 * runs never download it.
 */
export function useLiveRun(company: Company): LiveRun {
  const [state, setState] = useState<OfficeState>(initialState);
  const [running, setRunning] = useState(false);
  const [work, setWork] = useState<RecordedWork[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = useRef(false);

  const start = useCallback(
    async (apiKey: string, request: string) => {
      if (busy.current) return;
      const reading = readRequest(request, company);
      if (!reading.ok) {
        setProblem(reading.problem);
        return;
      }

      busy.current = true;
      setRunning(true);
      setProblem(null);
      setWork([]);
      setState(initialState);

      try {
        const [{ default: Anthropic }, { anthropicModel }] = await Promise.all([import('@anthropic-ai/sdk'), import('../../../src/model/anthropic.ts')]);
        const model = anthropicModel(new Anthropic({ apiKey, dangerouslyAllowBrowser: true }));

        // Pressing the button is the visitor approving a spend of their own money, up to the cap.
        const store = memoryStore();
        const id = newJobId(request, new Date());
        const gate = new ApprovalGate(store);
        const approval = gate.ask({ kind: 'run', job: id, what: request, usd: company.budget.perJobUsd });
        gate.decide(approval.id, 'approved', 'the visitor, in their browser');

        await runJob({
          company,
          request,
          steps: reading.steps,
          route: reading.route,
          model,
          store,
          id,
          runApproval: approval.id,
          onEvent: (event) => {
            setState((current) => applyEvent(current, event));
            if (event.type === 'work-saved') {
              const saved: RecordedWork = { file: event.file, team: event.team, title: event.title, status: event.status, markdown: store.work.get(event.file) ?? '' };
              setWork((current) => [...current, saved]);
            }
          },
        });
      } catch (error) {
        setProblem(error instanceof Error ? error.message : String(error));
      } finally {
        busy.current = false;
        setRunning(false);
      }
    },
    [company],
  );

  return { state, running, work, problem, start };
}
