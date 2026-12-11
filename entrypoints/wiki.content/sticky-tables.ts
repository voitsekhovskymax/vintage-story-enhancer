/**
 * Long wiki tables keep their header row visible below the fixed Timeless header.
 * Only .wikitable with at least MIN_ROWS rows and a header row made of <th> cells;
 * CSS (style.css "Sticky table headers") does the rest. Tables use overflow: clip
 * instead of hidden there, because a scroll container would stop the sticky cells.
 */
const MIN_ROWS = 12;

export function addStickyTableHeaders() {
  const tables = [...document.querySelectorAll<HTMLTableElement>('#mw-content-text table.wikitable')]
    .filter((t) => t.rows.length >= MIN_ROWS && !t.parentElement?.closest('table'))
    .filter((t) => {
      const first = t.rows[0];
      return !!first && first.cells.length > 0 && [...first.cells].every((c) => c.tagName === 'TH');
    });
  if (!tables.length) return;
  // jquery.tablesorter later moves the row into a <thead>; the class moves with it.
  tables.forEach((t) => { t.classList.add('vse-sticky-head'); t.rows[0]!.classList.add('vse-sticky-row'); });

  // The header is position: fixed on wide screens and scrolls away on narrow ones.
  const header = document.getElementById('mw-header-container');
  const update = () => {
    const fixed = !!header && getComputedStyle(header).position === 'fixed';
    const top = fixed ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 0;
    document.documentElement.style.setProperty('--vse-sticky-top', `${top}px`);
  };
  update();
  window.addEventListener('resize', update, { passive: true });
}
