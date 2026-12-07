import { defineCompany } from '#cubby';

/**
 * An example company: a small independent game studio with six teams. Everything cubby knows
 * about the studio is in this file. The order of the teams here is the order of the rooms in
 * the office: the first three along the back, the rest along the front.
 */
export default defineCompany({
  name: 'Quiet Kettle Games',
  about:
    'Quiet Kettle Games is a small independent studio that makes short, calm puzzle games for people who play in the evening. ' +
    'We ship small things and we finish them.',

  teams: [
    {
      id: 'production',
      name: 'Production',
      aliases: ['producers'],
      does: 'Keeps the plan: what we are making, in what order, and what has to wait.',
      members: [
        { name: 'Noor', role: 'lead', focus: 'Plans that four people can actually keep.' },
        { name: 'Ravi', role: 'member', focus: 'Schedules, dependencies, and what is blocking what.' },
        { name: 'Elke', role: 'checker', focus: 'Whether a plan fits the time and the people we have.' },
      ],
    },
    {
      id: 'research',
      name: 'Player Research',
      aliases: ['researchers'],
      does: 'Finds out what players enjoy and what comparable games do, and says how sure it is.',
      members: [
        { name: 'Mara', role: 'lead', focus: 'Turning scattered findings into a short, honest summary.' },
        { name: 'Ito', role: 'member', focus: 'Genres and comparable games: what exists and how players describe it.' },
        { name: 'Pell', role: 'member', focus: 'Play sessions: how long people play, where they stop, and why.' },
        { name: 'Quill', role: 'checker', focus: 'Whether every claim has a source and says how strong the evidence is.' },
      ],
    },
    {
      id: 'design',
      name: 'Design',
      aliases: ['designers'],
      does: 'Turns what we know about players into game concepts small enough to finish.',
      members: [
        { name: 'Bram', role: 'lead', focus: 'One-page concepts that a team of four could build.' },
        { name: 'Sunniva', role: 'member', focus: 'Core loops and puzzle rules.' },
        { name: 'Odile', role: 'member', focus: 'Setting, mood, and how a player knows how far along they are.' },
        { name: 'Teo', role: 'checker', focus: 'Whether a concept follows the research and stays in scope.' },
      ],
    },
    {
      id: 'engineering',
      name: 'Engineering',
      aliases: ['engineers'],
      does: 'Builds the game, and says plainly what is hard and how long it will take.',
      members: [
        { name: 'Tomas', role: 'lead', focus: 'Technical plans and honest estimates.' },
        { name: 'Yuki', role: 'member', focus: 'Prototypes, tools and performance.' },
        { name: 'Ines', role: 'checker', focus: 'Whether an estimate is realistic, and what could break.' },
      ],
    },
    {
      id: 'release',
      name: 'Release',
      does: 'Gets a finished game onto the stores: checklists, age ratings and store rules.',
      members: [
        { name: 'Halima', role: 'lead', focus: 'Launch checklists that leave nothing to memory.' },
        { name: 'Otto', role: 'member', focus: 'What each store requires before it will list a game.' },
        { name: 'Bea', role: 'checker', focus: 'Whether every item on a checklist can honestly be ticked.' },
      ],
    },
    {
      id: 'community',
      name: 'Community',
      does: 'Tells players what we are making, in the plain way we would tell a friend.',
      members: [
        { name: 'Wren', role: 'lead', focus: 'Announcements and devlog posts.' },
        { name: 'Kofi', role: 'member', focus: 'First drafts: what the game is and why we are making it.' },
        { name: 'Anouk', role: 'member', focus: 'Short versions for social posts, and what we must not promise yet.' },
        { name: 'Dax', role: 'checker', focus: 'Whether a post is honest, calm, and promises nothing we have not decided.' },
      ],
    },
  ],

  rules: [
    {
      kind: 'banned-words',
      words: ['addictive', 'guaranteed', 'best game ever'],
      why: 'We describe our games honestly and never sell them as compulsive.',
    },
    {
      kind: 'required-sources',
      atLeast: 2,
      teams: ['research'],
      why: 'Design decisions rest on research, so a reader has to be able to check it.',
    },
    {
      kind: 'guideline',
      text: 'Never promise a release date, a price or a platform. Those are decided by people, later.',
    },
  ],
});
