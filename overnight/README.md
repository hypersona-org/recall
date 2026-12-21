# Night shift: an agent you can check and undo

Night shift tidies your open Recall tasks while you sleep, and leaves you one note. In the morning Hypersona shows what it changed under **Activity**, and you undo what you did not want.

What it does is plain code in [`night.mjs`](night.mjs), not a model, so it does the same thing every time:

- a second task with the same name in the same project is dropped, and points at the first;
- a task that was due before today moves to nine this morning, unless it is in the backlog;
- a name with loose spaces or a small first letter is tidied.

It looks only at open tasks nobody claimed, changes at most 20 a night, never deletes, and leaves a task alone when you changed it in the meantime. When you turn it off while it works, it stops there: it can no longer leave its note, so its log and **Activity** say what it did.

## What it may do

It is a client of its own, not Recall. It asks to read and change tasks, and to read and add updates (its note), nothing else. The approval page asks one thing more: **Works while you're away**. Leave that off and the agent cannot sign in at night. You can turn it off later on the agent's page under Apps and agents; its next sign-in is then refused.

At night it proves who it is with its own key. It never holds your sign-in: the token from the moment you connected it is thrown away.

## Set it up

You need Node 22.18 or later, and a Hypersona that offers "Works while you're away".

1. Make its key: `node overnight/cli.mjs key`. The private half stays in `~/.config/recall-overnight`, readable by you only. The public half goes in `overnight/key.public.json`: commit it.
2. Publish its identity: the next release serves `https://recall.hypersona.org/overnight/client.json`, with its name and public key. Without `key.public.json` the build leaves it out.
3. Register that address in the Developer area under **I host my own document**, and ask for a review. Until the review only you can connect it.
4. Connect it: `node overnight/cli.mjs connect` prints an address. Open it on the same computer, choose the persona your board is in, and leave **Works while you're away** on.

`VITE_HYPERSONA` names another Hypersona, `RECALL_NIGHT_CLIENT_ID` another address for the document, and `RECALL_NIGHT_HOME` another folder for the key.

## Run it

```shell
node overnight/cli.mjs run --dry-run   # says what it would change, and changes nothing
node overnight/cli.mjs run
```

Hypersona does not run agents. Let your own computer or server start it, for example at three every night with cron:

```
0 3 * * * cd /path/to/recall && node overnight/cli.mjs run
```

## Show it to someone

1. The evening before, add these tasks in Recall: "Call the dentist" due three days ago, "buy milk", "Buy milk", and "Book the train to Ghent".
2. Let it run overnight, or run it once.
3. In the morning open Recall's Today: the note says what it did. "Book the train to Ghent" is untouched.
4. Open **Activity** in Hypersona: Night shift worked while you were away, and three tasks changed. Choose **Review and undo** and undo the dropped "Buy milk".
5. Open the agent's page, turn off **Works while you're away**, and run it again: Hypersona refuses its sign-in.
