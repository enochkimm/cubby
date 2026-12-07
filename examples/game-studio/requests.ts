/**
 * Requests a visitor to the website can pick from. Each one is run for real, once, with
 * `npm run record -- --real`, and the recording is what the site replays. Visitors never
 * trigger a model call.
 */
export const requests = [
  {
    id: 'cosy-puzzle',
    label: 'Plan a cosy puzzle game',
    request:
      'Research looks into what players enjoy about short cosy puzzle games, ' +
      'then design turns the findings into a one-page concept for our next game, ' +
      'then community drafts the announcement post for the devlog.',
  },
  {
    id: 'demo-feedback',
    label: 'Decide what to fix after a demo',
    request:
      'Research looks into what players usually say after trying a short puzzle game demo, ' +
      'then design proposes the three changes most worth making before launch.',
  },
  {
    id: 'store-page',
    label: 'Write the store page',
    request:
      'Design writes a plain description of a mail-sorting puzzle game set in a village post office, ' +
      'then community turns it into store page copy and a one-line pitch.',
  },
];
