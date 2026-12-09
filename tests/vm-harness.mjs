import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export function makeEl(id, initAttrs) {
  const classes = new Set();
  return {
    id,
    innerHTML: '',
    textContent: '',
    style: {},
    attrs: Object.assign({}, initAttrs || {}),
    className: '',
    scrollTop: 0,
    scrollHeight: 120,
    _classes: classes,
    classList: {
      toggle(c, force) {
        if (typeof force === 'boolean') {
          if (force) classes.add(c);
          else classes.delete(c);
        } else if (classes.has(c)) classes.delete(c);
        else classes.add(c);
      },
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    removeAttribute(k) { delete this.attrs[k]; },
    parentNode: null,
    children: [],
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; },
    addEventListener() {},
    focus() {}
  };
}

export function createScriptVm({ rootDir, scripts = [], els = {}, aipe = {}, globals = {} }) {
  const docStub = Object.assign(
    {
      readyState: 'complete',
      documentElement: { setAttribute() {} },
      getElementById: (id) => els[id] || null,
      querySelectorAll: () => [],
      querySelector: () => null,
      addEventListener() {},
      createElement: () => makeEl('dyn')
    },
    globals.document || {}
  );
  const sandbox = Object.assign(
    {
      console,
      Math,
      Date,
      JSON,
      Number,
      String,
      Array,
      Object,
      parseInt,
      parseFloat,
      isNaN,
      isFinite,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      AIPE: aipe
    },
    globals,
    { document: docStub }
  );
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const rel of scripts) {
    const code = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return { ctx, sandbox, els };
}

const DEFAULT_APP_EL_IDS = [
  'view-world',
  'phone-root',
  'world-brief-host',
  'world-station-host',
  'tool-drawer',
  'tool-drawer-title',
  'checkpoint-drawer',
  'checkpoint-drawer-body',
  'view-campaign',
  'view-pager',
  'view-mathlab',
  'view-codelab',
  'view-architect',
  'view-interview',
  'view-codex',
  'hud-era',
  'hud-ttft',
  'hud-spend',
  'hud-clock',
  'hud-rank',
  'hud-xp',
  'hud-trust',
  'hud-budget',
  'hud-burn-badge',
  'btn-theme',
  'btn-sound',
  'toast-host'
];

export function bootAppVm(rootDir, scriptMatches) {
  const els = {};
  for (const id of DEFAULT_APP_EL_IDS) {
    els[id] = makeEl(id, {});
  }
  const store = {};
  const windowListeners = {};
  const { ctx, sandbox } = createScriptVm({
    rootDir,
    scripts: scriptMatches,
    els,
    globals: {
      setTimeout: () => 0,
      clearInterval: () => {},
      setInterval: () => 1,
      CustomEvent: function (t, d) { this.type = t; this.detail = d; },
      localStorage: {
        getItem: (k) => (k in store ? store[k] : null),
        setItem: (k, v) => { store[k] = String(v); }
      },
      addEventListener(ev, fn) {
        windowListeners[ev] = windowListeners[ev] || [];
        windowListeners[ev].push(fn);
      },
      dispatchEvent(ev) {
        const fns = windowListeners[ev && ev.type] || [];
        fns.forEach((fn) => fn(ev));
      }
    }
  });
  return { ctx, sandbox, els, store, makeEl };
}
