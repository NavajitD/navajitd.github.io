/* What everyone else did. The site's database keeps one number per answer to
 * each question, and nothing about who gave it. When it can't be reached, the
 * games carry on without it. The collection has Khela Ghar's first name.
 */

const DATABASE = 'projects/recipes-7dc22/databases/(default)/documents';
const API = `https://firestore.googleapis.com/v1/${DATABASE}`;
const LETTERS = 'abcdefghij';
// On your own machine the votes stay in the browser, so testing never counts.
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const off = new URLSearchParams(location.search).get('crowd') === 'off';

const ask = async (url, body) => {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error(response.status);
  return response.json();
};

/** Add one to an answer (0 to 9) of a question, and get the count of each. Null when that fails. */
export async function vote(poll, answer) {
  if (off) return null;
  const key = LETTERS[answer];
  try {
    if (local) {
      const counts = JSON.parse(localStorage.getItem(`crowd:${poll}`) || '{}');
      counts[key] = (counts[key] || 0) + 1;
      localStorage.setItem(`crowd:${poll}`, JSON.stringify(counts));
    } else {
      await ask(`${API}:commit`, {
        writes: [{
          update: { name: `${DATABASE}/playground/${poll}`, fields: {} },
          updateMask: { fieldPaths: [] },
          updateTransforms: [{ fieldPath: key, increment: { integerValue: '1' } }],
        }],
      });
    }
  } catch { /* the count goes on without this one */ }
  return results(poll);
}

/** How many gave each answer: ten numbers, or null when nobody has or we can't tell. */
export async function results(poll) {
  if (off) return null;
  try {
    const fields = local
      ? JSON.parse(localStorage.getItem(`crowd:${poll}`) || '{}')
      : (await ask(`${API}/playground/${poll}`)).fields;
    const counts = [...LETTERS].map((key) => Number(fields[key]?.integerValue ?? fields[key]?.doubleValue ?? fields[key] ?? 0));
    return counts.some((n) => n > 0) ? counts : null;
  } catch {
    return null;
  }
}
