// Does every model in functions/providers.js still answer? One small request to
// each, with the keys in the environment. Fails if a kind of request has nobody
// left to answer it. server/deploy.sh runs it; it prints no keys.
import { createProviders, KINDS, SECRETS } from './functions/providers.js';

// A red square.
const PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAIAAABt+uBvAAABC0lEQVR4nO3OMQ0AIAAEsfdvGhyw9gaSCujO9j34QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UGcH8T5QZwfxPlBnB/E+UHcBWwZ3g5gacwjAAAAAElFTkSuQmCC';
const QUESTION = 'What colour is it? Reply with JSON only: {"colour":"..."}';
const messagesFor = kind => [{
  role: 'user',
  content: kind === 'image' ? [{ type: 'text', text: QUESTION }, { type: 'image_url', image_url: { url: PHOTO } }] : `It is red. ${QUESTION}`,
}];

// Answers with one provider's keys only, so that no other can step in.
async function ask(kind, secret) {
  const complete = createProviders({ env: { [secret]: process.env[secret] } });
  try {
    const answer = await complete({ kind, messages: messagesFor(kind), isJson: true, maxTokens: 200 });
    return /red/i.test(answer) ? 'works' : `wrong answer: ${answer.slice(0, 80)}`;
  } catch (err) { return `${err.status || ''} ${err.message}`.trim(); }
}

console.warn = () => {}; // each failure is printed below
let allCovered = true;
for (const kind of KINDS) {
  const results = await Promise.all(SECRETS.map(async secret => [secret.split('_')[0].toLowerCase(), await ask(kind, secret)]));
  for (const [name, result] of results) console.log(`AI ${kind.padEnd(5)} ${name.padEnd(10)} ${result}`);
  if (!results.some(([, result]) => result === 'works')) allCovered = false;
}
if (!allCovered) console.log('Some requests have no model that answers. Change the models in server/llm/functions/providers.js.');
process.exitCode = allCovered ? 0 : 1;
