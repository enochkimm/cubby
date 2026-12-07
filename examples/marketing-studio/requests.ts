/**
 * Requests a visitor to the website can pick from. Each one is run for real, once, with
 * `npm run record -- --real`, and the recording is what the site replays. Visitors never
 * trigger a model call.
 *
 * Each asks for one decision or one thing to be made. The first and third name their teams.
 * The second names none, so it follows the default route through all of them.
 */
export const requests = [
  {
    id: 'bakery-newsletter',
    label: 'What should a bakery\'s first newsletter say?',
    request:
      'Insight looks into what brings people back to a neighbourhood bakery, ' +
      'then copy drafts three subject lines and an opening paragraph for the bakery\'s first newsletter.',
  },
  {
    id: 'bookshop-afternoons',
    label: 'Is a story hour worth it for a quiet bookshop?',
    request:
      'A second-hand bookshop wants more people through the door on weekday afternoons. ' +
      'Is a weekly after-school story hour a good way to do it, and what would the first month take?',
  },
  {
    id: 'florist-window',
    label: 'How should a florist\'s spring window look?',
    request:
      'Creative describes a simple, original look for a florist\'s spring window, with one key image, ' +
      'then production turns it into a checklist for the week before.',
  },
];
