/**
 * Requests a visitor to the website can pick from. Each one is run for real, once, with
 * `npm run record -- --real`, and the recording is what the site replays. Visitors never
 * trigger a model call.
 *
 * Each asks for one decision or one thing to be made, so a visitor can tell from the
 * question what a good answer would look like. The first names no team, so it follows the
 * default route through all of them. The others name their teams, and run in the order they
 * name.
 */
export const requests = [
  {
    id: 'mail-sorting-game',
    label: 'Should our next game be a mail-sorting puzzle?',
    request:
      'Is a short, cozy puzzle game about sorting mail in a village post office worth making as our next game? ' +
      'If it is, what would it take to announce it?',
  },
  {
    id: 'price-or-free',
    label: 'Charge up front, or free with a paid upgrade?',
    request:
      'Research looks into whether short puzzle games do better sold at a low fixed price or free with a paid full version, ' +
      'then strategy makes the call for our mail-sorting game.',
  },
  {
    id: 'store-page',
    label: 'What should the store page say?',
    request:
      'Design describes the look of the store page for our mail-sorting puzzle game, with one key image, ' +
      'then writing turns it into store page copy and a one-line pitch.',
  },
];

/**
 * One request that is run once with each model, so a visitor can set the same job side by
 * side: what each model wrote, how long it took and what it cost. `npm run compare` makes
 * the recordings. It names two teams that neither search nor make pictures, so the models
 * are the only thing that differs, and the dearest of them stays affordable.
 *
 * It says what the game is and which facts are settled. An earlier wording gave the teams
 * nothing to go on, and the house rules, which forbid inventing facts, left them with a
 * careful answer about very little.
 */
export const comparison = {
  id: 'launch-week',
  label: 'What should launch week lead with?',
  request:
    'Our next game is a mail-sorting puzzle set in a village post office. You sort letters into pigeonholes by street, stamp and size. ' +
    'These facts are confirmed: 40 hand-made levels, no timer, no score, and a colour-blind mode. ' +
    'Strategy picks the one thing launch week should lead with and says why. Then Writing drafts the announcement post in about 100 words.',
};
