#!/usr/bin/env node
/**
 * Drive the dedicated, logged-in Chrome profile over the DevTools protocol
 * (Chrome started with --user-data-dir=~/.vse-chrome-profile --remote-debugging-port=9333).
 * Read-only by policy: navigate, look, screenshot. Never submit forms on the owner's account.
 *
 *   node tools/cdp.mjs open <url> [--width 400 --height 900] [--then '<js>'] [--shot out.png]
 *                                                 navigate the work tab (created on first use); --width loads at that width
 *   node tools/cdp.mjs shot <out.png> [--full] [--width 1280] [--height 900] [--hover '<css>'] [--native] [--pre '<js>']
 *                                                 --pre runs in the page after the width is applied (open a menu at that width)
 *   node tools/cdp.mjs realclick '<css>'          trusted mouse click (user activation; refuses submit controls)
 *   node tools/cdp.mjs clip                       print the clipboard (after an extension copy)
 *   node tools/cdp.mjs hover '<css>'              move the mouse over an element (hover menus)
 *   node tools/cdp.mjs eval '<js>' [--width 1000]  run in the page, print the JSON result (optionally at an emulated width)
 *   node tools/cdp.mjs html <out.html>            save the live DOM (stays local: contains account data)
 *   node tools/cdp.mjs xeval '<js>'                eval in the extension's content-script world
 *   node tools/cdp.mjs theme dark|light|auto      set the extension's theme (via its content-script world)
 *   node tools/cdp.mjs click '<css selector>'     click an element (menus/tabs only, never submit)
 *   node tools/cdp.mjs errors [--wait 4000]           reload the work tab, print exceptions and console errors
 *   node tools/cdp.mjs tabs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = process.env.VSE_CDP_PORT ?? 9333;
const BASE = `http://127.0.0.1:${PORT}`;
const STATE = path.join(os.tmpdir(), 'vse-cdp-tab.txt');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function targets() {
  return (await fetch(`${BASE}/json/list`)).json();
}

async function workTab() {
  const list = await targets();
  const saved = fs.existsSync(STATE) ? fs.readFileSync(STATE, 'utf8').trim() : '';
  let t = list.find((x) => x.id === saved && x.type === 'page');
  if (!t) {
    t = await (await fetch(`${BASE}/json/new?about:blank`, { method: 'PUT' })).json();
    fs.writeFileSync(STATE, t.id);
  }
  return t;
}

class Session {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      } else if (m.method) this.listeners.forEach((l) => l(m));
    };
  }
  static async open(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onerror = rej;
    });
    return new Session(ws);
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => {
      const t = setTimeout(() => {
        this.pending.delete(id);
        rej(new Error(`${method} timed out: is the work tab in the background or the window minimised? (Chrome does not paint hidden tabs)`));
      }, 20000);
      this.pending.set(id, { res: (v) => (clearTimeout(t), res(v)), rej: (e) => (clearTimeout(t), rej(e)) });
    });
  }
  once(method, timeout = 30000) {
    return new Promise((res) => {
      const t = setTimeout(() => res(null), timeout);
      const l = (m) => {
        if (m.method === method) {
          clearTimeout(t);
          this.listeners = this.listeners.filter((x) => x !== l);
          res(m.params);
        }
      };
      this.listeners.push(l);
    });
  }
  close() {
    this.ws.close();
  }
}

async function evaluate(s, expression, contextId) {
  const r = await s.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, includeCommandLineAPI: true, ...(contextId ? { contextId } : {}) });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}

/** The extension's content-script world in the top frame. */
async function extensionContext(s) {
  const contexts = [];
  s.listeners.push((m) => m.method === 'Runtime.executionContextCreated' && contexts.push(m.params.context));
  await s.send('Runtime.enable');
  await sleep(300);
  const c = contexts.find((x) => x.auxData?.type === 'isolated' && x.auxData?.isDefault === false && x.auxData?.frameId && /vintage story enhancer/i.test(x.name));
  if (!c) throw new Error('Extension content script not found in this tab: ' + contexts.map((x) => x.name).join(', '));
  return c.id;
}

const [cmd, ...args] = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};

if (cmd === 'tabs') {
  for (const t of await targets()) if (t.type === 'page') console.log(t.id, t.url);
  process.exit(0);
}

const tab = await workTab();
const s = await Session.open(tab.webSocketDebuggerUrl);
try {
  switch (cmd) {
    case 'errors': {
      // Reload the work tab and print exceptions + console errors/warnings (page and extension worlds).
      const out = [];
      s.listeners.push((m) => {
        if (m.method === 'Runtime.exceptionThrown') out.push('EXC ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
        if (m.method === 'Runtime.consoleAPICalled' && /error|warn/.test(m.params.type)) out.push(m.params.type.toUpperCase() + ' ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
      });
      await s.send('Runtime.enable');
      await s.send('Page.reload');
      await sleep(Number(opt('wait', 4000)));
      console.log(out.join('\n') || '(no errors)');
      break;
    }
    case 'open': {
      // --width: load the page at that width (no resize afterwards, like a real phone); --then '<js>' and
      // --shot out.png run in the same session, before the emulation is cleared.
      const width = opt('width');
      if (width) await s.send('Emulation.setDeviceMetricsOverride', { width: Number(width), height: Number(opt('height', 900)), deviceScaleFactor: 1, mobile: false });
      await s.send('Page.enable');
      const loaded = s.once('Page.loadEventFired');
      await s.send('Page.navigate', { url: args[0] });
      await loaded;
      await sleep(Number(opt('wait', 1500)));
      console.log(await evaluate(s, 'location.href + "  |  " + document.title'));
      const then = opt('then');
      if (then) {
        console.log('then:', JSON.stringify(await evaluate(s, then)));
        await sleep(600);
      }
      const out = opt('shot');
      if (out) {
        const { data } = await s.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(out, Buffer.from(data, 'base64'));
        console.log(out);
      }
      if (width) await s.send('Emulation.clearDeviceMetricsOverride');
      break;
    }
    case 'shot': {
      const width = Number(opt('width', 1280));
      let height = Number(opt('height', 900));
      const native = args.includes('--native'); // real window size: needed for :hover menus
      if (!native) await s.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await sleep(400);
      if (args.includes('--full')) {
        await evaluate(s, 'document.body.scrollTop = 0; document.documentElement.scrollTop = 0; scrollTo(0, 0)');
        // mods scrolls <body>, not the window: measure both.
        height = Math.min(
          8000,
          await evaluate(s, 'Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, ...[...document.querySelectorAll("body > *")].map(e => e.getBoundingClientRect().bottom + (document.body.scrollTop || 0)))'),
        );
        await s.send('Emulation.setDeviceMetricsOverride', { width, height: Math.ceil(height), deviceScaleFactor: 1, mobile: false });
        await sleep(600);
      }
      const pre = opt('pre');
      if (pre) {
        console.log('pre:', JSON.stringify(await evaluate(s, pre)));
        await sleep(600);
      }
      const hoverSel = opt('hover');
      if (hoverSel) {
        const r = await evaluate(s, `(() => { const el = document.querySelector(${JSON.stringify(hoverSel)}); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
        if (r) {
          await s.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
          await s.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y });
          await sleep(1200); // hover cards with a show delay (wiki link previews) need the extra time
          console.log('hovered:', await evaluate(s, `document.querySelector(${JSON.stringify(hoverSel)}).matches(':hover')`));
        } else console.log('hover target not found');
      }
      const { data } = await s.send('Page.captureScreenshot', { format: 'png' });
      if (!native) await s.send('Emulation.clearDeviceMetricsOverride');
      fs.writeFileSync(args[0], Buffer.from(data, 'base64'));
      console.log(args[0], `${width}x${Math.ceil(height)}`);
      break;
    }
    case 'eval': {
      const width = opt('width');
      if (width) {
        await s.send('Emulation.setDeviceMetricsOverride', { width: Number(width), height: Number(opt('height', 900)), deviceScaleFactor: 1, mobile: false });
        await sleep(400);
      }
      console.log(JSON.stringify(await evaluate(s, args[0]), null, 2));
      if (width) await s.send('Emulation.clearDeviceMetricsOverride');
      break;
    }
    case 'html':
      fs.writeFileSync(args[0], await evaluate(s, 'document.documentElement.outerHTML'));
      console.log(args[0]);
      break;
    case 'xeval': {
      // Like eval, but in the extension's content-script world (chrome.storage etc.).
      console.log(JSON.stringify(await evaluate(s, args[0], await extensionContext(s)), null, 2));
      break;
    }
    case 'theme': {
      const ctx = await extensionContext(s);
      const mode = args[0];
      console.log(
        await evaluate(
          s,
          `chrome.storage.sync.get('settings').then(r => { const v = r.settings || {}; v.theme = ${JSON.stringify(mode)}; return chrome.storage.sync.set({ settings: v }).then(() => 'theme=' + v.theme); })`,
          ctx,
        ),
      );
      await sleep(500);
      break;
    }
    case 'realclick': {
      // A trusted mouse click (user activation), e.g. for clipboard writes. Same refusal rule as `click`.
      const r = await evaluate(
        s,
        `(() => { const el = document.querySelector(${JSON.stringify(args[0])}); if (!el) return null;
          if (el.closest('form') && (el.type === 'submit' || el.matches('button:not([type]), input[type=submit]'))) return 'refused';
          el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`,
      );
      if (!r || r === 'refused') {
        console.log(r ?? 'not found');
        break;
      }
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await s.send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
      }
      console.log('realclick', Math.round(r.x), Math.round(r.y));
      await sleep(600);
      break;
    }
    case 'clip': {
      // Reads the clipboard right after a copy made by the extension (asks for read permission for this origin).
      const origin = await evaluate(s, 'location.origin');
      await s.send('Browser.grantPermissions', { origin, permissions: ['clipboardReadWrite'] }).catch(() => {});
      console.log(await evaluate(s, 'navigator.clipboard.readText()'));
      break;
    }
    case 'hover': {
      const r = await evaluate(
        s,
        `(() => { const el = document.querySelector(${JSON.stringify(args[0])}); if (!el) return null;
          el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`,
      );
      if (!r) {
        console.log('not found');
        break;
      }
      await s.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y });
      console.log('hover', Math.round(r.x), Math.round(r.y));
      await sleep(500);
      break;
    }
    case 'click': {
      const sel = args[0];
      const ok = await evaluate(
        s,
        `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'not found';
          if (el.closest('form') && (el.type === 'submit' || el.matches('button:not([type]), input[type=submit]'))) return 'refused: submit control';
          el.scrollIntoView({ block: 'center' }); el.click(); return 'clicked ' + el.tagName; })()`,
      );
      console.log(ok);
      await sleep(600);
      break;
    }
    default:
      console.log('usage: see header of tools/cdp.mjs');
  }
} finally {
  s.close();
}
