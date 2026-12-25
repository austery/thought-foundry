// Choose how a Chinese article and its English originals show. The build marks
// both languages; without this script the originals stay folded.
(() => {
  const modes = ['folded', 'zh', 'both', 'en'];
  const body = /** @type {HTMLElement | null} */ (document.querySelector('.article-body'));
  const group = /** @type {HTMLElement | null} */ (document.querySelector('.reading-mode'));
  if (!body || !group) return;
  const buttons = Array.from(group.querySelectorAll('button'));
  const select = /** @type {HTMLSelectElement | null} */ (document.querySelector('.toc-mode select'));
  const originals = /** @type {NodeListOf<HTMLDetailsElement>} */ (body.querySelectorAll(':scope > details[data-reading]'));

  const stored = () => {
    try {
      const value = localStorage.getItem('reading-mode');
      return value && modes.includes(value) ? value : 'folded';
    } catch { return 'folded'; }
  };
  const apply = (/** @type {string} */ mode) => {
    body.dataset.mode = mode;
    originals.forEach(original => { original.open = mode === 'both' || mode === 'en'; });
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.value === mode)));
    if (select) select.value = mode;
  };

  // The passage under the sticky bars, so a switch keeps the reader's place.
  const readingLine = () => {
    const bars = [document.querySelector('.site-header'), document.querySelector('.toc-toggle')];
    return Math.max(0, ...bars.map(bar => bar?.getBoundingClientRect().bottom || 0).filter(bottom => bottom < innerHeight / 2));
  };
  const visible = (/** @type {Element} */ element) => element.getClientRects().length > 0;
  const choose = (/** @type {string} */ mode) => {
    const blocks = Array.from(body.children), line = readingLine();
    const reading = body.getBoundingClientRect().top < line
      ? blocks.findIndex(block => visible(block) && block.getBoundingClientRect().bottom > line + 1) : -1;
    const before = blocks[reading]?.getBoundingClientRect().top || 0;
    apply(mode);
    if (reading >= 0) {
      // The passage may now be hidden or only a closed label. Go to its other
      // language: from an original to the first block of its translation, from a
      // translation to the original after it.
      const current = /** @type {HTMLElement} */ (blocks[reading]);
      const closed = current instanceof HTMLDetailsElement && !current.open;
      /** @type {Element | undefined} */
      let place = current;
      if (current.dataset.reading === 'paired' && closed) {
        let first = reading;
        while (blocks[first - 1]?.matches('[data-translation]')) first--;
        place = blocks[first];
      } else if (!visible(current)) place = blocks.slice(reading).find(visible);
      const top = place === current && !closed ? before : Math.max(before, line);
      if (place) scrollBy({top: place.getBoundingClientRect().top - top, behavior: 'instant'});
    }
    try { localStorage.setItem('reading-mode', mode); } catch { /* Keep the choice for this page. */ }
  };

  buttons.forEach(button => button.addEventListener('click', () => choose(button.value)));
  select?.addEventListener('change', () => choose(select.value));
  group.hidden = false;
  const compact = /** @type {HTMLElement | null} */ (document.querySelector('.toc-mode'));
  if (compact) compact.hidden = false;
  apply(stored());
})();
