import { positionOf } from '../../../src/company/roles.ts';
import type { Team } from '../../../src/company/types.ts';
import { describeRules } from '../../../src/rules/check.ts';
import type { OfficeState } from '../replay/state.ts';
import { Face, WorkCards } from './parts.tsx';
import type { Directory } from './parts.tsx';

interface Props {
  team: Team;
  state: OfficeState;
  directory: Directory;
  onOpen: (file: string) => void;
}

const POSITION = { lead: 'Lead', checker: 'Checker', member: '' } as const;

/**
 * One team's page: what it is for, who is on it, the house rules it works under, and what it
 * has made and spent in the run on screen.
 */
export function TeamPage({ team, state, directory, onOpen }: Props) {
  const { company } = directory;
  const colour = directory.colourOf(team.id);
  const work = state.work.filter((piece) => piece.team === team.id);
  const spent = state.spending[team.id];
  const rules = describeRules(team.id, company.rules);
  const coordinates = team.kind === 'front-desk';

  return (
    <>
      <h2 className="team-name" style={{ borderColor: colour }}>
        {team.name}
      </h2>
      <p className="quiet">{team.does}</p>

      <ul className="people">
        {team.members.map((member) => {
          const position = team.members.length > 1 ? POSITION[positionOf(team, member)] : '';
          return (
            <li key={member.name}>
              <Face src={directory.faceOf(team.id, member.name)} colour={colour} size="large" />
              <div>
                <b>{member.name}</b> <span className="role">{member.title}</span>
                {position && <span className="chip">{position}</span>}
                {member.makesImages && <span className="chip">Images</span>}
                <p>{member.personality}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <h3>How it works</h3>
      <p className="fine">
        {coordinates
          ? 'Reads every request, sends it round the teams, grades each finished piece against the same four questions, sends weak work back once, and writes the summary. It does none of the teams’ work.'
          : team.members.length > 2
            ? 'The lead splits the work, each teammate does a piece, the lead writes it up, the checker reviews it, and the lead revises.'
            : team.members.length === 2
              ? 'The lead writes, the checker reviews, and the lead revises.'
              : 'One person does the work, and revises it if it breaks a house rule.'}
      </p>

      {rules.length > 0 && (
        <>
          <h3>House rules</h3>
          <ul className="rules">
            {rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </>
      )}

      <h3>Work in this run</h3>
      {work.length > 0 ? <WorkCards work={work} directory={directory} showTeam={false} onOpen={onOpen} /> : <p className="quiet">Nothing yet.</p>}
      {spent && (
        <p className="fine">
          {spent.calls} {spent.calls === 1 ? 'call' : 'calls'} so far, ${spent.usd.toFixed(4)}.
        </p>
      )}
    </>
  );
}
