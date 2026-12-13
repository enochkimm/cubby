# Accessibility

What was checked on the website, what was changed because of it, and what has not been checked. The aim is WCAG 2.2 level AA. This is a record of a review, not a claim of conformance: no one who relies on a screen reader has used the site yet.

## How the office is made usable without seeing it

The 3D office is a picture of things the page also says in words. Nothing is shown only in the canvas.

| In the office | The same thing in the page |
| --- | --- |
| Who is doing what | The heading ("Quill is checking the draft."), read out when it changes |
| Where the job has got to | The list of steps under it, with the current one marked for assistive technology, and a ring on that team's button |
| A team waiting its turn (the "up next" sign) | "up next" beside the team's button, and in the heading |
| What each agent wrote | The activity list, where each new line is read out as it arrives |
| Name tags over figures, never less than 17 pixels tall | The same names in the heading, the activity list and the team page |
| Work pinned on a team's board | The work list, where each piece opens as a page |
| Finished work filed in the cubbies | The front desk's page, which lists every piece, and the reader, which lists them all beside the one being read |
| Which room a dot in the room bar stands for | Each dot is a button named for its room, and says "up next" when its team is waiting |
| Clicking or tapping a room | The row of room buttons, which on a phone names every room |
| A room brightening under the pointer | Nothing is said only by this. It marks a room as something to click, and each room button has its own focus ring |
| Squares rising from someone at work, and their equipment moving | The heading, which names who is working, and the step marked in the list |
| Dragging to look around | The turn-left, turn-right and reset buttons |

## Motion

- A visitor whose system asks for reduced motion gets a still office: nobody walks, nothing sways, spins or rises, a room pointed at brightens at once without swelling, and the camera cuts where it would glide. Thought bubbles, and the lead's lamp, still show who is working.
- Everyone gets a **Stop motion** button that does the same thing, because the office moves for as long as the page is open.
- A run that is playing can be **paused** and resumed, so the activity list can be read at any speed. A replay starts at its normal speed every time. Going faster is a choice, made with three labelled buttons, and never the default.
- During a run the view **follows the action** from room to room. "Follow the action" turns that off, and so does choosing a room. With motion stopped the view cuts between rooms and nothing glides.
- The **guided tour** never moves on by itself. Each stop waits for Next, its words are read out when it changes, and Skip or the Escape key leaves it. With motion stopped, the camera cuts from room to room and the coordinator stays at the front desk.

## What was checked, and how

All of this was done on the built site in headless Chrome.

- **Automated rules** (axe-core, WCAG 2 A and AA, 2.1, 2.2 and best practices) on seven states: the landing, a finished run, a team page, the reader, "how it works", the form that starts a request, and a phone-sized window. No violations remain.
- **Keyboard.** Every control is reached with Tab, in this order: the header links, the tour and test-run buttons, the view controls, the side panel, the room buttons. Each shows a focus ring. Dialogs take focus when they open, keep it while open, close on Escape, and hand focus back to the button that opened them.
- **Contrast.** Every piece of text was measured against what is behind it. The lowest is 4.6 to 1, for the grey secondary text on the page background; the minimum for text this size is 4.5.
- **Target size.** No button, link or field is smaller than 24 by 24 CSS pixels.
- **Narrow screens.** At 320 pixels wide nothing scrolls sideways.
- **Phone-sized touch screens**, emulated at 390 by 664 (a common iPhone with the browser's bars showing), 375 by 553, 360 by 660, 430 by 740, 320 by 568, and 664 by 390 held sideways. At each upright size from 360 wide, the landing's two buttons, the tour's Next button and the sentence that tells a run are on the first screen without scrolling. A swipe up or down that starts on the office scrolls the page; a swipe sideways turns the office and does not scroll. A tap anywhere inside a room's walls opens it. Text boxes are 16 pixels, so Safari does not zoom the page when one is tapped. The automated rules above were run again on seven phone states, and on the landing at 820 by 1180, 1024 by 768 and 1280 by 720, with no violations.
- **Stillness.** With motion stopped and the run paused, two pictures of the office three seconds apart are identical.

## What the review changed

- Headings skipped a level in the side panel and in the reader. They now go in order.
- Each new line of activity used to replace the whole list, which would make a screen reader repeat all four lines every time. Lines are now added one at a time.
- The introduction and the play button now come before the view controls in reading and tab order.
- The canvas is marked as an image with a description that points to the words beside it.
- Dialogs are named by their headings.
- The link to the code says where it goes.
- The stop-motion button and pause were added.
- The header no longer breaks words apart on a narrow screen.

## Not checked

- **A real screen reader.** The live regions and labels are written to the spec and pass automated rules, but nobody has listened to them in VoiceOver, NVDA or TalkBack.
- **Real devices.** The phone checks above were made in desktop Chrome pretending to be a phone. Nobody has held it: Safari's moving address bar, the notch and home bar, pinching to zoom the office, and how fast it runs on a phone's graphics chip are all untried. So are zoom to 200% and text spacing overrides.
- **High contrast and forced colours modes.**
- **The 3D view's own content.** Text painted inside the office (room names, the "up next" sign, the name plate) is small and decorative. It is repeated in the page, but it is not itself readable by assistive technology.
- **Colour vision.** Team colours are never the only way a team is identified, since the name is always beside the colour, but the palette has not been tested with a simulator.
