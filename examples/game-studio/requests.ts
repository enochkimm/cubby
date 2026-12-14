/**
 * Requests a visitor to the website can pick from. Each one is run for real, once, with
 * `npm run record -- --real`, and the recording is what the site replays. Visitors never
 * trigger a model call.
 *
 * Each is a different kind of job, so a visitor sees more than one thing the office does: a
 * decision that takes every team, a question answered from sources, and a reply to a person
 * that cannot be sent until someone approves it. Each says what is already known, because
 * the house rules forbid inventing facts, and a request that gives none gets a careful
 * answer about very little.
 *
 * The first names no team and asks for all of them. The others name their teams, and run in
 * the order they name.
 *
 * `model` is the model an example is recorded with, so the site shows more than one. An
 * entry without it uses the company's own.
 */
export const requests = [
  {
    id: 'mending-game',
    label: 'Should our next game be about mending pottery?',
    model: 'claude-sonnet-5-5',
    request:
      'Our next idea is a short, calm puzzle game about mending broken cups and bowls with gold seams, the way kintsugi does. ' +
      'You fit the pieces back together at your own pace. There is no timer and no score. ' +
      'Is it worth making as our next game? I want every team to weigh in, and if the answer is yes, say what a first playable version needs.',
  },
  {
    id: 'price-or-free',
    label: 'Charge up front, or free with a paid upgrade?',
    request:
      'We are close to finishing a puzzle game with 40 hand-made levels and no in-game purchases. ' +
      'Research looks into whether short puzzle games on Steam do better sold at a low fixed price or free with a paid full version, with sources. ' +
      'Then strategy makes the call for ours.',
  },
  {
    id: 'colour-blind-reply',
    label: 'A player cannot tell two stamps apart. What now?',
    model: 'claude-opus-5-5',
    request:
      'A colour-blind player emailed us about our mail-sorting game. They cannot tell the red and green stamps apart on level 12, and they are stuck. ' +
      'Development says what to check and what to change so that colour is never the only clue. ' +
      'Then writing drafts our reply to the player.',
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
