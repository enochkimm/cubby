import { defineCompany, standardTeams } from '#cubby';

/**
 * An example company: a small independent game studio. Everything cubby knows about the
 * studio is in this file.
 *
 * It uses the seven standard teams and changes one of them, to show how: Research is renamed
 * and reworded for a studio. Everything this file leaves out (the other teams, their rules,
 * the order they work in, the cost caps) takes its default.
 */
export default defineCompany({
  name: 'Quiet Kettle Games',
  tagline: 'A small studio that makes short, calm puzzle games',
  about:
    'Quiet Kettle Games is a small independent studio that makes short, calm puzzle games for people who play in the evening. ' +
    'We ship small things and we finish them. We sound plain and warm, and we never oversell.',

  teams: standardTeams({
    research: {
      name: 'Player Research',
      does:
        'Finds out what is true about players and games: what people enjoy, what comparable games do, what stores require. ' +
        'Every factual claim gets a link, with a word on how strong the evidence is. ' +
        'Says plainly when something cannot be found or is not known, and never presents a guess as a fact.',
    },
  }),

  bannedWords: ['addictive', 'guaranteed', 'best game ever'],

  rules: [{ kind: 'guideline', text: 'Never promise a release date, a price or a platform. Those are decided by people, later.' }],
});
