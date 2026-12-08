import { positionOf } from '../../../src/company/roles.ts';
import type { Team } from '../../../src/company/types.ts';
import { describeRules } from '../../../src/rules/check.ts';
import type { OfficeState } from '../replay/state.ts';
import { PURPOSE } from '../tour/stops.ts';
import { Face, WorkCards } from './parts.tsx';
import type { Directory } from './parts.tsx';

interface Props {
  team: Team;
  state: OfficeState;
  directory: Directory;
  onOpen: (file: string) => void;
  /** Only the team's name and who is on it, for when something else on the page is doing the explaining. */
  brief?: boolean;
}

const POSITION = { lead: 'Lead', checker: 'Checker', member: '' } as const;

/**
 * One team's page. What shows at once is short: what the team is for, who is on it, and what
 * it has made in the run on screen. The longer description, how each member writes, and the
 * house rules are folded away under "More about this team".
 */
export function TeamPage({ team, state, directory, onOpen, brief = false }: Props) {
  const { company } = directory;
  const colour = directory.colourOf(team.id);
  // Every finished piece is filed in the cubbies at the front desk, so its page lists all of them.
  const work = team.kind === 'front-desk' ? state.work : state.work.filter((piece) => piece.team === team.id);
  const spent = state.spending[team.id];
  const rules = describeRules(team.id, company.rules);
  const coordinates = team.kind === 'front-desk';

  const purpose = team.kind && team.kind !== 'front-desk' ? PURPOSE[team.kind] : team.kind === 'front-desk' ? 'Routes every request, grades every piece, files the finished work and writes the summary.' : team.does;

  const people = (
    <>
      <h2 className="team-name" style={{ borderColor: colour }}>
        {team.name}
      </h2>
      <p className="kind">
        {team.members.length} AI {team.members.length === 1 ? 'agent' : 'agents'}
      </p>
      {!brief && <p>{purpose}</p>}

      <ul className="people">
        {team.members.map((member) => {
          const position = team.members.length > 1 ? POSITION[positionOf(team, member)] : '';
          return (
            <li key={member.name}>
              <Face src={directory.faceOf(team.id, member.name)} colour={colour} size="large" />
              <div>
                <b>{member.name}</b>
                {position && <span className="chip">{position}</span>}
                {member.makesImages && <span className="chip">Images</span>}
                <p>{member.title}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
  if (brief) return people;

  return (
    <>
      {people}

      <h3>{coordinates ? 'Filed in the cubbies' : 'Work in this run'}</h3>
      {work.length > 0 ? <WorkCards work={work} directory={directory} showTeam={coordinates} onOpen={onOpen} /> : <p className="quiet">Nothing yet.</p>}
      {spent && (
        <p className="fine">
          {spent.calls} {spent.calls === 1 ? 'call' : 'calls'} so far, ${spent.usd.toFixed(4)}.
        </p>
      )}

      {/* The detail is here for anyone who wants it, and out of the way of everyone who does not. */}
      <details className="more">
        <summary>More about this team</summary>
        <p>{team.does}</p>
        <h3>How each one writes</h3>
        <ul className="rules">
          {team.members.map((member) => (
            <li key={member.name}>
              <b>{member.name}.</b> {member.personality}
            </li>
          ))}
        </ul>
        <h3>How it works</h3>
        <p>
          {coordinates
            ? 'Reads every request, sends it round the teams, grades each finished piece against the same four questions, sends weak work back once, and writes the summary. It does none of the teams\u2019 work.'
            : team.members.length > 2
              ? 'The lead splits the work, each teammate does a piece, the lead writes it up, the checker reviews it, and the lead revises.'
              : team.members.length === 2
                ? 'The lead writes, the checker reviews, and the lead revises.'
                : 'One agent does the work, and revises it if it breaks a house rule.'}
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
      </details>
    </>
  );
}
