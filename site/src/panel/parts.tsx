import type { Company } from '../../../src/company/types.ts';
import type { OfficeState } from '../replay/state.ts';
import { memberKey } from '../replay/state.ts';
import { teamColour } from '../theme.ts';

/** What the panels need to know about the company to draw anything: names, colours and faces. */
export interface Directory {
  company: Company;
  colourOf: (team: string) => string;
  nameOf: (team: string) => string;
  /** A member's picture, looked up by team and name, or by name alone for the coordinator's lines about other teams. */
  faceOf: (team: string, name: string) => string | undefined;
}

export function directoryFor(company: Company, portraits: Record<string, string>): Directory {
  const index = (team: string) => company.teams.findIndex((t) => t.id === team);
  return {
    company,
    colourOf: (team) => (index(team) < 0 ? 'var(--line)' : teamColour(index(team), company.teams[index(team)]?.kind)),
    nameOf: (team) => company.teams.find((t) => t.id === team)?.name ?? team,
    faceOf: (team, name) => {
      const own = portraits[memberKey(team, name)];
      if (own) return own;
      const elsewhere = company.teams.find((t) => t.members.some((m) => m.name === name));
      return elsewhere ? portraits[memberKey(elsewhere.id, name)] : undefined;
    },
  };
}

/** A member's face in a ring of their team's colour. Draws nothing until the pictures are ready. */
export function Face({ src, colour, size = 'small' }: { src: string | undefined; colour: string; size?: 'small' | 'large' }) {
  if (!src) return null;
  // Decorative: the name is always written beside it.
  return <img className={`face ${size}`} src={src} alt="" style={{ borderColor: colour }} />;
}

interface WorkCardsProps {
  work: OfficeState['work'];
  directory: Directory;
  showTeam: boolean;
  onOpen: (file: string) => void;
}

/** Saved work as a list of buttons. Each opens the piece in the reader. */
export function WorkCards({ work, directory, showTeam, onOpen }: WorkCardsProps) {
  return (
    <ul className="cards">
      {work.map((piece) => (
        <li key={piece.file}>
          <button type="button" style={{ borderColor: directory.colourOf(piece.team) }} onClick={() => onOpen(piece.file)}>
            {showTeam && <span>{directory.nameOf(piece.team)}</span>}
            {piece.title}
            {piece.status === 'blocked' && <span>Blocked by a house rule</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
