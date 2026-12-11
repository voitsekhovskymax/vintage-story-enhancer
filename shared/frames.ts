/**
 * Same-origin editor iframes (TinyMCE, CKEditor) are separate documents: the
 * extension's content CSS and the --vse-* tokens never reach them. This writes
 * a <style> into each frame from the current token values and rewrites it when
 * the theme changes. When the site is switched off the style is removed, so
 * the editor returns to the site's own look.
 */

const TOKENS = [
  'bg', 'surface', 'surface-2', 'surface-3', 'text', 'text-muted', 'border', 'border-strong',
  'link', 'accent', 'accent-soft', 'hover-bg', 'font', 'font-mono',
] as const;
export type FrameTokens = Record<(typeof TOKENS)[number], string> & { dark: boolean };

const STYLE_ID = 'vse-frame-style';

function readTokens(): FrameTokens {
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const t = Object.fromEntries(TOKENS.map((k) => [k, cs.getPropertyValue(`--vse-${k}`).trim()]));
  return { ...(t as Record<(typeof TOKENS)[number], string>), dark: root.dataset.vseTheme === 'dark' };
}

/**
 * @param selector  iframes to theme, e.g. 'iframe.tox-edit-area__iframe'
 * @param isReady   true once the editor has written its document (it may replace the
 *                  frame's initial about:blank document after the iframe is inserted)
 * @param build     CSS for the frame, built from literal token values
 */
export function styleEditorFrames(
  selector: string,
  isReady: (doc: Document) => boolean,
  build: (t: FrameTokens) => string,
) {
  const root = document.documentElement;

  const apply = (frame: HTMLIFrameElement): boolean => {
    let doc: Document | null = null;
    try {
      doc = frame.contentDocument;
    } catch {
      return true; // cross-origin: nothing we can do, stop retrying
    }
    if (!doc?.head || !isReady(doc)) return false;
    let style = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!root.hasAttribute('data-vse-site')) {
      style?.remove();
      return true;
    }
    if (!style) {
      style = doc.createElement('style');
      style.id = STYLE_ID;
    }
    style.textContent = build(readTokens());
    doc.head.append(style); // keep it last so it wins over the editor's content_css
    return true;
  };

  const seen = new WeakSet<HTMLIFrameElement>();
  const watch = (frame: HTMLIFrameElement) => {
    if (seen.has(frame)) return;
    seen.add(frame);
    let tries = 0;
    const tick = () => {
      if (!apply(frame) && ++tries < 80) setTimeout(tick, 100);
    };
    tick();
    frame.addEventListener('load', () => {
      tries = 0;
      tick();
    });
  };

  const scan = () => document.querySelectorAll<HTMLIFrameElement>(selector).forEach(watch);
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  new MutationObserver(() => document.querySelectorAll<HTMLIFrameElement>(selector).forEach(apply)).observe(root, {
    attributes: true,
    attributeFilter: ['data-vse-theme', 'data-vse-site'],
  });
}

/** Editing-area CSS for TinyMCE 5 (body.mce-content-body). */
export function tinymceContentCss(t: FrameTokens): string {
  return `
html { background: ${t.surface}; color-scheme: ${t.dark ? 'dark' : 'light'}; }
body.mce-content-body {
  background: ${t.surface}; color: ${t.text};
  font-family: ${t.font}; font-size: 15px; line-height: 1.6;
  margin: 12px 14px;
}
.mce-content-body a { color: ${t.link}; }
.mce-content-body[data-mce-placeholder]:not(.mce-visualblocks)::before { color: ${t['text-muted']}; }
.mce-content-body blockquote { border-color: ${t['border-strong']}; background: ${t['surface-2']}; }
.mce-content-body code, .mce-content-body pre {
  background: ${t['surface-3']}; color: ${t.text}; border-color: ${t.border};
  font-family: ${t['font-mono']}; border-radius: 6px;
}
.mce-content-body hr { border-color: ${t.border}; }
.mce-content-body table, .mce-content-body td, .mce-content-body th { border-color: ${t['border-strong']}; }
.mce-content-body .spoiler { background: ${t['surface-2']}; border-color: ${t['border-strong']}; border-radius: 8px; }
.mce-content-body .spoiler-toggle { color: ${t['text-muted']}; }
.mce-content-body img[data-mce-selected], .mce-content-body table[data-mce-selected],
.mce-content-body *[contenteditable=false][data-mce-selected] { outline-color: ${t.accent}; }
.mce-content-body ::selection { background: ${t['accent-soft']}; }
`;
}
