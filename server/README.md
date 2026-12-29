# Server side

What runs in Firebase, next to the pages in this repository. Nothing here is
deployed automatically: run the command from the folder named.

| Folder | What | Deploy |
| --- | --- | --- |
| `llm` | The AI proxy both apps call. Only for signed-in users of the two apps. | `npm install --prefix functions && npx firebase deploy --only functions:healtheeLLM` |
| `myexpenses` | Firestore rules of MyExpenses | `npx firebase deploy --only firestore:rules` |
| `healthee` | Firestore rules of HealThee | `npx firebase deploy --only firestore:rules` |

`healtheeLLM` lives in the Numo project, beside `numoChat` and `saveProfile`.
Always deploy it with `--only functions:healtheeLLM`, so the others are left alone.

The rules at the root of the repository are the blog's (`recipes-7dc22`).
