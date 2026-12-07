/**
 * Requests a visitor to the website can pick from. Each one is run for real, once, with
 * `npm run record -- --real`, and the recording is what the site replays. Visitors never
 * trigger a model call.
 *
 * The first and third name their teams. The second names none, so it follows the default
 * route through all of them.
 */
export const requests = [
  {
    id: 'bakery-newsletter',
    label: 'Draft a first newsletter',
    request:
      'Insight looks into what brings people back to a neighbourhood bakery, ' +
      'then copy drafts three subject lines and an opening paragraph for the bakery\'s first newsletter.',
  },
  {
    id: 'bookshop-afternoons',
    label: 'Plan a small campaign',
    request:
      'A second-hand bookshop wants more people through the door on weekday afternoons. ' +
      'What should it try first, and what would the first month look like?',
  },
  {
    id: 'florist-window',
    label: 'Dress a shop window',
    request:
      'Creative describes a simple, original look for a florist\'s spring window, with one key image, ' +
      'then production turns it into a checklist for the week before.',
  },
];
