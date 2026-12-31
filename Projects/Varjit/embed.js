/* Varjit: put the game on any page.
 *
 *   <script src="https://navajitd.github.io/Projects/Varjit/embed.js" async></script>
 *   <varjit-game></varjit-game>
 *
 * Attributes, all optional
 *   topic      mithai, city, animal, dish, country, produce or instrument
 *              (leave it out for the topic of the day)
 *   date       2027-01-26: play that day's game instead of today's
 *   theme      plain: no painted wall, your background shows through
 *   share-url  the link that goes into the text players share
 *   pack       your own topic, as JSON: {"name":"Board game","words":["ludo","carrom"]}
 *              or set it from a script: element.pack = { name, words }
 *
 * Events on the element: varjit:ready, varjit:letter, varjit:word, varjit:lamp
 * and varjit:end, each with its facts in event.detail.
 */
(() => {
  if (!('customElements' in window) || customElements.get('varjit-game')) return;

  const here = document.currentScript?.src || 'https://navajitd.github.io/Projects/Varjit/embed.js';
  const games = new Set();

  class VarjitGame extends HTMLElement {
    static observedAttributes = ['topic', 'date', 'theme', 'share-url', 'pack'];

    connectedCallback() {
      games.add(this);
      // A page may have set .pack before this script arrived.
      if (Object.hasOwn(this, 'pack')) {
        const { pack } = this;
        delete this.pack;
        this.pack = pack;
      }
      this.style.display ||= 'block';
      this.load();
    }

    disconnectedCallback() {
      games.delete(this);
    }

    attributeChangedCallback() {
      if (this.frame) this.load();
    }

    get pack() {
      try { return JSON.parse(this.getAttribute('pack')); } catch { return null; }
    }

    set pack(value) {
      if (value) this.setAttribute('pack', JSON.stringify(value));
      else this.removeAttribute('pack');
    }

    /** Load the game again with the element's current attributes. */
    load() {
      const url = new URL('play.html', here);
      url.searchParams.set('embed', '1');
      for (const [name, key] of [['topic', 'topic'], ['date', 'date'], ['theme', 'theme'], ['share-url', 'share']]) {
        if (this.getAttribute(name)) url.searchParams.set(key, this.getAttribute(name));
      }
      if (this.getAttribute('pack')) url.hash = new URLSearchParams({ pack: this.getAttribute('pack') });

      const frame = document.createElement('iframe');
      frame.src = url;
      frame.title = 'Varjit, the forbidden letter game';
      frame.allow = 'clipboard-write; web-share';
      frame.style.cssText = 'display:block;width:100%;height:740px;border:0;color-scheme:normal';
      this.frame = frame;
      this.replaceChildren(frame);
    }

    hear({ type, data }) {
      if (type === 'size') this.frame.style.height = `${data.height}px`;
      else this.dispatchEvent(new CustomEvent(`varjit:${type}`, { detail: data, bubbles: true }));
    }
  }

  addEventListener('message', (event) => {
    if (event.data?.source !== 'varjit') return;
    for (const game of games) {
      if (game.frame?.contentWindow === event.source) game.hear(event.data);
    }
  });

  customElements.define('varjit-game', VarjitGame);
})();
