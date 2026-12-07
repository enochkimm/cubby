import { useEffect, useMemo, useRef } from 'react';
import type { Company } from '../../../src/company/types.ts';
import type { OfficeState } from '../replay/state.ts';
import { layoutOffice } from './layout.ts';
import { OfficeScene } from './scene.ts';

interface Props {
  company: Company;
  state: OfficeState;
  selectedTeam: string | null;
  onSelectTeam: (team: string | null) => void;
}

/**
 * The 3D office as a React component: it owns the canvas, keeps the scene up to date, and
 * offers buttons for everything a drag can do, so the view also works from a keyboard.
 */
export function Office({ company, state, selectedTeam, onSelectTeam }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<OfficeScene | null>(null);
  const floor = useMemo(() => layoutOffice(company), [company]);

  // The latest callback, kept in a ref so the scene is not rebuilt when the parent re-renders.
  const select = useRef(onSelectTeam);
  select.current = onSelectTeam;

  useEffect(() => {
    if (!canvas.current) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // In a wide window the heading, the side panel and the room bar float over the office,
    // and the view is framed in the space between them. In a narrow one they sit below it.
    // The width here matches the breakpoint in styles.css.
    const freeArea = () =>
      window.matchMedia('(max-width: 1100px)').matches ? { left: -0.94, right: 0.94, bottom: -0.92, top: 0.74 } : { left: -0.97, right: 0.52, bottom: -0.78, top: 0.6 };
    const office = new OfficeScene(canvas.current, floor, { name: company.name, still, freeArea, onSelectTeam: (team) => select.current(team) });
    scene.current = office;

    const onResize = () => office.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      office.dispose();
      scene.current = null;
    };
  }, [floor, company.name]);

  useEffect(() => scene.current?.setState(state), [state]);
  useEffect(() => scene.current?.focus(selectedTeam), [selectedTeam]);

  return (
    <div className="office">
      <canvas ref={canvas} aria-label={`The ${company.name} office: ${company.teams.length} rooms, one per team. Drag to look around, click a room to look closer.`} />
      <div className="view">
        <div className="view-buttons">
          <button type="button" aria-label="Turn the view left" onClick={() => scene.current?.turn(-1)}>
            ‹
          </button>
          <button type="button" onClick={() => scene.current?.focus(selectedTeam)}>
            Reset view
          </button>
          <button type="button" aria-label="Turn the view right" onClick={() => scene.current?.turn(1)}>
            ›
          </button>
        </div>
        <p>Drag to look around</p>
      </div>
    </div>
  );
}
