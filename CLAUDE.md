# navajitd.github.io

One repository for the site, its apps, the server code they need, and the tests
of all of it. Plain HTML, CSS and JavaScript: pages have no build step.

**Reproduce a bug before fixing it**: a failing test, or the live thing doing
it. The test stays.

## What is where

| Folder | What |
| --- | --- |
| `/` | The site: home, projects, blog, recipes, and the admin console (`admin.html`, `admin-*.js`) |
| `Projects/MyExpenses`, `Projects/HealThee` | Apps with accounts |
| `Projects/shared` | Code both of them use: `kit.js`, and `offline.js` for the service workers |
| `Projects/ArchiHelp` | Floor planner; everything runs in the browser |
| `Projects/KhelaGhar` | Khela Ghar: Betaal, Kumir Danga, Barsega and Na Sakhi, and the page that shows them with Varjit, the code to embed them and an agent. Other sites embed them: keep the address of `embed.js`, its attributes and `khela-ghar:` events, and `replay` in each `engine.js` working. When one of those changes, so does `server/llm/functions/khela-ghar/SKILL.md`. `node scripts/build-skies.mjs` makes Barsega's skies |
| `Projects/Playground` | Khela Ghar's first name. Its addresses lead to the new ones, and its `<playground-game>` and `playground:` events still work: keep them. Saved games and the counts in the database have that name too |
| `Projects/Varjit` | Daily word game. Other sites embed it: keep the address of `embed.js`, its attributes and `varjit:` events, and `replay` in `engine.js` working |
| `Projects/Sketches`, and the files in `Projects/` | Small pages of their own |
| `server` | What runs in Firebase for the apps, with how to deploy it |
| `content`, `scripts` | The Experience section's data, and the builds of it, the blog and the file stamps |
| `tests` | `unit`, `rules` (Firestore), `e2e` (browser) |

- Code two projects need goes in `Projects/shared`, not in both.
- `package.json` at the root holds the tools and the libraries tests use. A
  function deployed from `server` has its own, because Firebase uploads that
  folder alone.
- After changing a script, a stylesheet or Khela Ghar's skill: `npm run stamp`.
- `npm test`, `npm run test:rules`, `npm run test:e2e`. They run on every pull
  request, and a commit on `main` goes live only if they pass.

## What is not in this repository

| What | Used by | Where |
| --- | --- | --- |
| Firebase `recipes-7dc22` | Blog, admin, analytics, Khela Ghar's counts | Rules: `firestore.rules` |
| Firebase `expense-tracker-navajitd` | MyExpenses | Rules: `server/myexpenses` |
| Firebase `healthee-7e468` | HealThee | Rules: `server/healthee` |
| Function `healtheeLLM` in Firebase `numo-3984a` | AI in both apps | Source: `server/llm`. Groq, OpenRouter and Cerebras keys: that project's secrets |
| Function `khelaGharAgent` in Firebase `numo-3984a` | The agent on Khela Ghar's page | Source: `server/llm`. It answers anyone, within limits, with the same keys |
| WhatsApp scheduler's server, on Railway | `Projects/whatsapp-scheduler.html` | Not here |
| Numo, Mrs Font, Will You, Probashi, Aria | Linked from the site only | Not here |
| Firebase SDK, Chart.js, Lucide, p5, fonts | Pages, from public CDNs | The same versions of the main ones are in `package.json`, for the tests |

Numo's own source has had a copy of `healtheeLLM` too, last seen live in
September 2026. Deploying Numo from a copy that still has it replaces the one in
`server/llm`. See `server/README.md` before touching either.
