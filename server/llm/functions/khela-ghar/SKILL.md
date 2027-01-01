---
name: khela-ghar
description: Use when putting a Khela Ghar game (Betaal, Kumir Danga, Barsega, Varjit or Na Sakhi) on a website or in an app, or when building scores, streaks, leaderboards or analytics around one. Covers the embed tag, its events and results, plain pages, React, Vue and Angular, React Native, Flutter, Android and iOS, and checking scores on a server.
---

# Khela Ghar games

Five small daily games from India that any site or app can embed: free, with no key and no account. Navajit D (https://navajitd.github.io) made them. Play them at https://navajitd.github.io/Projects/KhelaGhar/. Each runs in an iframe and tells the page around it what happens. Everybody gets the same game on the same day. The games have no accounts, streaks or leaderboards: you build those from the events.

The files below are tested, and the paragraph after each says where it goes. They all use `betaal`: change it to the game you want.

## Embed one

```html embed.html
<khela-ghar game="betaal"></khela-ghar>
<script async src="https://navajitd.github.io/Projects/KhelaGhar/embed.js"></script>
```

Paste both lines into your page's HTML, where the game should go. In WordPress that is a Custom HTML block, and in Webflow, Squarespace and Wix the block for embedded code. There is nothing to install. If your editor takes the script out, use an iframe instead.

```html iframe.html
<iframe src="https://navajitd.github.io/Projects/KhelaGhar/betaal/?embed" title="Khela Ghar game" allow="clipboard-write; web-share" style="width:100%;height:800px;border:0"></iframe>
```

For places that allow no scripts. Paste it where the game should go. The height is yours to choose, and the game scrolls inside it. Your page doesn't hear the score this way.

- Load the script once per page, for any number of games.
- The tag takes the width of its container and sets its own height, which changes during play. Never set a height on it. The games are drawn for a column of 300 to 480 px and centre themselves in a wider one.
- Changing an attribute loads the game again. So one tag can switch between games: `document.querySelector('khela-ghar').setAttribute('game', 'barsega')`.
- You can style the tag itself: a margin, a border, or `border-radius` with `overflow: hidden`. You can't style what is inside it.
- To check that it works, listen for `khela-ghar:ready`. It comes within a few seconds.

## The games

| `game` | What the player does | `score` | `label` | Moves, for a server |
| --- | --- | --- | --- | --- |
| `betaal` | Hears a ghost's tale and says who was right before their head bursts | 1 if they answered in time, else 0 | `Answered` or `Head burst` | None: there is no right answer |
| `kumir-danga` | Holds a button to stand in a crocodile's river, three times, and lets go before he bites | 0 to 100, how much of the river they muddied | `62% mud` | `outs`: three times in ms |
| `barsega` | Sees five real skies and says whether the washing will get wet | 0 to 5 right calls | `4 of 5` | `calls`: five of `in` or `out` |
| `varjit` | Spells four words, and before each letter one letter is forbidden | Forbidden letters they got past, with no upper limit | None | `topic`, `seed`, `moves` |
| `na-sakhi` | Guesses what a riddle about a lover really describes, one line at a time | 4 if guessed on the first line, then 3, 2, 1, and 0 if he got away | `Line 2` or `Got away` | `guesses`: what they typed, `null` for a skipped line |

## Attributes

| Attribute | What it does |
| --- | --- |
| `game` | One of the five names above |
| `date` | `date="2027-01-26"` plays that day's game. Leave it out for today's, by the player's own clock |
| `tale` | Betaal only, always the same tale: `ashes`, `hands`, `heads`, `lion`, `poison`, `promise`, `garuda`, `petal`, `rescue` or `footprints` |
| `riddle` | Na Sakhi only, always the same riddle: 1 to 30 |
| `share-url` | The link in the text players share. Without it, the link goes to the game's own page |
| `crowd` | `crowd="off"` doesn't count the player's answer and doesn't show how everyone else did |

For another day, work the date out by the player's clock. `toISOString()` is in UTC, so for part of the day it is a day off:

```js another-day.js
const day = new Date();
day.setDate(day.getDate() - 1); // yesterday
document.querySelector('khela-ghar').setAttribute('date', day.toLocaleDateString('en-CA')); // like 2027-01-25
```

Put it in a `<script>` after the tag. The result then carries that day's date.

That is all of them. There is no attribute for a theme, colours, size, language, difficulty, number of tries, a player's name or a callback.

The games are in English, with a few words of Hindi and Bengali. In Na Sakhi players can answer in English, Hindi or Bengali.

### Varjit with your own words

Varjit also has a tag of its own, with a script of its own. Use it only for these extras: `pack` for your own words, `theme="plain"` for no painted wall, or `topic` for one of its own topics every day (`mithai`, `city`, `animal`, `dish`, `country`, `produce`, `instrument`). It also takes `date` and `share-url`, and its events start with `varjit:` instead of `khela-ghar:`. Leave `topic` out when you set a pack.

```html own-words.html
<varjit-game></varjit-game>
<script>
  document.querySelector('varjit-game').pack = {
    name: 'Board game',
    // 20 or more, the best known first. A comma means another name for the same thing:
    // chess and shatranj are one game. Different words are different entries.
    words: ['ludo', 'carrom', 'chess, shatranj', 'scrabble', 'monopoly'],
  };
</script>
<script async src="https://navajitd.github.io/Projects/Varjit/embed.js"></script>
```

Paste it where the game should go, and put in your own name and words: 20 or more, the best known first. Players get a new game from your list every day.

## Events

Each is a `CustomEvent` that bubbles from the tag up to `window`, with its facts in `event.detail`. Listen with `addEventListener`, before the script loads. There are no `onend` attributes.

| Event | When | `event.detail` |
| --- | --- | --- |
| `khela-ghar:ready` | Every time a game has loaded | `game`, `date`, `day`, `playing`, and `result`: `null`, or the result if this browser has already played it |
| `khela-ghar:end` | Once, when the player finishes | The result |

A result has `game`, `date` (`2027-01-26`), `day` (1 on the first day), `mode`, `score`, `outOf`, `label`, `share` (the text the player can share), and the game's own fields:

- `betaal`: `tale`, `question`, `answer`, `king` (the king's answer), `agreed`, `burst`
- `kumir-danga`: `outs`, `caught` (how many times)
- `barsega`: `calls`, `right` (five of true or false)
- `na-sakhi`: `riddle`, `lines`, `answer`, `guesses`, `found`, `line`
- `varjit`: `topic`, `name`, `seed`, `won`, `lamps`, `words`, `moves`, `ms`. It has no `outOf` and no `label`

Nothing in a result says who played. That comes from your own login.

`mode` is `daily` for the game of the day. Anything else is an extra round: leave it out of streaks and leaderboards. With a `tale` or `riddle` attribute it is always `extra`. With a `date` attribute it is still `daily`, and the result carries that date, so if you offer old games count only results whose `date` is today.

After the daily game players can go on with other rivers in Kumir Danga and other words in Varjit. Kumir Danga sends no `khela-ghar:end` for those, and Varjit sends one with `mode` `practice`.

What happens in between also arrives, each after `khela-ghar:`. Betaal: `start`, `burst`. Kumir Danga: `dip` (`dip`, `caught`, `mud`, `score`). Barsega: `sky` (`round`, `place`, `country`, `call`, `right`), and `call` and `settled` for a sky the player looked up. Varjit: `letter`, `word`, `lamp`. Na Sakhi: `start`, `guess` (`guess`, `right`, `line`, `over`).

## React

The component loads the script, renders the tag, passes every attribute on, and calls `onEnd` with the result.

```jsx KhelaGhar.jsx
'use client'; // only Next.js needs this line
import { useEffect, useRef } from 'react';

export function KhelaGhar({ onEnd, ...attributes }) {
  const tag = useRef(null);

  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://navajitd.github.io/Projects/KhelaGhar/embed.js';
    document.head.append(script); // no harm if it is already there
  }, []);

  useEffect(() => {
    const element = tag.current;
    const hear = (event) => onEnd?.(event.detail);
    element.addEventListener('khela-ghar:end', hear);
    return () => element.removeEventListener('khela-ghar:end', hear);
  }, [onEnd]);

  return <khela-ghar ref={tag} {...attributes} />;
}
```

Save it with your components, and put the game where you want it: `<KhelaGhar game="betaal" onEnd={(result) => console.log(result.score)} />`. Every attribute of the tag works on it. It is ready for Next.js, and there is nothing to install.

The same in TypeScript:

```tsx KhelaGhar.tsx
'use client'; // only Next.js needs this line
import { useEffect, useRef } from 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements { 'khela-ghar': HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement>; game?: string } }
  }
}

type Props = { game: string; onEnd?: (result: any) => void; [attribute: string]: unknown };

export function KhelaGhar({ onEnd, ...attributes }: Props) {
  const tag = useRef<HTMLElement>(null);

  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://navajitd.github.io/Projects/KhelaGhar/embed.js';
    document.head.append(script); // no harm if it is already there
  }, []);

  useEffect(() => {
    const element = tag.current;
    const hear = (event: Event) => onEnd?.((event as CustomEvent).detail);
    element?.addEventListener('khela-ghar:end', hear);
    return () => element?.removeEventListener('khela-ghar:end', hear);
  }, [onEnd]);

  return <khela-ghar ref={tag} {...attributes} />;
}
```

Save it with your components, and put the game where you want it: `<KhelaGhar game="betaal" onEnd={(result) => console.log(result.score)} />`. Every attribute of the tag works on it. It is ready for Next.js, and there is nothing to install.

## Vue

```vue KhelaGhar.vue
<script>
import { h } from 'vue';

export default {
  emits: ['end'],
  mounted() {
    const script = document.createElement('script');
    script.src = 'https://navajitd.github.io/Projects/KhelaGhar/embed.js';
    document.head.append(script); // no harm if it is already there
  },
  render() {
    return h('khela-ghar', { 'onKhela-ghar:end': (event) => this.$emit('end', event.detail) });
  },
};
</script>
```

Save it with your components, and put the game where you want it: `<KhelaGhar game="betaal" @end="(result) => console.log(result.score)" />`. Every attribute of the tag works on it. There is nothing to install or configure.

## Angular

```ts khela-ghar.component.ts
import { AfterViewInit, Component, CUSTOM_ELEMENTS_SCHEMA, ElementRef, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-khela-ghar',
  standalone: true,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: '<khela-ghar [attr.game]="game"></khela-ghar>',
})
export class KhelaGharComponent implements AfterViewInit {
  @Input() game = 'betaal';
  @Output() end = new EventEmitter<any>();

  constructor(private host: ElementRef<HTMLElement>) {}

  ngAfterViewInit() {
    if (typeof document === 'undefined') return; // rendering on a server
    // Not (khela-ghar:end) in the template: Angular takes what is before the colon for a target, like window.
    this.host.nativeElement.addEventListener('khela-ghar:end', (event) => this.end.emit((event as CustomEvent).detail));
    const script = document.createElement('script');
    script.src = 'https://navajitd.github.io/Projects/KhelaGhar/embed.js';
    document.head.append(script); // no harm if it is already there
  }
}
```

Add `KhelaGharComponent` to the `imports` of the component that shows the game, and put the game in its template: `<app-khela-ghar game="betaal" (end)="save($event)"></app-khela-ghar>`. `save` is yours to write, and gets the result. It needs Angular 15 or newer, and nothing else to install.

## Any other framework

Render the tag, load the script once, and add the listener with `addEventListener` when the component has mounted. Few frameworks can name an event with a colon in a template. Use `document` and `localStorage` only then too, because many frameworks render on a server first. In Svelte, a component can have only one `<script>` of its own, so load `embed.js` in `onMount`, with `document.createElement('script')`.

## In a mobile app

Open the game's own page in a web view, with JavaScript and DOM storage on.

| Game | Address | Name of the channel, interface or handler |
| --- | --- | --- |
| `betaal` | `https://navajitd.github.io/Projects/KhelaGhar/betaal/?embed` | `KhelaGhar` |
| `kumir-danga` | `https://navajitd.github.io/Projects/KhelaGhar/kumir-danga/?embed` | `KhelaGhar` |
| `barsega` | `https://navajitd.github.io/Projects/KhelaGhar/barsega/?embed` | `KhelaGhar` |
| `na-sakhi` | `https://navajitd.github.io/Projects/KhelaGhar/na-sakhi/?embed` | `KhelaGhar` |
| `varjit` | `https://navajitd.github.io/Projects/Varjit/play.html?embed` | `Varjit` |

Options go in the address, as in `?embed&date=2027-01-26`: `date`, `tale`, `riddle`, `crowd=off`, and `share` in place of `share-url`. Varjit takes `date`, `topic`, `theme` and `share`.

The events arrive as JSON text, `{"source":"khela-ghar","v":1,"type":"end","data":{...}}`. `type` is the event's name without `khela-ghar:`, and `data` is its detail. Ignore `size`. Varjit's `source` is `varjit`, and its `data` has no `game`.

### React Native

```jsx GameScreen.jsx
import { WebView } from 'react-native-webview';

export function GameScreen({ onEnd }) {
  return (
    <WebView
      source={{ uri: 'https://navajitd.github.io/Projects/KhelaGhar/betaal/?embed' }}
      onMessage={(event) => {
        const { type, data } = JSON.parse(event.nativeEvent.data);
        if (type === 'end') onEnd(data);
      }}
    />
  );
}
```

Install `react-native-webview` (with Expo: `npx expo install react-native-webview`), and show the game with `<GameScreen onEnd={(result) => console.log(result.score)} />`. It fills the space it is in.

### Flutter

```dart game_screen.dart
import 'dart:convert';
import 'package:flutter/widgets.dart';
import 'package:webview_flutter/webview_flutter.dart';

class GameScreen extends StatefulWidget {
  const GameScreen({super.key, required this.onEnd});
  final void Function(Map<String, dynamic> result) onEnd;

  @override
  State<GameScreen> createState() => _GameScreenState();
}

class _GameScreenState extends State<GameScreen> {
  late final WebViewController _controller;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel('KhelaGhar', onMessageReceived: (message) {
        final event = jsonDecode(message.message) as Map<String, dynamic>;
        if (event['type'] == 'end') widget.onEnd(event['data'] as Map<String, dynamic>);
      })
      ..loadRequest(Uri.parse('https://navajitd.github.io/Projects/KhelaGhar/betaal/?embed'));
  }

  @override
  Widget build(BuildContext context) => WebViewWidget(controller: _controller);
}
```

Run `flutter pub add webview_flutter`, save this file in `lib/`, and show the game with `GameScreen(onEnd: (result) => print(result['score']))`. For a release on Android, the app's manifest needs the `INTERNET` permission.

### Android

```kotlin GameMessages.kt
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject

class GameMessages(private val onEnd: (JSONObject) -> Unit) {
    @JavascriptInterface
    fun postMessage(text: String) {
        val event = JSONObject(text)
        if (event.getString("type") == "end") onEnd(event.getJSONObject("data"))
    }
}

fun showGame(webView: WebView, onEnd: (JSONObject) -> Unit) {
    webView.settings.javaScriptEnabled = true
    webView.settings.domStorageEnabled = true
    webView.addJavascriptInterface(GameMessages(onEnd), "KhelaGhar")
    webView.loadUrl("https://navajitd.github.io/Projects/KhelaGhar/betaal/?embed")
}
```

Add it to your app, give the app the `INTERNET` permission, and call `showGame(webView) { result -> Log.d("Game", result.getString("score")) }`. The result doesn't arrive on the main thread, so use `runOnUiThread` before you change anything on the screen.

### iOS

```swift GameMessages.swift
import WebKit

final class GameMessages: NSObject, WKScriptMessageHandler {
  let onEnd: ([String: Any]) -> Void
  init(onEnd: @escaping ([String: Any]) -> Void) { self.onEnd = onEnd }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let text = message.body as? String,
          let event = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
          event["type"] as? String == "end", let result = event["data"] as? [String: Any] else { return }
    onEnd(result)
  }
}

func gameView(onEnd: @escaping ([String: Any]) -> Void) -> WKWebView {
  let configuration = WKWebViewConfiguration()
  configuration.userContentController.add(GameMessages(onEnd: onEnd), name: "KhelaGhar")
  let view = WKWebView(frame: .zero, configuration: configuration)
  view.load(URLRequest(url: URL(string: "https://navajitd.github.io/Projects/KhelaGhar/betaal/?embed")!))
  return view
}
```

Add it to your app. `gameView { result in print(result["score"] ?? "") }` gives you a web view to put on your screen. In SwiftUI, wrap it in a `UIViewRepresentable`.

## Keep a streak

```html streak.html
<khela-ghar game="betaal"></khela-ghar>
<p>Days in a row: <b id="streak">0</b></p>
<script>
  function streak(days) {
    const day = new Date();
    const date = () => day.toLocaleDateString('en-CA'); // 2027-01-26, by the player's clock
    if (!days.has(date())) day.setDate(day.getDate() - 1); // today can still be played
    let run = 0;
    for (; days.has(date()); day.setDate(day.getDate() - 1)) run += 1;
    return run;
  }

  function keep(result) {
    const days = new Set(JSON.parse(localStorage.getItem('game-days') || '[]'));
    if (result?.mode === 'daily') days.add(result.date);
    localStorage.setItem('game-days', JSON.stringify([...days]));
    document.querySelector('#streak').textContent = streak(days);
  }

  addEventListener('khela-ghar:ready', (event) => keep(event.detail.result)); // null if still to play
  addEventListener('khela-ghar:end', (event) => keep(event.detail));
</script>
<script async src="https://navajitd.github.io/Projects/KhelaGhar/embed.js"></script>
```

Paste it where the game should go: the tag is in it. It counts the days in a row on which the player finished the daily game. The days are kept in the player's browser, so another device starts at 0. For players who sign in, store one row per player, game and date, and count the same way.

## Keep scores on your server

Players control their browser, so a score checked there proves nothing. Send the whole result to your server, play the moves again there, and store the score that comes out. Never store the score the browser sent.

On the page, one of these two:

```html send-score.html
<khela-ghar game="betaal"></khela-ghar>
<script>
  addEventListener('khela-ghar:end', ({ detail }) => {
    if (detail.mode !== 'daily') return; // extra rounds don't count
    fetch('/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(detail), // all of it: the server needs the moves
    });
  });
</script>
<script async src="https://navajitd.github.io/Projects/KhelaGhar/embed.js"></script>
```

Paste it where the game should go: the tag is in it. It sends each daily result to `/scores`, an address on your server. There, `checked-score.js` works out the real score.

```html leaderboard.html
<khela-ghar game="betaal"></khela-ghar>
<ol id="board"></ol>
<script>
  async function show({ game, date }) {
    const scores = await (await fetch(`/scores?game=${game}&date=${date}`)).json();
    document.querySelector('#board').replaceChildren(...scores.map(({ name, score }) => {
      const row = document.createElement('li');
      row.textContent = `${name}: ${score}`; // not innerHTML: players choose their names
      return row;
    }));
  }

  addEventListener('khela-ghar:ready', ({ detail }) => show(detail));
  addEventListener('khela-ghar:end', async ({ detail }) => {
    if (detail.mode !== 'daily') return; // extra rounds don't count
    await fetch('/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(detail), // all of it: the server needs the moves
    });
    show(detail);
  });
</script>
<script async src="https://navajitd.github.io/Projects/KhelaGhar/embed.js"></script>
```

Paste it where the game should go: the tag is in it. It sends each daily result to `/scores` on your server and lists the ten best of the day, which it gets from there as `[{ "name": "Asha", "score": 62 }]`.

On the server:

```js checked-score.js
import { replay as kumir } from './KhelaGhar/kumir-danga/engine.js';
import { replay as barsega } from './KhelaGhar/barsega/engine.js';
import { replay as sakhi } from './KhelaGhar/na-sakhi/engine.js';
import { makePack, replay as varjit, topicFor } from './Varjit/engine.js';
import { TOPIC_IDS, TOPICS } from './Varjit/topics.js';

const REPLAYS = new Map([
  ['kumir-danga', ({ date, outs }) => kumir(date, outs)],
  ['barsega', ({ date, calls }) => barsega(date, calls)],
  ['na-sakhi', ({ date, guesses }) => sakhi(date, guesses)],
  ['varjit', ({ date, moves }) => {
    const topic = TOPICS.find(({ id }) => id === topicFor(date, TOPIC_IDS));
    const { valid, over, score } = varjit(makePack(topic), { seed: date, moves });
    return { over: valid && over, score };
  }],
]);

/** The score to store, or null if these moves can't be right. */
export function checkedScore(result) {
  const replay = REPLAYS.get(result?.game);
  if (!replay) return null;
  const hours = Math.abs(Date.now() - Date.parse(result.date)) / 3600000;
  if (!(hours <= 36)) return null; // the player's today may be a day off yours
  try {
    const { over, score } = replay(result);
    return over && Number.isInteger(score) ? score : null;
  } catch {
    return null;
  }
}
```

Save it on your server, with the rules of the games next to it. Two commands copy them there: `npx degit NavajitD/navajitd.github.io/Projects/KhelaGhar KhelaGhar` and `npx degit NavajitD/navajitd.github.io/Projects/Varjit Varjit`. `package.json` needs `"type": "module"`. `checkedScore(result)` gives the score to store, or `null` for a result to refuse.

```js server.js
import express from 'express';
import { checkedScore } from './checked-score.js';

const app = express();
const scores = new Map(); // yours to replace, with a database

/** Yours to write: who is signed in, from your own login and never from req.body. */
function playerOf(req) {
  return { id: req.ip, name: 'Somebody' };
}

app.post('/scores', express.json(), (req, res) => {
  const player = playerOf(req);
  const score = checkedScore(req.body);
  if (!player || score === null) return res.sendStatus(400);
  const { game, date } = req.body;
  const key = [game, date, player.id].join();
  if (!scores.has(key)) scores.set(key, { game, date, name: player.name, score }); // the first one counts
  res.sendStatus(204);
});

app.get('/scores', (req, res) => {
  const { game, date } = req.query;
  const best = [...scores.values()].filter((one) => one.game === game && one.date === date).sort((a, b) => b.score - a.score);
  res.json(best.slice(0, 10).map(({ name, score }) => ({ name, score })));
});

app.use(express.static('public'));
app.listen(3000);
```

Run `npm install express`, put the page in a folder named `public` next to this file, and start it with `node server.js`. It works as it is, but everybody is called Somebody and the scores are gone when it stops. Two things are yours to write: `playerOf`, which says who is signed in, and a database in place of `scores`.

- Take the player from your own login, never from what the browser sent, or anybody can post as somebody else. Keep the first score per player, game and date.
- `checked-score.js` is an ES module, so the files around it use `import` for everything, never `require`.
- Laravel and Django check their CSRF token by themselves: Laravel for every route in `routes/web.php`, with no middleware to add, and Django for every view without `csrf_exempt`. In Laravel the route can't be in `routes/api.php`, which puts `/api` before the address and doesn't know who is signed in.
- Betaal has no right answers, so it has no score to check or to rank. Count who played, or who agreed with the king.
- A replay proves that the moves give that score, not that a person made them: the files that decide each day's game are public.

The rules run only in JavaScript. A server in another language starts Node and gives it the result on its standard input:

```js check.js
// Reads a result as JSON, and prints the score or null.
import { checkedScore } from './checked-score.js';
let text = '';
for await (const part of process.stdin) text += part;
console.log(JSON.stringify(checkedScore(JSON.parse(text))));
```

Put it next to `checked-score.js`. It reads a result from its standard input and prints the score or `null`. Your server needs Node for it. Never build a shell command from a result: it holds words the player typed. Laravel and Django refuse a post without their CSRF token, so add it to the headers where the page sends the result: `'X-CSRF-TOKEN': '{{ csrf_token() }}'` in Laravel, `'X-CSRFToken': '{{ csrf_token }}'` in Django.

```php scores.php
<?php
function checkedScore(string $body): ?int {
  $process = proc_open(['node', __DIR__ . '/check.js'], [['pipe', 'r'], ['pipe', 'w']], $pipes);
  fwrite($pipes[0], $body);
  fclose($pipes[0]);
  $score = json_decode(stream_get_contents($pipes[1]));
  fclose($pipes[1]);
  proc_close($process);
  return $score;
}

$body = file_get_contents('php://input');
$score = checkedScore($body);
if ($score === null) {
  http_response_code(400);
  exit;
}
$result = json_decode($body, true);
// Yours to write: save $score for the player from your own login, $result['game'] and
// $result['date'], with a prepared statement, and keep the first one.
http_response_code(204);
```

Put it next to `check.js` and `checked-score.js`, and have the page send results to `/scores.php` instead of `/scores`. Saving the score is yours to write, where the comment is. Your host has to allow `proc_open` and have Node.

```python scores.py
import json, subprocess
from pathlib import Path

CHECK = Path(__file__).with_name('check.js')

def checked_score(body):
    """The score for a request's body, parsed or not, or None to refuse it."""
    if not isinstance(body, (bytes, str)):
        body = json.dumps(body)
    if isinstance(body, str):
        body = body.encode()
    done = subprocess.run(['node', CHECK], input=body, stdout=subprocess.PIPE)
    return json.loads(done.stdout or 'null')
```

Put it next to `check.js` and `checked-score.js`, and call `checked_score` with the body of the request, in any framework. Your server needs Node.

## Get these right

- Dates are days by the player's own clock. Write today's as `new Date().toLocaleDateString('en-CA')`.
- `khela-ghar:ready` comes on every visit and repeats an old result. Key what you store on game and date, and nothing is counted twice.
- Keep your own record of results. Some browsers clear the storage of embedded pages, and then `result` is `null` for somebody who has played.
- `guesses` and `share` hold words the player typed. Show them with `textContent`, never `innerHTML`.
- With a Content-Security-Policy, allow `https://navajitd.github.io` in `script-src` and in `frame-src`.
- The games need JavaScript and a connection. They don't work offline.

## Terms

The games are free, with no ads, no key and no account. Any site or app may embed them, a commercial one too. Their code has no open-source licence: you may copy the rules of the games to your server to check scores, but ask their maker at https://navajitd.github.io before you use more of it.

## Privacy

- No cookies and no trackers. A saved game stays in the player's browser.
- A finished game adds one to a count of answers in Khela Ghar's database, to show how everyone else did. Nothing about the player is stored with it. In Na Sakhi the likeliest wrong guesses have counts too. `crowd="off"` stops all of this. Varjit counts nothing.
- What a player types goes to the page around the game and nowhere else.
- Barsega asks Open-Meteo.com for live weather, only when a player looks up a place.
- GitHub Pages serves the games and Google's Firestore keeps the counts. Like any host, both see a player's IP address.
- Whether a law, such as the GDPR, asks you for a notice or for consent is yours to decide from this.

## Playground, the first name

Everything from when Khela Ghar was called Playground still works: the `<playground-game>` tag, its `playground:` events, and the old addresses with a handler named `Playground`. You don't have to change anything. If you want the new names, change the tag and its listeners together, because `<khela-ghar>` sends only `khela-ghar:` events. New code should use the new names.
