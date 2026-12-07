import { defineCompany } from '#cubby';

/**
 * An example company: a small independent game studio. Everything cubby knows about the
 * studio is in this file.
 */
export default defineCompany({
  name: 'Quiet Kettle Games',
  about:
    'Quiet Kettle Games is a small independent studio that makes short, calm puzzle games for people who play in the evening. ' +
    'We ship small things and we finish them.',

  teams: [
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
