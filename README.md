# Recall

A board you share with your agents, on [Hypersona](https://hypersona.org). Projects, tasks, the questions agents ask you, decisions and memory live in your own Hypersona, so Claude, ChatGPT, Cursor or any agent you allow over MCP works from the same board as you, whatever its vendor.

- **Today.** Your day on one timeline: calendar events, what is due, what your agents finished and what they ask you.
- **Projects and a board.** Each project has its tasks, progress, decisions, updates and attached documents, decks and photos. The board shows every task by where it stands; drag a card to hand it on.
- **Agents ask, only you answer.** An ask and its answer are separate kinds, so Hypersona lets an agent ask while only this app, yours, can answer.
- **Hand work to an agent.** Give a task to a named agent or let any agent claim it. Write `@claude` in an update and it waits in that agent's queue until it next checks in.
- **Memory.** What your agents know about you, shared by all of them. Fix one and every agent sees the fix. Memories are sensitive: only agents you allowed read them.
- **Open with.** An attached deck opens in Folio Slides, a document in Folio Docs, a photo in Chronicle.

It runs at https://hypersona-org.github.io/recall/ against the production Hypersona. Hypersona does not run or wake agents: an agent reads the board when you or its schedule start it.

## Run it

You need Node 22 or later and an account on [app.hypersona.org](https://app.hypersona.org).

1. `git clone https://github.com/hypersona-org/recall && cd recall && npm install`
2. Register the app in the Developer area at `https://app.hypersona.org/admin/developer`: **Register an app**, **Hypersona hosts the client ID document**, redirect URI `http://localhost:5173/`.
3. `echo "VITE_CLIENT_ID=<the client ID it shows>" > .env`
4. `npm run dev`, open `http://localhost:5173/` and press **Connect with Hypersona**.

Then connect an agent to Hypersona, allow it the board kinds, and ask it: "Claim the next open task on my Recall board and post updates as you go."

## The kinds

`shape/board.template.ttl` is Recall's own `board` 1.0.0 package: `Project`, `Task`, `Update`, `Ask`, `Answer` and `Decision`, with links between them and `attachment` links to anything else in the persona. A package's address starts with the Hypersona it is published on, so `npm run shape -- --base <url> --developer <name>` writes `shape/board.ttl` for one of them. Memories are Hypersona's own `Memory` kind (notes 1.1.0) and events its `Event` kind (calendar 1.0.0).

`.github/workflows/shapes.yml` checks the package on every pull request and publishes it from `main` to staging and production, with the publish credentials in the repository secrets. A published version never changes: to change the kinds, raise the version.

`src/kinds/` is generated from what production serves, never written by hand:

```shell
npm run shape -- --base https://app.hypersona.org --developer laurens --bind
```

## How it works

- `OAuthSession` and the `<hypersona-connect>` button handle sign-in and consent (OAuth with PKCE). Recall asks to keep the board kinds and your answers, only to read asks, events and attached files, and to keep memories. The person decides, kind by kind, and can switch persona or change Recall's access from the persona menu.
- `openSync` keeps a copy of each kind on the device, shows each change at once and stores it in the background, also offline. A live stream shows what agents change within a moment.

## Licence

Apache-2.0. Synthetic data only in examples.
