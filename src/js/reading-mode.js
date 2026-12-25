// Choose how a Chinese article and its English originals show. The build marks
// both languages; without this script the originals stay folded.
(() => {
  const modes = ['folded', 'zh', 'both', 'en'];
  const body = /** @type {HTMLElement | null} */ (document.querySelector('.article-body'));
  const group = /** @type {HTMLElement | null} */ (document.querySelector('.reading-mode'));
  if (!body || !group) return;
  const buttons = Array.from(group.querySelectorAll('button'));
  const select = /** @type {HTMLSelectElement | null} */ (document.getElementById('reading-mode-select'));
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
      // The passage itself may now be hidden: its other language is beside it,
      // after a translation and before an original.
      const current = /** @type {Element} */ (blocks[reading]);
      const following = blocks.slice(reading).find(visible), preceding = blocks.slice(0, reading).reverse().find(visible);
      const isOriginal = current.matches('details');
      // A closed original is only a label, so return to its translation.
      const stays = visible(current) && !(isOriginal && mode === 'folded');
      const place = stays ? current : isOriginal ? preceding || following : following || preceding;
      const top = place === current ? before : Math.max(before, line);
      if (place) scrollBy({top: place.getBoundingClientRect().top - top, behavior: 'instant'});
    }
    try { localStorage.setItem('reading-mode', mode); } catch { /* Keep the choice for this page. */ }
  };

  buttons.forEach(button => button.addEventListener('click', () => choose(button.value)));
  select?.addEventListener('change', () => choose(select.value));
  group.hidden = false;
  if (select?.parentElement) select.parentElement.hidden = false;
  apply(stored());
})();
