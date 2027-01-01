/* Khela Ghar was first called Playground, and pages that embedded a game then still
 * load this address. The new file knows their <playground-game> and its events too. */
{
  const script = document.createElement('script');
  script.src = new URL('../KhelaGhar/embed.js', document.currentScript?.src || 'https://navajitd.github.io/Projects/Playground/embed.js');
  document.head.append(script);
}
