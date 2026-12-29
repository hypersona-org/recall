# Legal documents of Recall

The short terms, privacy notice and list of providers of Recall. The build writes each as a plain page at `/legal/<file name without .md>` on the app's own address ([`scripts/legal.mjs`](../scripts/legal.mjs)), and the app's client ID document links the terms and the privacy notice.

**All three are published and in force since 4 December 2026. The terms and the providers are at version 1.0, the privacy notice at 1.1 (29 December 2026).**

| File | Document | Page |
| --- | --- | --- |
| [terms.md](terms.md) | Recall: Terms of Use | `/legal/terms` |
| [privacy.md](privacy.md) | Recall: Privacy Notice | `/legal/privacy` |
| [providers.md](providers.md) | Recall: Providers | `/legal/providers` |

Hypersona's own documents (terms, privacy policy and the rest) are at https://hypersona.org/legal.

## Change a text

Edit the Markdown file and open a pull request. The diff is the review. The page follows with the next deploy of the app.

- Text in `[square brackets]` is a value or a choice that is still open. A published text has none: `scripts/legal.test.mjs` fails while one is left.
- Plain Markdown only: headings, paragraphs, lists, tables, bold, italics, links and email addresses. HTML in a file is shown as text, not run.
- The block at the top of a file holds `title`, `nav` (the short name in the page's menu), `order`, `version`, `date` (`yyyy-mm-dd`) and `status` (`draft` or `published`). A draft says so at the top of its page.
- A change that matters to users is a new version: raise `version` and set `date`.

Publishing a legal text is Laurens's decision; he reviews the texts himself.
