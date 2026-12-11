/**
 * Every content-script stylesheet is scoped to the <html> attributes the
 * extension sets at document_start. When a site is disabled in the popup the
 * attribute is not set, so none of these rules apply.
 *
 *  shared/*.css                       -> html[data-vse-site]
 *  entrypoints/<site>.content/*.css   -> html[data-vse-site="<site>"]
 *  anything else (popup)              -> untouched
 */
function scopeFor(file = '') {
  const f = file.replace(/\\/g, '/');
  if (f.includes('/shared/')) return 'html[data-vse-site]';
  const m = f.match(/\/entrypoints\/(www|mods|wiki|account)\.content\//);
  return m ? `html[data-vse-site="${m[1]}"]` : null;
}

function scopeSelector(scope, selector) {
  const s = selector.trim();
  if (s.startsWith(':root')) return scope + s.slice(5);
  if (/^html(?![\w-])/.test(s)) return scope + s.slice(4);
  return `${scope} ${s}`;
}

/** @type {import('postcss').PluginCreator<void>} */
const scopeToSite = () => ({
  postcssPlugin: 'vse-scope-to-site',
  prepare(result) {
    const scope = scopeFor(result.root.source?.input.file);
    if (!scope) return {};
    return {
      Rule(rule) {
        if (rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return;
        if (rule.selectors.every((s) => s.startsWith(scope))) return; // already processed
        rule.selectors = rule.selectors.map((s) => scopeSelector(scope, s));
      },
    };
  },
});
scopeToSite.postcss = true;

export default { plugins: [scopeToSite()] };
