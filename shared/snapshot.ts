/**
 * Dev builds only: Alt+Shift+S saves a sanitised copy of the live page so pages
 * behind a login can be restyled offline (see docs/styleguide/AUTH-PAGES.md and
 * tools/snap.py).
 *
 * The copy is the DOM as it is now, after the site's scripts and our own
 * enhancements ran, so the CSS can be tested against exactly what it will meet.
 * Removed: scripts, inline event handlers, CSRF/session tokens, hidden input
 * values, passwords, e-mail addresses and query strings that carry keys.
 * Same-origin iframes (rich-text editors) are kept as srcdoc.
 */
import type { Site } from './settings';
import { toast } from './features';

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const SECRET_NAME = /csrf|token|secret|key|session|sid|pass|auth|nonce|mail/i;
const SECRET_QUERY = /([?&](?:[^=&]*(?:token|key|sid|session|auth|sig|hash|code)[^=&]*)=)[^&#]*/gi;

function scrub(root: Element) {
  root.querySelectorAll('script, noscript, link[rel="preload"][as="script"], link[rel="modulepreload"]').forEach((el) => el.remove());
  root.querySelectorAll('meta').forEach((m) => {
    if (SECRET_NAME.test(m.getAttribute('name') ?? '') || m.hasAttribute('http-equiv')) m.remove();
  });
  root.querySelectorAll('*').forEach((el) => {
    for (const { name, value } of [...el.attributes]) {
      if (name.startsWith('on') || name === 'nonce' || name === 'integrity') el.removeAttribute(name);
      else if (/^(href|src|action|srcset|data-[\w-]*url[\w-]*)$/.test(name)) {
        el.setAttribute(name, value.replace(SECRET_QUERY, '$1x').replace(EMAIL, 'user@example.com'));
      } else if (name.startsWith('data-') && SECRET_NAME.test(name)) el.setAttribute(name, 'x');
      else if (name === 'value' || name === 'title' || name === 'placeholder') el.setAttribute(name, value.replace(EMAIL, 'user@example.com'));
    }
  });
  root.querySelectorAll('input').forEach((i) => {
    const type = (i.getAttribute('type') ?? 'text').toLowerCase();
    if (type === 'hidden' || type === 'password' || SECRET_NAME.test(i.name)) i.setAttribute('value', type === 'hidden' ? '' : 'x');
  });
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const v = n.nodeValue ?? '';
    const r = v.replace(EMAIL, 'user@example.com');
    if (r !== v) n.nodeValue = r;
  }
}

function serialize(): string {
  const live = [...document.querySelectorAll('iframe')];
  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  const copies = [...clone.querySelectorAll('iframe')];

  // Form state lives in properties, not attributes: copy what the user sees.
  const liveFields = [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')];
  const copyFields = [...clone.querySelectorAll<HTMLElement>('input, select, textarea')];
  liveFields.forEach((f, i) => {
    const c = copyFields[i];
    if (!c) return;
    if (f instanceof HTMLInputElement && (f.type === 'checkbox' || f.type === 'radio')) c.toggleAttribute('checked', f.checked);
    else if (f instanceof HTMLSelectElement) {
      [...c.querySelectorAll('option')].forEach((o, j) => o.toggleAttribute('selected', f.options[j]?.selected ?? false));
    } else if (f instanceof HTMLTextAreaElement) c.textContent = f.value;
    else c.setAttribute('value', (f as HTMLInputElement).value);
  });

  live.forEach((frame, i) => {
    const copy = copies[i];
    if (!copy) return;
    try {
      const doc = frame.contentDocument;
      if (!doc?.documentElement) return;
      const inner = doc.documentElement.cloneNode(true) as HTMLElement;
      inner.querySelector('#vse-frame-style')?.remove(); // re-added by the renderer from current CSS
      scrub(inner);
      copy.removeAttribute('src');
      copy.setAttribute('srcdoc', '<!DOCTYPE html>' + inner.outerHTML);
    } catch {
      /* cross-origin frame: keep its src */
    }
  });

  scrub(clone);
  clone.querySelectorAll('base').forEach((b) => b.remove());
  const base = document.createElement('base');
  base.href = location.href;
  clone.querySelector('head')?.prepend(base);

  const meta = [
    `vse-snapshot`,
    `url: ${location.origin}${location.pathname}`,
    `taken: ${new Date().toISOString()}`,
    `viewport: ${innerWidth}x${innerHeight}`,
    `theme: ${document.documentElement.dataset.vseTheme ?? 'none'}`,
  ].join('\n  ');
  return `<!DOCTYPE html>\n<!--\n  ${meta}\n-->\n${clone.outerHTML}`;
}

function fileName(site: Site) {
  const path = location.pathname.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'home';
  return `vse-${site}-${path}.html`.toLowerCase();
}

export function enableSnapshots(site: Site) {
  if (!import.meta.env.DEV) return;
  document.addEventListener(
    'keydown',
    (e) => {
      if (!(e.altKey && e.shiftKey && e.code === 'KeyS')) return;
      e.preventDefault();
      e.stopPropagation();
      const blob = new Blob([serialize()], { type: 'text/html' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fileName(site);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      toast(`Snapshot saved: ${a.download}`);
    },
    true,
  );
}
