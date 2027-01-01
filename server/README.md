# Server side

What runs in Firebase, next to the pages in this repository. A merge does not
deploy it. In [Cloud Shell](https://shell.cloud.google.com), once for each of
the two Google accounts that own the projects:

```bash
git clone --depth 1 https://github.com/NavajitD/navajitd.github.io ~/site && bash ~/site/server/deploy.sh
```

| Folder | What | Project |
| --- | --- | --- |
| `llm` | `healtheeLLM`, the AI proxy both apps call. Only for signed-in users of the two apps. | `numo-3984a` |
| `llm` | `khelaGharAgent`, which answers questions on Khela Ghar's page about embedding its games. For anyone, within limits. | `numo-3984a` |
| `myexpenses` | Firestore rules of MyExpenses | `expense-tracker-navajitd` |
| `healthee` | Firestore rules of HealThee | `healthee-7e468` |

The proxy runs in Numo's project and uses its pools of provider keys: the
secrets `GROQ_API_KEYS`, `OPENROUTER_API_KEYS` and `CEREBRAS_API_KEYS`. A
function keeps the version of a secret it was deployed with, so deploy again
after changing one.

Providers retire models. The deploy asks each model first, and stops if some
requests would have none. When AI fails in the apps, run it again: it prints
which model or key is at fault. The models are in `llm/functions/providers.js`.

`healtheeLLM` is a Firebase codebase of its own, `llm`, so deploying Numo leaves
it alone, provided Numo's source no longer has a copy. Remove that copy only
after deploying from here: before, Firebase would take it for a deleted
function.

`khelaGharAgent` knows what is in `llm/functions/khela-ghar/SKILL.md`, and hands
out the files in it word for word. The same skill is the download on the page:
`npm run stamp` packs it. Deploy the function before a page that needs it.

- To try it on a computer: `npx firebase emulators:start --only functions
  --project numo-3984a` in `llm`, then open the page from `localhost`.
- After a change to its instructions, its skill or the models, ask it the
  questions in `llm/questions.mjs` and read the answers. Each run spends about
  70 requests of the keys all the apps share.

The rules at the root of the repository are the blog's (`recipes-7dc22`).
