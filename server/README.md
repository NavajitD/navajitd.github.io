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

The rules at the root of the repository are the blog's (`recipes-7dc22`).
