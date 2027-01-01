/* The chat on Khela Ghar's page. Its pieces are Numo's: bubbles, typing dots,
 * chips and the input bar. The answers come from server/llm/functions/agent.js,
 * as lines of `data: {"content":"…"}`. */

import { $, copy, el } from '/Projects/KhelaGhar/shared/kit.js?v=0a0d3bb1';
import { blocksOf } from '/Projects/KhelaGhar/agent/answer.js?v=3d26d802';

const AGENT = ['localhost', '127.0.0.1'].includes(location.hostname)
  ? 'http://127.0.0.1:5001/numo-3984a/us-central1/khelaGharAgent' // on this computer: see server/README.md
  : 'https://us-central1-numo-3984a.cloudfunctions.net/khelaGharAgent';
const REMEMBERED = 12; // messages that go along with a question

const chat = $('chat'), input = $('question'), send = $('send');
const hasKeyboard = !matchMedia('(pointer: coarse)').matches;
const conversation = [];
let isAnswering = false;

/** What the agent says for itself, such as why it gives no answer. */
class Told extends Error {}

/* ── Drawing ────────────────────────────────────────────────────────────── */

const drawPart = (part) => (typeof part === 'string' ? part
  : el(part.tag, part.href ? { href: part.href, target: '_blank', rel: 'noopener' } : {}, ...part.parts.map(drawPart)));

function drawBlock({ tag, name, text, parts, start, items }) {
  if (tag === 'p') return el('p', {}, ...parts.map(drawPart));
  if (tag !== 'code') return el(tag, start > 1 ? { start } : {}, ...items.map((item) => el('li', {}, ...item.map(drawPart))));
  const button = el('button', { type: 'button', textContent: 'Copy' });
  button.addEventListener('click', () => copy(button, text));
  return el('div', { className: 'file' },
    el('div', { className: 'file-name' }, el('span', { textContent: name }), button),
    el('pre', { tabIndex: 0 }, el('code', { textContent: text })));
}

/** Draws what changed since the last time, so that a file can be copied while the rest is written. */
function drawerOf(place) {
  const drawn = [];
  return (answer) => {
    const blocks = blocksOf(answer);
    for (const [i, block] of blocks.entries()) {
      const key = JSON.stringify(block);
      if (drawn[i] === key) continue;
      if (place.children[i]) place.children[i].replaceWith(drawBlock(block));
      else place.append(drawBlock(block));
      drawn[i] = key;
    }
    while (place.children.length > blocks.length) place.lastChild.remove();
    drawn.length = blocks.length;
  };
}

function addMessage(role, ...content) {
  const message = el('div', { className: `message ${role}` }, el('div', { className: 'msg-bubble' }, ...content));
  if (role === 'assistant') message.prepend($('chat').querySelector('.msg-avatar').cloneNode(true));
  chat.append(message);
  return message;
}

/* ── Asking ─────────────────────────────────────────────────────────────── */

async function readAnswer(question, draw) {
  const reply = await fetch(AGENT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      game: document.querySelector('[name=game]:checked').value,
      messages: [...conversation.slice(-REMEMBERED), { role: 'user', content: question }],
    }),
  });
  if (!reply.ok) throw new Told((await reply.json()).error);

  const reader = reply.body.pipeThrough(new TextDecoderStream()).getReader();
  let answer = '', rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new Told('The answer broke off. Ask me again.'); // the last line says it is complete
    const lines = (rest + value).split('\n');
    rest = lines.pop();
    for (const line of lines.filter((one) => one.startsWith('data: '))) {
      const said = JSON.parse(line.slice(6));
      if (said.error) throw new Told(said.error);
      if (said.done) return answer;
      answer += said.content;
      draw(answer);
    }
  }
}

// Follow an answer until its question is at the top, or the visitor moves.
let followed = null;
const follow = () => { if (followed) chat.scrollTop = followed.offsetTop - 16; };
new ResizeObserver(follow).observe(chat);
for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) chat.addEventListener(type, () => { followed = null; }, { passive: true });

async function ask(question) {
  isAnswering = send.disabled = true;
  $('chips')?.remove();
  followed = addMessage('user', question);
  const place = el('div'), dots = el('div', { className: 'typing-indicator' }, el('span'), el('span'), el('span'));
  const answering = addMessage('assistant', place, dots);
  answering.classList.add('is-writing');
  $('chat-status').textContent = 'The agent is writing';

  follow();
  const draw = drawerOf(place);
  try {
    const answer = await readAnswer(question, (text) => { draw(text); follow(); });
    conversation.push({ role: 'user', content: question }, { role: 'assistant', content: answer });
    $('chat-status').textContent = 'The answer is complete';
  } catch (err) {
    const why = err instanceof Told && err.message ? err.message : 'I can’t be reached right now. Try again in a moment.';
    place.append(el('p', { className: 'problem', textContent: why }));
    $('chat-status').textContent = why;
    if (!input.value) input.value = question; // to send it again
    grow();
  }
  dots.remove();
  follow();
  answering.classList.remove('is-writing');
  isAnswering = send.disabled = false;
}

/* ── The input bar, the chips and the download ──────────────────────────── */

function grow() {
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight + 3, 120)}px`; // 3: its borders
}
input.addEventListener('input', grow);
input.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return; // composing: Enter picks a Hindi or Bengali word
  e.preventDefault();
  $('ask').requestSubmit();
});

$('ask').addEventListener('submit', (e) => {
  e.preventDefault();
  const question = input.value.trim();
  if (!question || isAnswering) return;
  input.value = '';
  grow();
  if (!hasKeyboard) input.blur(); // puts the keyboard away, over the answer
  ask(question);
});

$('chips').addEventListener('click', (e) => {
  const chip = e.target.closest('button');
  if (!chip || isAnswering) return;
  if (hasKeyboard) input.focus(); // the chip goes away
  ask(chip.textContent);
});

$('skill').addEventListener('click', () => {
  const where = 'That is all I know, for a coding agent of your own. Unzip it into `.claude/skills` for Claude Code, or `.agents/skills` for Codex, Cursor and others, and ask there.';
  addMessage('assistant', ...blocksOf(where).map(drawBlock));
  followed = null;
  chat.scrollTop = chat.scrollHeight;
}, { once: true });

send.disabled = false;
