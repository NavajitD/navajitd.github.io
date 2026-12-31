/* The Playground: put any of its games on any page.
 *
 *   <script src="https://navajitd.github.io/Projects/Playground/embed.js" async></script>
 *   <playground-game game="betaal"></playground-game>
 *
 * Attributes
 *   game       betaal, kumir-danga, barsega, varjit or na-sakhi
 *   date       2027-01-26: play that day's game instead of today's
 *   tale       in Betaal, always the same tale: ashes, lion, heads…
 *   riddle     in Na Sakhi, always the same riddle: 1 to 30
 *   share-url  the link that goes into the text players share
 *   crowd      off: don't count answers or show how everyone else did
 *
 * Events on the element, each with its facts in event.detail: playground:ready,
 * playground:end, and what happens in between, which differs from game to game.
 */
(() => {
  if (!('customElements' in window) || customElements.get('playground-game')) return;

  const here = document.currentScript?.src || 'https://navajitd.github.io/Projects/Playground/embed.js';
  // Where each game lives, what to call it, and about how tall it is until it says so itself
  const GAMES = {
    betaal: ['betaal/', 'Betaal, the ghost’s question', 800],
    'kumir-danga': ['kumir-danga/', 'Kumir Danga, the crocodile’s river', 790],
    barsega: ['barsega/', 'Barsega, will it rain?', 740],
    varjit: ['../Varjit/play.html', 'Varjit, the forbidden letter game', 740],
    'na-sakhi': ['na-sakhi/', 'Na Sakhi, he isn’t her lover', 590],
  };
  const all = new Set();

  class PlaygroundGame extends HTMLElement {
    static observedAttributes = ['game', 'date', 'tale', 'riddle', 'share-url', 'crowd'];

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
      this.dispatchEvent(new CustomEvent(`playground:${type}`, { detail, bubbles: true }));
    }
  }

  addEventListener('message', (event) => {
    if (!['playground', 'varjit'].includes(event.data?.source)) return;
    for (const game of all) {
      if (game.frame?.contentWindow === event.source) game.hear(event.data);
    }
  });

  customElements.define('playground-game', PlaygroundGame);
})();
