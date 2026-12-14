/**
 * Requests a visitor to the website can pick from. Each one is run for real, once, with
 * `npm run record -- --real`, and the recording is what the site replays. Visitors never
 * trigger a model call.
 *
 * Each is a different kind of job for a different client, and each says what is known about
 * the client, because the studio's rules forbid inventing facts. The first names no team and
 * asks for all of them. The others name their teams, and run in the order they name.
 *
 * `model` is the model an example is recorded with, so the site shows more than one. An
 * entry without it uses the company's own.
 */
export const requests = [
  {
    id: 'bookshop-afternoons',
    label: 'Is a story hour worth it for a quiet bookshop?',
    model: 'claude-sonnet-5-5',
    request:
      'Our client is a second-hand bookshop on a side street, run by its owner and one part-timer, open 10 to 6. ' +
      'Weekday afternoons are quiet, and there is $60 a month to spend. ' +
      'Is a weekly after-school story hour a good way to bring people in? I want every team to weigh in, and if the answer is yes, say what the first month takes.',
  },
  {
    id: 'bakery-newsletter',
    label: 'What should a bakery\'s first newsletter say?',
    request:
      'Our client is a sourdough bakery with a queue on Saturdays and 300 email addresses collected on a sheet by the till. It has never sent an email. ' +
      'Insight looks into what brings people back to a neighbourhood bakery, with sources. ' +
      'Then copy drafts three subject lines and the opening paragraph of the first newsletter.',
  },
  {
    id: 'florist-window',
    label: 'How should a florist\'s spring window look?',
    model: 'claude-opus-5-5',
    request:
      'Our client is a florist with a shop window two metres wide and $80 to spend on it. Tulips and ranunculus are in season. ' +
      'Creative describes a simple, original look for the spring window, with one key image. ' +
      'Then production turns it into a checklist for the week before.',
  },
  {
    id: 'cafe-review',
    label: 'How should a café answer a one-star review?',
    model: 'claude-fable-5-2',
    request:
      'Our client is a café. A one-star review says: "Waited 25 minutes for two coffees on Saturday morning and nobody said sorry." ' +
      'The owner confirms that Saturdays are short-staffed. ' +
      'Strategy says what the café should change first. Then copy drafts a short public reply for the owner to approve.',
  },
];
