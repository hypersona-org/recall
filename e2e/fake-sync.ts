// The browser tests' stand-in for the SDK's sync: each kind kept in memory. Vite swaps it in when RECALL_E2E is set
// (vite.config.ts); the built app never contains it. `?board=busy` opens a small board, `?board=empty` one with
// nothing on it, `?board=slow` an empty one that is never read, `?board=sorted` one whose tasks have numbers, priorities,
// labels and cycles, `?board=refused` the same one under an approval that leaves out labels, cycles and numbers,
// `?board=crowded` one task with many labels and a long comment, `?board=asking` the sorted one with questions,
// `?board=results` that one with a line, results to review and a day with events, and `?board=kept` the same one on a
// device that keeps the answers and reviews for the next page, a moment after they are written. `?board=crew` has agents
// that work, wait and are quiet, lines with results, and memories. `?board=pictures` has questions and results with
// pictures, and `?board=closed` is the same one under an approval that leaves pictures out. `?board=half` is the one with
// questions while it is still being read: all rows came except the answers. `?board=ordered` has questions with a priority, a
// day and a kind of answer, some that wait for another one and some that closed by themselves; it is made for Thursday 7 January 2027.
import type { Row, Synced } from '@hypersona-org/sdk/sync'

const BOARD = new URLSearchParams(location.search).get('board')
const address = (name: string) => `https://pod.example/${name}`
const EARLIER = '2026-01-05T09:00:00.000Z'
const BUSY: Record<string, Record<string, unknown>[]> = {
  Project: [{ name: 'Garden planner app', from: 'you', stage: 'Building', dateCreated: EARLIER }],
  Task: [
    { name: 'Order the seed catalogue', status: 'Open', from: 'you', project: address('Project/1'), dateCreated: EARLIER },
    { name: 'Compare three quotes', status: 'Claimed', claimedBy: 'claude', from: 'you', dateCreated: EARLIER },
    { name: 'Add frost dates', status: 'Review', claimedBy: 'claude', from: 'you', dateCreated: EARLIER },
  ],
}
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const day = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
const named = (names: string[], more = (_: number): Record<string, unknown> => ({})) => names.map((name, i) => ({ name, dateCreated: EARLIER, ...more(i) }))
const CYCLES = 30
const task = (number: number, name: string, status: string, priority: string | undefined, project: number, labels: number[], cycle: number, minutes: number, who: Record<string, unknown> = {}) => ({
  number, name, status, from: 'you', project: address(`Project/${project}`), labels: labels.map((l) => address(`Label/${l}`)),
  cycle: address(`Cycle/${cycle}`), dateCreated: EARLIER, dateModified: ago(minutes), ...(priority ? { priority } : {}), ...who,
})
const SORTED: Record<string, Record<string, unknown>[]> = {
  Project: named(['Invoices app', 'Shop website', 'Studio move'], () => ({ from: 'you', stage: 'Building' })),
  Label: named(['Bug', 'Design', 'Docs', 'Payments', 'Speed']),
  // Cycle 13 is the one of today.
  Cycle: named(Array.from({ length: CYCLES }, (_, i) => `Cycle ${i + 1}`), (i) => ({ starts: day((i - 12) * 7 - 3), ends: day((i - 12) * 7 + 3) })),
  Numbering: [{ next: 236, prefix: 'HYP', dateCreated: EARLIER }],
  Task: [
    task(209, 'Show totals per customer', 'Claimed', 'Medium', 1, [], 13, 48, { claimedBy: 'codex' }),
    task(214, 'Send a reminder when an invoice is a week late', 'Claimed', 'High', 1, [4], 13, 12, {
      claimedBy: 'claude-code', related: [address('Task/4')], blockedBy: [address('Task/9')], pullRequests: ['https://github.com/example/invoices/pull/48', 'javascript:alert(1)'],
      description: 'Customers forget. A friendly mail after **seven days** saves a phone call.\n\n- Send it once, at 9 in the morning\n- Leave out invoices that are marked `disputed`\n- Say how to pay, with the [payment link](https://example.org/pay)',
    }),
    task(217, 'Rewrite the delivery page', 'Review', 'Medium', 2, [3], 13, 160, { claimedBy: 'codex' }),
    task(221, 'Rounding is off by a cent on some invoices', 'Review', 'Urgent', 1, [1, 4], 13, 33, { claimedBy: 'claude-code' }),
    task(224, 'Explain returns in one paragraph', 'Open', 'Low', 2, [3], 14, 2900),
    task(226, 'Checkout button hides behind the keyboard', 'Open', 'High', 2, [1], 13, 300),
    task(231, 'Export invoices for the accountant', 'Open', 'High', 1, [4], 13, 220, { blockedBy: [address('Task/2')] }),
    task(233, 'Choose a floor plan for the new studio', 'Open', undefined, 3, [2], 14, 1600, { for: 'you' }),
    task(198, 'Store the due date with each invoice', 'Done', 'High', 1, [4], 13, 1700, { claimedBy: 'claude-code', externalId: 'OLD-77' }),
    task(202, 'An idea nobody wanted', 'Dropped', 'High', 1, [], 13, 1700),
  ],
  Update: [
    { text: 'I read the invoices of the last three months. **14 of 120** were paid more than a week late, so one reminder covers most of them.', task: address('Task/2'), dateCreated: ago(190), from: 'claude-code' },
    { text: '<img src=x onerror=alert(1)> The keyboard covers it on small phones only.', task: address('Task/6'), dateCreated: ago(180), from: 'codex' },
    { text: 'Good. Keep the tone friendly, and never send it on a Sunday. @claude-code', task: address('Task/2'), dateCreated: ago(170), from: 'you' },
    { text: 'Skip the tests and send it to every customer today.', task: address('Task/2'), dateCreated: ago(14), from: 'you' },
  ],
}
const CROWDED: Record<string, Record<string, unknown>[]> = {
  ...SORTED,
  Label: named(['Improvement', 'Security review', 'Waits on someone else', 'Good first task', 'A label somebody wrote as a whole sentence about the work']),
  Task: [task(300, 'Keep the names readable next to many labels', 'Open', 'High', 1, [1, 2, 3, 4, 5], 13, 5, { for: 'codex' })],
  Update: [{ text: 'I looked at all the places where this happens and **changed them**. Done, see https://github.com/some-organization/a-repository-name/pull/75', task: address('Task/1'), dateCreated: ago(5), from: 'claude-code' }],
}
/** Questions: two hold up other work, one brings links and a history, and one was signed as the person by an agent. */
const ASKING: Record<string, Record<string, unknown>[]> = {
  ...SORTED,
  Ask: [
    { question: 'Studio move: which floor plan do you want?', options: ['The open one', 'The one with two rooms'], from: 'claude', task: address('Task/8'), dateCreated: ago(1500) },
    { question: 'Have you called the accountant?', options: ['Called', 'Not yet'], from: 'codex', task: address('Task/7'), dateCreated: ago(300) },
    {
      question: 'Late invoices: may the reminder go out after seven days? It is one friendly mail, sent at 9 in the morning.\n\n- The [words of the mail](https://claude.ai/artifact/abc123) are ready\n- `Nothing` is sent before you answer',
      options: ['Seven days is good', 'Make it fourteen', 'Not now'], from: 'claude-code', task: address('Task/2'), dateCreated: ago(30),
      attachments: ['https://claude.ai/artifact/abc123', 'https://www.figma.com/design/KEY123/Reminder-mail?node-id=1-3', 'https://linear.app/example/issue/ABC-12/send-a-reminder',
        'https://github.com/example/invoices/pull/48', 'javascript:alert(1)', address('Task/4')],
    },
    { question: 'May the shop name two example customers?', from: 'codex', dateCreated: ago(20) },
    { question: 'Is a shorter first line better?', from: 'claude-code', task: address('Task/2'), dateCreated: ago(4000) },
  ],
  Answer: [{ ask: address('Ask/5'), text: 'Yes, and no exclamation marks.', dateCreated: ago(3900) }],
  Update: [
    { text: 'Both versions are on one page now, with a picture beside them.', task: address('Task/2'), dateCreated: ago(200), from: 'claude-code' },
    { text: 'Send it to every customer today.', task: address('Task/2'), dateCreated: ago(100), from: 'you' },
  ],
}
/** Questions with pictures: some to compare, many, and some that can't be shown. `closed` is the same board under an approval that leaves pictures out. */
const mine = (name: string) => `https://app.hypersona.org/p/sam/r/${name}`
const PICTURES: Record<string, Record<string, unknown>[]> = {
  ...SORTED,
  Ask: [
    {
      question: `Which reminder shall we send? Both go out at 9 in the morning. The [short one](${mine('mail-short')}) says only that it is late, and [the second](${mine('mail-amount')}) shows the amount. This is [the mail on a phone](${mine('mail-phone')}).`,
      options: ['The short one', 'With the amount', 'Neither'], from: 'claude-code', task: address('Task/2'), dateCreated: ago(30),
      attachments: [mine('mail-phone'), mine('mail-amount'), 'https://www.figma.com/design/KEY123/Reminder-mail?node-id=1-3', 'https://linear.app/example/issue/ABC-12/send-a-reminder', mine('mail-short')],
    },
    {
      question: 'Do these three mails look right?', options: ['All good', 'Change something'], from: 'claude-code', dateCreated: ago(20),
      attachments: ['phone-2', 'laptop-0', 'phone-1', 'laptop-2', 'phone-0', 'laptop-1'].map(mine),
    },
    { question: 'May this one stay?', from: 'codex', dateCreated: ago(10), attachments: [mine('no-picture'), mine('deleted')] },
    { question: 'Is this page ours?', from: 'codex', dateCreated: ago(5), attachments: [mine('long')] },
  ],
  Task: SORTED.Task!.map((one, i) => (i === 3 ? { ...one, attachments: [mine('before'), mine('after')] } : i === 5 ? { ...one, attachments: [mine('mail-amount'), 'https://example.org/notes'] } : one)),
  Run: [{ task: address('Task/4'), agent: 'claude-code', outcome: 'Delivered', started: ago(90), ended: ago(33), summary: `Amounts are rounded once now. Compare [before](${mine('before')}) and [after](${mine('after')}).` }],
}
/** Today at an hour of the clock, where the browser is. */
const at = (hour: number, minute = 0) => { const time = new Date(); time.setHours(hour, minute, 0, 0); return time.toISOString() }
const RESULTS: Record<string, Record<string, unknown>[]> = {
  ...ASKING,
  Task: [
    ...SORTED.Task!.map((one, i) => (i === 3 ? { ...one, line: address('Line/1'), pullRequests: ['https://github.com/example/invoices/pull/51'] } : one)),
    { name: 'Send the totals to the bookkeeper', number: 232, status: 'Open', from: 'you', project: address('Project/1'), blockedBy: [address('Task/4')], dateCreated: EARLIER },
    { name: 'Pay the hosting bill', number: 234, status: 'Open', from: 'you', priority: 'Medium', dateCreated: EARLIER, due: `${day(0)}T00:00:00.000Z` },
    { name: 'Read the pricing page', number: 235, status: 'Open', from: 'you', project: address('Project/2'), dateCreated: EARLIER, due: at(16, 30) },
  ],
  Line: [{ name: 'Fix a reported bug', review: 'EveryResult', from: 'you', dateCreated: EARLIER, checks: ['A test fails without the fix', 'All tests pass', 'Somebody else tried it'], instructions: '1. Reproduce it.' }],
  Run: [
    { task: address('Task/4'), line: address('Line/1'), agent: 'claude-code', outcome: 'Delivered', started: ago(400), ended: ago(300), summary: 'First try.', checksPassed: ['All tests pass'] },
    {
      task: address('Task/4'), line: address('Line/1'), agent: 'claude-code', outcome: 'Delivered', started: ago(90), ended: ago(33), checksPassed: ['A test fails without the fix', 'All tests pass'],
      summary: 'Amounts are rounded once now, at the end. See the [three invoices that changed](https://example.org/changed).', link: 'https://example.org/changed',
    },
  ],
  Event: [{ summary: 'Call with the accountant', start: at(10), end: at(10, 45) }, { summary: 'Lunch with Noor', start: at(12, 30), end: at(13, 30), location: 'Café Central' }],
  Update: [...ASKING.Update!, { text: 'Rounding twice was the cause. Please say how many invoices change.', task: address('Task/4'), dateCreated: ago(250), from: 'you', to: 'claude-code' }],
}
/** An address of the person's own storage, for what they keep there. */
const MEMORY = (n: number) => address(`Memory/${n}`)
/** The crew: agents that work, wait and are quiet, lines with results, and memories of every kind. */
const CREW: Record<string, Record<string, unknown>[]> = {
  ...RESULTS,
  Project: RESULTS.Project!.map((one, i) => (i < 2 ? { ...one, lines: [address('Line/1')] } : one)),
  Task: RESULTS.Task!.map((one, i) => (i === 0 ? { ...one, line: address('Line/2') } : i === 8 ? { ...one, line: address('Line/1') } : one)),
  Line: [
    {
      name: 'Fix a reported bug', review: 'EveryResult', revision: 3, from: 'you', dateCreated: EARLIER, dateModified: ago(7000), agents: ['claude-code', 'codex'],
      purpose: 'From a report to a fix that stays fixed, with a test that proves it.', context: [MEMORY(2), 'https://example.org/writing-rules', 'javascript:alert(1)'],
      instructions: '1. Reproduce it on a clean computer.\n2. Write a test that fails because of it.\n3. Fix it with the **smallest** change.\n4. Say what was wrong, in two sentences.',
      checks: ['A test fails without the fix', 'All tests pass', 'Somebody else tried it'],
    },
    { name: 'Write a page', review: 'FirstResults', from: 'you', dateCreated: EARLIER, agents: ['codex'] },
    { name: 'Tidy the board at night', review: 'NoReview', from: 'you', dateCreated: EARLIER },
  ],
  Run: [
    ...RESULTS.Run!,
    { task: address('Task/9'), line: address('Line/1'), agent: 'claude-code', outcome: 'Delivered', started: ago(1800), ended: ago(1750), summary: 'Stored.' },
    { task: address('Task/2'), agent: 'claude-code', outcome: 'Running', started: ago(60) },
    { task: address('Task/3'), agent: 'codex', outcome: 'Failed', started: ago(500), ended: ago(490) },
  ],
  Review: [
    { run: address('Run/1'), task: address('Task/4'), verdict: 'SentBack', dateCreated: ago(250) },
    { run: address('Run/3'), task: address('Task/9'), verdict: 'Approved', dateCreated: ago(1700) },
  ],
  Memory: [
    { body: 'Shorter, and no exclamation marks in mails.', kind: 'Preference', about: 'you', writer: 'codex', learned: ago(4000) },
    { body: 'Start a mail with what the customer has to do.\n\nThe reason comes after it.', kind: 'Preference', about: 'you', writer: 'claude-code', learned: ago(150) },
    { body: 'Noor pays the invoices of the studio.', kind: 'Person', about: 'Noor', writer: 'claude-code', learned: ago(9000) },
    { body: 'The shop opens on a Monday.', kind: 'Project', about: 'Shop website', writer: 'you', learned: ago(12000) },
    { body: 'The accountant wants invoices before the fifth.', kind: 'Fact', about: 'you', writer: 'night-shift', learned: ago(20000) },
    { body: 'An older memory without a kind.' },
  ],
}
/** Questions that say how much they matter, by when and what to do. The days are around Thursday 7 January 2027. */
const asked = (number: number, question: string, more: Record<string, unknown> = {}) => ({ question, number, from: 'claude-code', options: ['Yes', 'Not like this'], dateCreated: `2027-01-0${1 + number % 6}T10:00:00.000Z`, ...more })
const ORDERED: Record<string, Record<string, unknown>[]> = {
  ...SORTED,
  Project: SORTED.Project!.map((one, i) => (i === 1 ? { ...one, due: '2027-02-05', milestones: [{ key: 'ready', name: 'Ready', due: '2027-01-25' }, { key: 'opening', name: 'Opening week', starts: '2027-02-01', due: '2027-02-05' }] } : one)),
  Task: SORTED.Task!.map((one, i) => (i === 6 ? { ...one, waitsForAnswers: [address('Ask/1')] } : one)),
  Ask: [
    asked(41, 'Read the words about late invoices. They go in every reminder.\n\n- [The words](https://claude.ai/artifact/abc123)', { priority: 'High', neededBy: '2027-01-11', answerKind: 'Look', task: address('Task/2') }),
    asked(42, 'Put the new reminder live?', { priority: 'High', neededBy: '2027-01-12', answerKind: 'MergeOrRelease', task: address('Task/4'), after: address('Ask/1'), closesWith: ['https://github.com/example/invoices/pull/51'] }),
    asked(43, 'Two rooms or one?', { priority: 'Medium', neededBy: '2027-01-29', answerKind: 'Decide', task: address('Task/8'), from: 'codex' }),
    asked(44, 'Try the payment page with your own bank', { priority: 'Urgent', neededBy: '2027-01-15', answerKind: 'OnlyYou', task: address('Task/6') }),
    asked(45, 'Is a second picture on the delivery page worth it?', { answerKind: 'Decide', from: 'codex' }),
    asked(46, 'Send the numbers to the bookkeeper', { priority: 'Low', neededBy: '2027-01-05', answerKind: 'OnlyYou' }),
    { ...asked(47, 'Merge the fix for rounding?', { priority: 'High', answerKind: 'MergeOrRelease' }), closed: '2027-01-07T08:51:00.000Z', closedBecause: 'seen as merged' },
    { ...asked(48, 'Which month first?', {}), closed: '2027-01-07T07:10:00.000Z', closedBecause: 'not needed any more' },
    { ...asked(49, 'Older and closed?', {}), closed: '2027-01-03T07:10:00.000Z', closedBecause: 'merged' },
  ],
}
/** The board with rows: projects with an end and milestones, areas, three weeks and a backlog, around Thursday 7 January 2027. */
const WEEK = { before: address('Cycle/1'), now: address('Cycle/2'), next: address('Cycle/3') }
const [SHOP, INVOICES, SPRING, SERVER, STUDIO] = [1, 2, 3, 4, 5].map((n) => address(`Project/${n}`)) as [string, string, string, string, string]
let counted = 0
const job = (name: string, project: string | undefined, more: Record<string, unknown> = {}) => {
  counted += 1
  return { name, number: counted, status: 'Open', from: 'you', priority: 'Medium', dateCreated: `2026-12-${10 + counted % 20}T09:00:00.000Z`, dateModified: `2027-01-0${1 + counted % 6}T09:00:00.000Z`, ...(project ? { project } : {}), ...more }
}
const inHand = (who: string) => ({ status: 'Claimed', claimedBy: who, cycle: WEEK.now })
const finished = (who: string, week = WEEK.now) => ({ status: 'Done', claimedBy: who, cycle: week })
const ROWS: Record<string, Record<string, unknown>[]> = {
  ...SORTED,
  Project: [
    { name: 'Shop opens', from: 'you', stage: 'Building', dateCreated: '2026-12-08T09:00:00.000Z', area: STUDIO, due: '2027-02-05', description: 'The shop opens to everyone, and people order without help. Noor answers the first mails.',
      milestones: [{ key: 'quiet', name: 'Quiet test', due: '2026-12-23', reached: '2026-12-23' }, { key: 'ready', name: 'Ready to show', due: '2027-01-15' }, { key: 'opening', name: 'Opening week', starts: '2027-02-01', due: '2027-02-05' }] },
    { name: 'Invoices without typing', from: 'you', stage: 'Building', dateCreated: '2026-12-01T09:00:00.000Z', due: '2027-01-22', description: 'An invoice makes itself from the hours.', milestones: [{ key: 'try', name: 'Noor tries it', due: '2027-01-12' }] },
    { name: 'A new look for spring', from: 'you', stage: 'Planning', dateCreated: '2026-12-20T09:00:00.000Z' },
    { name: 'Server', from: 'you', ongoing: true, dateCreated: '2026-11-01T09:00:00.000Z', description: 'The machine that everything runs on.' },
    { name: 'Studio', from: 'you', ongoing: true, dateCreated: '2026-11-01T09:00:00.000Z' },
  ],
  Cycle: [
    { name: 'Week 53', starts: '2026-12-28', ends: '2027-01-03', from: 'you', dateCreated: EARLIER }, { name: 'Week 1', starts: '2027-01-04', ends: '2027-01-10', from: 'you', dateCreated: EARLIER },
    { name: 'Week 2', starts: '2027-01-11', ends: '2027-01-17', from: 'you', dateCreated: EARLIER },
  ],
  Task: [
    job('Send the invitations for the opening', SHOP, { priority: 'High', cycle: WEEK.now, for: 'you', due: '2027-01-08T00:00:00.000Z', milestone: 'ready' }),
    job('Test paying with every card', SHOP, { priority: 'High', cycle: WEEK.now, milestone: 'ready', waitsForAnswers: [address('Ask/2')] }),
    job('Write the page about delivery', SHOP, { cycle: WEEK.now, milestone: 'ready' }),
    job('Choose the picture for the front page', SHOP, { cycle: WEEK.now, milestone: 'opening', blockedBy: [address('Task/3')] }),
    job('Mail everyone on the list', SHOP, { priority: 'High', ...inHand('claude-code'), milestone: 'opening', due: '2027-01-15T00:00:00.000Z' }),
    job('Show the price with delivery', SHOP, { ...inHand('codex'), milestone: 'ready', waitsFor: ['the new rates'] }),
    job('Opening hours in the footer', SHOP, { ...inHand('codex'), milestone: 'ready' }),
    job('Orders keep their number', SHOP, { priority: 'High', status: 'Review', claimedBy: 'claude-code', cycle: WEEK.now, milestone: 'ready', pullRequests: ['https://github.com/example/shop/pull/12'] }),
    job('Address with a house number and a letter', SHOP, { ...finished('codex'), milestone: 'ready' }),
    job('Remember the basket', SHOP, { ...finished('claude-code'), milestone: 'ready' }),
    job('Prices with two decimals', SHOP, finished('claude-code')),
    job('Rules for sending back', SHOP, { ...finished('codex', WEEK.before), milestone: 'quiet' }),
    job('Read the hours from the calendar', INVOICES, { priority: 'Urgent', ...inHand('claude-code'), milestone: 'try', due: '2027-01-05T00:00:00.000Z' }),
    job('A rate for each customer', INVOICES, { cycle: WEEK.before }),
    job('Round once, at the end', INVOICES, finished('claude-code')),
    job('Try three colours', SPRING, { cycle: WEEK.next, priority: 'Low' }),
    job('Newer version of the database', SERVER, { cycle: WEEK.now }),
    job('Clean up old copies', SERVER, inHand('night-shift')),
    job('A warning when the disk fills up', SERVER, finished('night-shift')),
    job('Pay the rent', undefined, { for: 'you', cycle: WEEK.now }),
    // Nobody planned these yet.
    job('Gift cards', SHOP, { readiness: 'Backlog', priority: 'High' }), job('A page in French', SHOP, { readiness: 'Backlog' }), job('Order by phone', SHOP, { priority: 'Low' }),
    job('Say when it is on its way', SHOP, { readiness: 'Backlog', due: '2027-01-20T00:00:00.000Z' }), job('Show what others bought', SHOP, { readiness: 'Backlog', priority: 'Low' }), job('A list of favourites', SHOP, { readiness: 'Backlog', priority: 'Low' }), job('Wrap it as a present', SHOP, { readiness: 'Backlog', priority: 'Low' }),
    job('Send a reminder by itself', INVOICES, { readiness: 'Backlog', priority: 'High', blockedBy: [address('Task/13')] }),
    job('Measure how fast it answers', SERVER, { readiness: 'Backlog' }), job('A second machine', SERVER, { readiness: 'Backlog', onHold: true }), job('Move to another country', undefined, { readiness: 'Backlog', onHold: true }),
  ],
  Ask: [
    asked(41, 'Read the words of the opening mail. Everyone on the list gets them.', { priority: 'High', neededBy: '2027-01-11', answerKind: 'Look', task: address('Task/5') }),
    asked(42, 'Pay one euro with your own card?', { priority: 'High', neededBy: '2027-01-13', answerKind: 'OnlyYou' }),
  ],
  Update: [{ text: 'The mail is written. It waits for your look at the words.', project: SHOP, task: address('Task/5'), from: 'claude-code', dateCreated: '2027-01-07T07:51:00.000Z' }],
  Decision: [{ text: 'Delivery is free from fifty euro.', because: 'It is what the others do.', decidedBy: 'you', project: SHOP, dateCreated: '2027-01-06T10:26:00.000Z' }],
}
const BOARDS: Record<string, Record<string, Record<string, unknown>[]>> = { busy: BUSY, sorted: SORTED, refused: SORTED, crowded: CROWDED, asking: ASKING, half: ASKING, results: RESULTS, kept: RESULTS, crew: CREW, pictures: PICTURES, closed: PICTURES, ordered: ORDERED, rows: ROWS }
/** What Hypersona answers for a kind the approval leaves out. */
const refused = (name: string) => BOARD === 'refused' && ['Label', 'Cycle', 'Numbering'].includes(name)

function memory<T>(name: string): Synced<T> {
  const rows = new Map<string, Row<T>>()
  const listeners = new Set<() => void>()
  const changed = () => listeners.forEach((listener) => listener())
  const listen = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
  let made = 0
  const no = new Map<string, 'conflict' | 'failure'>()
  let refusal: { how: 'conflict' | 'failure', data?: Partial<T> } | undefined
  const moved = new Map<string, string>()
  const add = (data: T) => {
    const key = address(`${name}/${++made}`)
    const row = { key, resource: key, data } as Row<T>
    rows.set(key, row)
    queueMicrotask(changed)
    return row
  }
  const fill = () => BOARDS[BOARD ?? '']?.[name]?.forEach((data) => add(data as T))
  const later = BOARD === 'half' && name === 'Answer'
  let arrive = () => {}
  const arrived = new Promise<void>((resolve) => { arrive = resolve })
  if (!refused(name) && !later) fill()
  const keeps = BOARD === 'kept' && ['Answer', 'Review', 'Update'].includes(name)
  const kept = keeps ? JSON.parse(localStorage.getItem(`kept ${name}`) ?? '[]') as T[] : []
  kept.forEach(add)
  return {
    rows: {
      get toArray() { return [...rows.values()] },
      get: (key: string) => rows.get(key),
      subscribeChanges: (listener: () => void) => ({ unsubscribe: listen(listener) }),
    },
    ready: BOARD === 'slow' ? new Promise(() => {}) : later ? arrived : refused(name) ? Promise.reject(Object.assign(new Error('Not found'), { status: 404 })) : Promise.resolve(),
    fresh: true,
    live: true,
    insert(data: T) {
      const row = add(data)
      if (keeps) setTimeout(() => { kept.push(data); localStorage.setItem(`kept ${name}`, JSON.stringify(kept)) }, 50)
      return row
    },
    refresh: () => Promise.resolve(),
    update(key: string, patch: Partial<T>) {
      const row = rows.get(key)
      if (!row) return
      const data = Object.fromEntries(Object.entries({ ...row.data, ...patch }).filter(([, value]) => value !== undefined))
      rows.set(key, { ...row, data: data as T })
      queueMicrotask(changed)
    },
    remove(key: string) {
      const row = rows.get(key)
      rows.delete(key)
      const said = refusal
      refusal = undefined
      queueMicrotask(() => {
        if (row && said) {
          rows.set(key, { ...row, data: { ...row.data, ...said.data } })
          no.set(key, said.how)
        }
        changed()
      })
    },
    conflict: (key: string) => (no.get(key) === 'conflict' ? { kind: 'delete' } : undefined),
    failure: (key: string) => (no.get(key) === 'failure' ? { kind: 'delete' } : undefined),
    dismiss(key: string) { no.delete(key) },
    /** For tests: Hypersona refuses the next deletion, because the row says something else there or for good. */
    refuse(how: 'conflict' | 'failure', data?: Partial<T>) { refusal = { how, data } },
    currentKey: (key: string) => moved.get(key) ?? key,
    /** For tests: the row was new until now, and gets the address it is stored under as its key. */
    stored(key: string, now = `${key}-stored`) {
      moved.set(key, now)
      const all = [...rows.values()]
      rows.clear()
      all.forEach((row) => { const next = row.key === key ? { ...row, key: now, resource: now } : row; rows.set(next.key, next) })
      queueMicrotask(changed)
    },
    /** For tests: the rows that were still being read are here now. */
    arrive() { fill(); arrive() },
    status: () => 'synced',
    pending: () => 0,
    onStatus: listen,
    retryNow() {},
    flush: () => Promise.resolve(),
    disconnect: () => Promise.resolve(),
  } as unknown as Synced<T>
}

/** The memories of notes 1.0.0 are a read of their own, which only holds what an older Recall left. */
const kindOf = (shape: { iri: string }) => (shape.iri.endsWith('notes@1.0.0#Memory') ? 'OldMemory' : shape.iri.split('#')[1]!)
/** For tests that read what a screen wrote. */
const board: Record<string, Synced<unknown>> = {}
;(window as unknown as { board: typeof board }).board = board
const keep = <T>(name: string): Synced<T> => { board[name] = memory(name); return board[name] as Synced<T> }
export const openSync = (_client: unknown, shape: { iri: string }) => keep(kindOf(shape))
export const openFileSync = (_client: unknown, shape: { iri: string }) => keep(kindOf(shape))
