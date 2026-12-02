import today from './today.webp'

/**
 * What Recall says before Connect, in the structure of the Folio and Chronicle pages: a hero, a picture of the built
 * app with the consent card Hypersona shows, what it does, and three steps. Everything in the picture is synthetic
 * and stored nowhere.
 */

/** A screenshot of the built app, Today with synthetic data, shown in the window on a wide screen. */
export const SHOT = today

/**
 * What the consent card in the picture lists: the kinds Recall asks for (`access` in src/store.ts), grouped the way
 * a person reads them, with their actions. Memories are sensitive, so the card shows them off until the person
 * switches them on.
 */
export const ROWS: { kind: string, actions: string, on: boolean, sensitive?: boolean }[] = [
  { kind: 'Projects, tasks and lines', actions: 'See, add, change and delete', on: true },
  { kind: 'Answers and reviews', actions: 'See, add, change and delete', on: true },
  { kind: 'Asks and runs from your agents', actions: 'See only', on: true },
  { kind: 'Calendar and attached files', actions: 'See only', on: true },
  { kind: 'Memories', actions: 'See, add, change and delete', on: false, sensitive: true },
]

export const FEATURES: { icon: 'today' | 'lines' | 'review', title: string, text: string }[] = [
  { icon: 'today', title: 'Your day, with your agents', text: 'Today puts your calendar, what is due, what agents finished and what they ask you on one timeline.' },
  { icon: 'lines', title: 'Lines agents follow', text: 'A line is work you hand out again and again: what to read first, how it is done and the checks a result must pass.' },
  { icon: 'review', title: 'Agents ask, only you answer', text: 'Results wait for your review. Approve, or send back with a comment the agent reads on its next run.' },
]

export const STEPS: [string, string][] = [
  ['Connect', 'Sign in on Hypersona. Recall never sees how you sign in.'],
  ['Choose what it sees', 'Hypersona shows what Recall asks for: your board, the asks and runs of your agents, your calendar and files, and your memories. You say yes or no, kind by kind.'],
  ['Hand work to your agents', 'Connect Claude, ChatGPT or Cursor to Hypersona too. They claim tasks, ask when they need you and deliver on the same board.'],
]
