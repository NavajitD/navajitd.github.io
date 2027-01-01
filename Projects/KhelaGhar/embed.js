/* Khela Ghar: put any of its games on any page.
 *
 *   <script src="https://navajitd.github.io/Projects/KhelaGhar/embed.js" async></script>
 *   <khela-ghar game="betaal"></khela-ghar>
 *
 * Attributes
 *   game       betaal, kumir-danga, barsega, varjit or na-sakhi
 *   date       2027-01-26: play that day's game instead of today's
 *   tale       in Betaal, always the same tale: ashes, lion, heads…
 *   riddle     in Na Sakhi, always the same riddle: 1 to 30
 *   share-url  the link that goes into the text players share
 *   crowd      off: don't count answers or show how everyone else did
 *
 * Events on the element, each with its facts in event.detail: khela-ghar:ready,
 * khela-ghar:end, and what happens in between, which differs from game to game.
 *
 * It was first called Playground. Pages from then have <playground-game>, listen for
 * playground: events and load ../Playground/embed.js, and all of that still works.
 */
(() => {
  if (!('customElements' in window) || customElements.get('khela-ghar')) return;

  const here = document.currentScript?.src || 'https://navajitd.github.io/Projects/KhelaGhar/embed.js';
  // Where each game lives, what to call it, and about how tall it is until it says so itself
  const GAMES = {
    betaal: ['betaal/', 'Betaal, the ghost’s question', 800],
    'kumir-danga': ['kumir-danga/', 'Kumir Danga, the crocodile’s river', 790],
    barsega: ['barsega/', 'Barsega, will it rain?', 740],
    varjit: ['../Varjit/play.html', 'Varjit, the forbidden letter game', 740],
    'na-sakhi': ['na-sakhi/', 'Na Sakhi, he isn’t her lover', 590],
  };
  const all = new Set();

  class KhelaGhar extends HTMLElement {
    static observedAttributes = ['game', 'date', 'tale', 'riddle', 'share-url', 'crowd'];
    static events = 'khela-ghar'; // what their names start with

    connectedCallback() {
      all.add(this);
      this.style.display ||= 'block';
      this.load();
    }

    disconnectedCallback() {
      all.delete(this);
    }

    attributeChangedCallback() {
      if (this.frame) this.load();
    }

    /** Load the game again with the element's current attributes. */
    load() {
      const [path, title, height] = GAMES[this.getAttribute('game')] || GAMES.betaal;
      const url = new URL(path, here);
      url.searchParams.set('embed', '1');
      for (const [name, key] of [['date', 'date'], ['tale', 'tale'], ['riddle', 'riddle'], ['share-url', 'share'], ['crowd', 'crowd']]) {
        if (this.getAttribute(name)) url.searchParams.set(key, this.getAttribute(name));
      }
      const frame = document.createElement('iframe');
      frame.src = url;
      frame.title = title;
      frame.allow = 'clipboard-write; web-share';
      frame.style.cssText = `display:block;width:100%;height:${height}px;border:0;color-scheme:normal`;
      this.frame = frame;
      this.replaceChildren(frame);
    }

    hear({ source, type, data }) {
      if (type === 'size') {
        this.frame.style.height = `${data.height}px`;
        return;
      }
      const detail = { game: source, ...data };
      if (detail.result) detail.result = { game: detail.game, ...detail.result };
      this.dispatchEvent(new CustomEvent(`${this.constructor.events}:${type}`, { detail, bubbles: true }));
    }
  }

  addEventListener('message', (event) => {
    if (!['khela-ghar', 'varjit'].includes(event.data?.source)) return;
    for (const game of all) {
      if (game.frame?.contentWindow === event.source) game.hear(event.data);
    }
  });

  customElements.define('khela-ghar', KhelaGhar);
  if (!customElements.get('playground-game')) customElements.define('playground-game', class extends KhelaGhar { static events = 'playground'; });
})();
