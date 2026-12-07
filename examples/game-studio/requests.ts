/**
 * Requests a visitor to the website can pick from. Each one is run for real, once, with
 * `npm run record -- --real`, and the recording is what the site replays. Visitors never
 * trigger a model call.
 *
 * The first names no team, so it follows the default route through all of them. The others
 * name their teams, and run in the order they name.
 */
export const requests = [
  {
    id: 'cosy-puzzle',
    label: 'Is this game worth making?',
    request:
      'We want our next game to be a short, cosy puzzle game about sorting mail in a village post office. ' +
      'Is it worth making, and what would it take to announce it?',
  },
  {
    id: 'store-page',
    label: 'Write the store page',
    request:
      'Design describes the look of a mail-sorting puzzle game set in a village post office, with one key image, ' +
      'then writing turns it into store page copy and a one-line pitch.',
  },
  {
    id: 'launch-week',
    label: 'Plan the launch week',
    request:
      'Research looks into what small studios usually have to get right in the week before a launch, ' +
      'then operations turns it into a launch-week checklist with owners and dates left blank.',
  },
];
