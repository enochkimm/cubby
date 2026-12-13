import { useEffect, useMemo, useRef, useState } from 'react';
import type { Company } from '../../../src/company/types.ts';
import type { OfficeState } from '../replay/state.ts';
import { layoutOffice } from './layout.ts';
import { OfficeScene } from './scene.ts';

interface Props {
  company: Company;
  state: OfficeState;
  selectedTeam: string | null;
  /** The room the coordinator should walk to, while the guided tour is at a team's stop. */
  escort: string | null;
  onSelectTeam: (team: string | null) => void;
  /** How many times faster than usual the people move, to keep up with a replay that was sped up. */
  pace?: number;
}

/**
 * The 3D office as a React component: it owns the canvas, keeps the scene up to date, and
 * offers buttons for everything a drag can do, so the view also works from a keyboard.
 */
export function Office({ company, state, selectedTeam, escort, onSelectTeam, pace = 1 }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<OfficeScene | null>(null);
  const floor = useMemo(() => layoutOffice(company), [company]);

  // The latest callback, kept in a ref so the scene is not rebuilt when the parent re-renders.
  const select = useRef(onSelectTeam);
  select.current = onSelectTeam;

  // Starts still for a visitor whose system asks for reduced motion. Anyone can change it.
  const [still, setStill] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const startStill = useRef(still);
  startStill.current = still;

  useEffect(() => {
    if (!canvas.current) return;
    const still = startStill.current;
    // In a wide window the introduction, the side panel and the room bar float over the office,
    // and the view is framed in the space between them, measured from where the two cards
    // actually are. In a narrow window they sit below it. The width here matches the
    // breakpoint in styles.css.
    const stage = canvas.current.closest('.stage');
    const freeArea = () => {
      if (window.matchMedia('(max-width: 1240px)').matches) return { left: -0.94, right: 0.94, bottom: -0.92, top: 0.74 };
      const view = canvas.current?.getBoundingClientRect();
      const across = (x: number | undefined, fallback: number) => (view && x !== undefined ? ((x - view.left) / view.width) * 2 - 1 : fallback);
      const gap = 28;
      const card = stage?.querySelector('.intro')?.getBoundingClientRect();
      const panel = stage?.querySelector('.panel')?.getBoundingClientRect();
      return { left: across(card && card.right + gap, -0.5), right: across(panel && panel.left - gap, 0.52), bottom: -0.78, top: 0.6 };
    };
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

  useEffect(() => scene.current?.setStill(still), [still]);
  useEffect(() => scene.current?.setState(state), [state]);
  useEffect(() => scene.current?.focus(selectedTeam), [selectedTeam]);
  useEffect(() => scene.current?.setEscort(escort), [escort]);
  useEffect(() => scene.current?.setPace(pace), [pace]);

  return (
    <div className="office">
      <canvas ref={canvas} role="img" aria-label={`The ${company.name} office: ${floor.rooms.length} rooms, one per team${floor.reception ? ', and a front desk' : ''}. The room buttons and the activity list say everything it shows.`} />
      <div className="view">
        <div className="view-buttons">
          <button type="button" aria-label="Turn the view left" onClick={() => scene.current?.turn(-1)}>
            <span aria-hidden="true">‹</span>
          </button>
          <button type="button" onClick={() => scene.current?.focus(selectedTeam)}>
            Reset view
          </button>
          <button type="button" aria-label="Turn the view right" onClick={() => scene.current?.turn(1)}>
            <span aria-hidden="true">›</span>
          </button>
        </div>
        <button type="button" className="motion" aria-pressed={still} onClick={() => setStill(!still)}>
          {still ? 'Motion is off' : 'Stop motion'}
        </button>
        <p>Drag to look around</p>
      </div>
    </div>
  );
}
