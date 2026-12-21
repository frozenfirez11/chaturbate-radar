import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const SCRIPT_PATH = fileURLToPath(
  new URL('../chaturbate-radar.user.js', import.meta.url)
);
const SCRIPT_SOURCE = fs.readFileSync(SCRIPT_PATH, 'utf8');

function createMockEnv() {
  const timers = new Map();
  let nextTimerId = 1;
  const hlsInstances = [];
  const fetchRequests = [];

  class MockClassList {
    constructor(el) {
      this.el = el;
      this._set = new Set();
    }
    _syncFromString(str) {
      this._set = new Set(String(str || '').trim().split(/\s+/).filter(Boolean));
    }
    _syncToEl() {
      this.el._className = Array.from(this._set).join(' ');
    }
    add(...tokens) {
      for (const t of tokens) {
        if (t) this._set.add(t);
      }
      this._syncToEl();
    }
    remove(...tokens) {
      for (const t of tokens) this._set.delete(t);
      this._syncToEl();
    }
    toggle(token, force) {
      if (force === true) {
        this._set.add(token);
      } else if (force === false) {
        this._set.delete(token);
      } else if (this._set.has(token)) {
        this._set.delete(token);
      } else {
        this._set.add(token);
      }
      this._syncToEl();
      return this._set.has(token);
    }
    contains(token) {
      return this._set.has(token);
    }
    toString() {
      return Array.from(this._set).join(' ');
    }
  }

  function parseHtmlInto(parent, html) {
    parent.children = [];
    const stack = [parent];
    const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9_-]+)\s*>|<([a-zA-Z0-9_-]+)([^>]*?)\s*(\/?)>|([^<]+)/g;
    const voidTags = new Set(['input', 'img', 'br', 'hr', 'meta', 'link', 'source']);
    let match;
    while ((match = tokenRe.exec(String(html || '')))) {
      if (match[1]) {
        const closeTag = match[1].toUpperCase();
        while (stack.length > 1) {
          const top = stack.pop();
          if (top.tagName === closeTag) break;
        }
      } else if (match[2]) {
        const tag = match[2];
        const attrStr = match[3] || '';
        const selfClose = Boolean(match[4]) || voidTags.has(tag.toLowerCase());
        const el = new MockElement(tag);
        const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
        let am;
        while ((am = attrRe.exec(attrStr))) {
          const name = am[1];
          const val = am[2] ?? am[3] ?? am[4] ?? '';
          el.setAttribute(name, val);
        }
        stack[stack.length - 1].appendChild(el);
        if (!selfClose) {
          stack.push(el);
        }
      } else if (match[5]) {
        const txt = match[5];
        if (txt.trim()) {
          stack[stack.length - 1]._text += txt;
        }
      }
    }
  }

  function matchesSimpleSelector(el, sel) {
    if (!el || el.nodeType !== 1) return false;
    let rest = sel.trim();
    if (!rest) return false;

    const tagMatch = rest.match(/^[a-zA-Z0-9_-]+/);
    if (tagMatch) {
      if (el.tagName !== tagMatch[0].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }

    while (rest.length > 0) {
      if (rest[0] === '#') {
        const m = rest.match(/^#([a-zA-Z0-9_-]+)/);
        if (!m || el.id !== m[1]) return false;
        rest = rest.slice(m[0].length);
      } else if (rest[0] === '.') {
        const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
        if (!m || !el.classList.contains(m[1])) return false;
        rest = rest.slice(m[0].length);
      } else if (rest[0] === '[') {
        const m = rest.match(/^\[([a-zA-Z0-9_:-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/);
        if (!m) return false;
        const attrName = m[1];
        const expected = m[2] ?? m[3] ?? m[4];
        const actual = el.getAttribute(attrName);
        if (expected === undefined) {
          if (actual === null) return false;
        } else if (actual !== expected) {
          return false;
        }
        rest = rest.slice(m[0].length);
      } else {
        return false;
      }
    }
    return true;
  }

  function matchesSelector(el, selector) {
    const groups = String(selector || '').split(',').map((s) => s.trim()).filter(Boolean);
    for (const group of groups) {
      const parts = group.split(/\s+/).filter(Boolean);
      if (!parts.length) continue;
      if (!matchesSimpleSelector(el, parts[parts.length - 1])) continue;
      let cur = el.parentNode;
      let idx = parts.length - 2;
      while (idx >= 0 && cur) {
        if (matchesSimpleSelector(cur, parts[idx])) {
          idx--;
        }
        cur = cur.parentNode;
      }
      if (idx < 0) return true;
    }
    return false;
  }

  class MockElement {
    constructor(tagName) {
      this.nodeType = 1;
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this._id = '';
      this._className = '';
      this.classList = new MockClassList(this);
      this.attributes = new Map();
      this.dataset = new Proxy(
        {},
        {
          get: (_, prop) => {
            const attr = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
            return this.attributes.has(attr) ? this.attributes.get(attr) : undefined;
          },
          set: (_, prop, val) => {
            const attr = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
            this.attributes.set(attr, String(val));
            return true;
          },
        }
      );
      this.style = {
        setProperty: (k, v) => {
          this.style[k] = v;
        },
        removeProperty: (k) => {
          delete this.style[k];
        },
      };
      this.children = [];
      this.parentNode = null;
      this._text = '';
      this.listeners = new Map();
      this.value = '';
      this.checked = false;
      this.muted = true;
      this.volume = 1;
      this.paused = true;
      this.playsInline = true;
      this.autoplay = false;
      this.scrollTop = 0;
      this.scrollLeft = 0;
      this.scrollHeight = 1200;
      this.clientHeight = 800;
      this.clientWidth = 1200;
      this.srcObject = null;
      this._src = '';
    }

    get id() {
      return this._id;
    }
    set id(val) {
      this._id = String(val || '');
      this.attributes.set('id', this._id);
    }

    get className() {
      return this._className;
    }
    set className(val) {
      this._className = String(val || '');
      this.classList._syncFromString(this._className);
      this.attributes.set('class', this._className);
    }

    get src() {
      return this._src;
    }
    set src(val) {
      this._src = String(val || '');
    }

    get textContent() {
      return this._text + this.children.map((c) => c.textContent).join('');
    }
    set textContent(val) {
      this.children = [];
      this._text = String(val ?? '');
    }

    get innerHTML() {
      return this._text;
    }
    set innerHTML(val) {
      this._text = '';
      parseHtmlInto(this, val);
    }

    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }

    get firstElementChild() {
      return this.children[0] || null;
    }

    get nextElementSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 ? this.parentNode.children[idx + 1] || null : null;
    }

    setAttribute(name, val) {
      const k = String(name);
      const v = String(val ?? '');
      this.attributes.set(k, v);
      if (k === 'id') this._id = v;
      if (k === 'class') {
        this._className = v;
        this.classList._syncFromString(v);
      }
      if (k === 'value') this.value = v;
      if (k === 'checked') this.checked = v !== 'false';
      if (k === 'src') this._src = v;
    }

    getAttribute(name) {
      if (name === 'id' && this._id) return this._id;
      if (name === 'class' && this._className) return this._className;
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    }

    hasAttribute(name) {
      return this.attributes.has(name);
    }

    removeAttribute(name) {
      this.attributes.delete(name);
      if (name === 'src') this._src = '';
    }

    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === 'string') {
          this._text += n;
        } else if (n) {
          this.appendChild(n);
        }
      }
    }

    appendChild(child) {
      if (child && child.tagName === '#FRAGMENT') {
        for (const sub of [...child.children]) {
          this.appendChild(sub);
        }
        return child;
      }
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    }

    prepend(child) {
      if (child && child.tagName === '#FRAGMENT') {
        for (const sub of [...child.children].reverse()) {
          this.prepend(sub);
        }
        return;
      }
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.unshift(child);
    }

    insertBefore(child, refNode) {
      if (!refNode) {
        this.appendChild(child);
        return child;
      }
      if (child.parentNode) child.parentNode.removeChild(child);
      const idx = this.children.indexOf(refNode);
      child.parentNode = this;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      return child;
    }

    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }

    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }

    replaceChildren(...nodes) {
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      for (const n of nodes) {
        if (n) this.appendChild(n);
      }
    }

    insertAdjacentHTML(pos, html) {
      const temp = new MockElement('div');
      parseHtmlInto(temp, html);
      for (const child of [...temp.children]) {
        if (pos === 'beforeend') this.appendChild(child);
        else if (pos === 'afterbegin') this.prepend(child);
      }
    }

    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const c of node.children) {
          if (matchesSelector(c, selector)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }

    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }

    closest(selector) {
      let cur = this;
      while (cur) {
        if (matchesSelector(cur, selector)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }

    matches(selector) {
      return matchesSelector(this, selector);
    }

    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }

    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }

    dispatchEvent(evt) {
      evt.target = evt.target || this;
      let stopped = false;
      evt.stopPropagation = () => {
        stopped = true;
      };
      evt.stopImmediatePropagation = () => {
        stopped = true;
      };
      evt.preventDefault = () => {
        evt.defaultPrevented = true;
      };
      let cur = this;
      while (cur) {
        evt.currentTarget = cur;
        const set = cur.listeners.get(evt.type);
        if (set) {
          for (const fn of [...set]) {
            fn.call(cur, evt);
          }
        }
        if (stopped || evt.bubbles === false) break;
        cur = cur.parentNode;
      }
      return !evt.defaultPrevented;
    }

    click() {
      this.dispatchEvent({ type: 'click', bubbles: true, cancelable: true });
    }

    focus() {}
    play() {
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }

    getBoundingClientRect() {
      if (this.classList.contains('cb-enh-disc-card')) {
        const grid = this.parentNode;
        const cards = grid ? grid.querySelectorAll('.cb-enh-disc-card') : [this];
        const idx = Math.max(0, cards.indexOf(this));
        const overlay = this.closest('#cb-enh-disc-overlay');
        const cols = overlay && overlay.classList.contains('side-preview-open') ? 3 : 4;
        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const top = 120 + row * 210;
        const left = 20 + col * 240;
        return {
          top,
          left,
          right: left + 220,
          bottom: top + 190,
          width: 220,
          height: 190,
        };
      }
      if (this.id === 'cb-enh-disc-hover-pop') {
        return { top: 100, left: 100, right: 640, bottom: 540, width: 540, height: 440 };
      }
      return { top: 80, left: 20, right: 1320, bottom: 860, width: 1300, height: 780 };
    }
  }

  const documentElement = new MockElement('html');
  const head = new MockElement('head');
  const body = new MockElement('body');
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  let cookieStore = 'agreeterms=1';
  class MockDocument {}
  Object.defineProperty(MockDocument.prototype, 'cookie', {
    configurable: true,
    get() {
      return cookieStore;
    },
    set(v) {
      cookieStore = String(v ?? '');
    },
  });

  const document = new MockDocument();
  Object.assign(document, {
    documentElement,
    head,
    body,
    readyState: 'complete',
    activeElement: body,
    hidden: false,
    listeners: new Map(),
    createElement: (tag) => new MockElement(tag),
    createDocumentFragment: () => new MockElement('#fragment'),
    createTextNode: (txt) => ({ nodeType: 3, textContent: String(txt || '') }),
    getElementById: (id) => documentElement.querySelector('#' + id),
    querySelector: (sel) => documentElement.querySelector(sel),
    querySelectorAll: (sel) => documentElement.querySelectorAll(sel),
    addEventListener: (type, fn) => {
      if (!document.listeners.has(type)) document.listeners.set(type, new Set());
      document.listeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      document.listeners.get(type)?.delete(fn);
    },
    dispatchEvent: (evt) => {
      evt.target = evt.target || document.body;
      const set = document.listeners.get(evt.type);
      if (set) {
        for (const fn of [...set]) fn.call(document, evt);
      }
      return true;
    },
  });

  // Document-level event bubbling from MockElement
  const origDispatch = MockElement.prototype.dispatchEvent;
  MockElement.prototype.dispatchEvent = function (evt) {
    let stopped = false;
    evt.stopPropagation = () => {
      stopped = true;
    };
    const res = origDispatch.call(this, evt);
    if (!stopped && evt.bubbles !== false) {
      const set = document.listeners.get(evt.type);
      if (set) {
        for (const fn of [...set]) fn.call(document, evt);
      }
    }
    return res;
  };

  const storage = new Map();
  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(String(k), String(v)),
    removeItem: (k) => storage.delete(String(k)),
    clear: () => storage.clear(),
  };

  class MockHls {
    static isSupported() {
      return true;
    }
    static DefaultConfig = {
      loader: class {
        load() {}
        destroy() {}
      },
    };
    static Events = {
      MANIFEST_PARSED: 'hlsManifestParsed',
      LEVEL_SWITCHED: 'hlsLevelSwitched',
      ERROR: 'hlsError',
      FRAG_BUFFERED: 'hlsFragBuffered',
    };
    static ErrorTypes = {
      NETWORK_ERROR: 'networkError',
      MEDIA_ERROR: 'mediaError',
      OTHER_ERROR: 'otherError',
    };
    constructor(opts = {}) {
      this.opts = opts;
      this.listeners = new Map();
      this.media = null;
      this.url = null;
      this.destroyed = false;
      this.currentLevel = -1;
      this.levels = [
        { width: 1280, height: 720, bitrate: 2500000, url: ['chunklist_720p.m3u8'] },
        { width: 1920, height: 1080, bitrate: 5000000, url: ['chunklist_1080p.m3u8'] },
      ];
      hlsInstances.push(this);
    }
    on(evt, fn) {
      if (!this.listeners.has(evt)) this.listeners.set(evt, new Set());
      this.listeners.get(evt).add(fn);
    }
    off(evt, fn) {
      this.listeners.get(evt)?.delete(fn);
    }
    loadSource(url) {
      this.url = url;
    }
    attachMedia(video) {
      this.media = video;
    }
    startLoad() {}
    stopLoad() {}
    detachMedia() {
      this.media = null;
    }
    recoverMediaError() {}
    destroy() {
      this.destroyed = true;
      this.media = null;
    }
  }

  const fakeFetch = async (url) => {
    const s = String(url || '');
    fetchRequests.push(s);
    if (s.includes('/api/chatvideocontext/')) {
      const uname = s.split('/api/chatvideocontext/')[1].replace(/\/.*$/, '');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          room_status: 'public',
          hls_source: `https://edge.example.com/live/${uname}/playlist.m3u8`,
        }),
        text: async () =>
          JSON.stringify({
            room_status: 'public',
            hls_source: `https://edge.example.com/live/${uname}/playlist.m3u8`,
          }),
      };
    }
    if (s.includes('.m3u8')) {
      const m3u8 = [
        '#EXTM3U',
        '#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080',
        'chunklist_1080p.m3u8',
        '#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720',
        'chunklist_720p.m3u8',
      ].join('\n');
      return {
        ok: true,
        status: 200,
        text: async () => m3u8,
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ rooms: [] }),
      text: async () => '{}',
    };
  };

  function makeTimerFn(fn, ms = 0, ...args) {
    const id = nextTimerId++;
    const handle = setTimeout(() => {
      timers.delete(id);
      if (typeof fn === 'function') fn(...args);
    }, Math.min(Number(ms) || 0, 500));
    timers.set(id, handle);
    return id;
  }

  function clearTimerFn(id) {
    const handle = timers.get(id);
    if (handle) {
      clearTimeout(handle);
      timers.delete(id);
    }
  }

  const context = {
    console,
    Math,
    Date,
    JSON,
    Object,
    Array,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Promise,
    RegExp,
    Error,
    Number,
    String,
    Boolean,
    URL,
    URLSearchParams,
    encodeURIComponent,
    decodeURIComponent,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    structuredClone,
    document,
    Document: MockDocument,
    localStorage,
    sessionStorage: localStorage,
    location: {
      href: 'https://chaturbate.com/',
      pathname: '/',
      search: '',
      hash: '',
      hostname: 'chaturbate.com',
      origin: 'https://chaturbate.com',
      reload() {},
    },
    history: { pushState() {}, replaceState() {} },
    navigator: { userAgent: 'Mozilla/5.0', clipboard: { writeText: async () => {} } },
    innerWidth: 1400,
    innerHeight: 900,
    scrollX: 0,
    scrollY: 0,
    devicePixelRatio: 1,
    Hls: MockHls,
    fetch: fakeFetch,
    XMLHttpRequest: class {
      open() {}
      setRequestHeader() {}
      send() {}
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    Event: class {
      constructor(type, opts = {}) {
        this.type = type;
        this.bubbles = opts.bubbles !== false;
        this.cancelable = Boolean(opts.cancelable);
      }
    },
    CustomEvent: class {
      constructor(type, opts = {}) {
        this.type = type;
        this.bubbles = opts.bubbles !== false;
        this.detail = opts.detail;
      }
    },
    KeyboardEvent: class {
      constructor(type, opts = {}) {
        this.type = type;
        this.key = opts.key || '';
        this.bubbles = opts.bubbles !== false;
      }
    },
    requestAnimationFrame: (cb) => makeTimerFn(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id) => clearTimerFn(id),
    setTimeout: makeTimerFn,
    clearTimeout: clearTimerFn,
    setInterval: () => 99999,
    clearInterval: () => {},
    indexedDB: {
      open: () => ({
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      }),
    },
    addEventListener: (type, fn) => {
      if (!context._listeners) context._listeners = new Map();
      if (!context._listeners.has(type)) context._listeners.set(type, new Set());
      context._listeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      context._listeners?.get(type)?.delete(fn);
    },
    dispatchEvent: (evt) => {
      const set = context._listeners?.get(evt.type);
      if (set) {
        for (const fn of [...set]) fn.call(context, evt);
      }
      return true;
    },
    GM_info: { script: { version: '8.0.1-custom.49' } },
    GM_addStyle: (css) => {
      const st = document.createElement('style');
      st.textContent = css;
      document.head.appendChild(st);
    },
    GM_getValue: async (_, def) => def,
    GM_setValue: async () => {},
    GM_xmlhttpRequest: (opts) => {
      if (opts && typeof opts.onload === 'function') {
        opts.onload({ status: 200, responseText: '{}' });
      }
    },
    GM: {
      getValue: async (_, def) => def,
      setValue: async () => {},
      xmlHttpRequest: async () => ({ status: 200, responseText: '{}' }),
    },
    unsafeWindow: null,
  };
  context.window = context;
  context.self = context;
  context.globalThis = context;
  context.unsafeWindow = context;

  vm.createContext(context);
  const patchedSource = SCRIPT_SOURCE.replace(
    /\}\)\(\);\s*$/,
    '\nwindow.__cbTestEval = (code) => eval(code);\n})();\n'
  );
  vm.runInContext(patchedSource, context, { filename: 'chaturbate-radar.user.js' });

  const makeRooms = (count = 10) =>
    Array.from({ length: count }, (_, i) => {
      const idx = i + 1;
      const username = `model_${idx}`;
      return {
        username,
        displayName: `Model ${idx}`,
        gender: idx % 2 === 0 ? 'f' : 'c',
        isHd: idx <= 8,
        isNew: idx === 1,
        numUsers: 1000 - idx * 50,
        secondsOnline: 1800,
        age: 18 + (idx * 3),
        tags: ['hd', 'lovense'],
        subject: 'Welcome to my room #hd #lovense',
        country: ['US', 'CO', 'RU', 'GB'][i % 4],
        languages: 'en',
        showType: 'public',
        imgUrl: `https://thumb.example.com/${username}.jpg`,
        maxHeight: idx <= 4 ? 1080 : 720,
        maxFps: 30,
        maxBitrate: idx <= 4 ? 5000000 : 2500000,
        qualityLabel: idx <= 4 ? '1080p' : '720p',
      };
    });

  return {
    context,
    document,
    hlsInstances,
    fetchRequests,
    makeRooms,
    eval: (code) => context.__cbTestEval(code),
    flush: (ms = 120) => new Promise((r) => setTimeout(r, ms)),
    cleanup: () => {
      for (const h of timers.values()) clearTimeout(h);
      timers.clear();
    },
  };
}

test('discoverParseM3U8Quality extracts max resolution & bitrate and formats labels', () => {
  const env = createMockEnv();
  try {
    const m3u8 = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720
720p.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=8000000,RESOLUTION=3840x2160
4k.m3u8`;
    const parsed = env.eval(`discoverParseM3U8Quality(${JSON.stringify(m3u8)})`);
    assert.equal(parsed.maxHeight, 2160);
    assert.equal(parsed.maxBitrate, 8000000);
    assert.equal(parsed.label, '2160p');
    assert.equal(parsed.isHd, true);
    assert.equal(parsed.isExtreme, true);
  } finally {
    env.cleanup();
  }
});

test('magnifying glass (.cb-enh-disc-zoom-btn) opens #cb-enh-disc-hover-pop, closes cleanly, and re-opens on second click', async () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      initDiscover();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(8))});
      gDiscoverOpen = true;
      gDiscoverLiveMode = 'off';
      gDiscoverSidePreview = false;
      document.getElementById('cb-enh-disc-overlay').classList.add('open');
      discoverApplyFilters();
    `);
    await env.flush(80);

    const pop = document.getElementById('cb-enh-disc-hover-pop');
    const zoomBtns = document.querySelectorAll('.cb-enh-disc-zoom-btn');
    assert.ok(zoomBtns.length >= 2, 'Expected zoom buttons on rendered cards');

    // First click on magnifying glass must keep .open on #cb-enh-disc-hover-pop
    zoomBtns[0].click();
    await env.flush(80);
    assert.equal(pop.classList.contains('open'), true, 'Hover popup must stay open after zoom click');
    assert.equal(
      env.eval('gDiscoverBigPreview.mode'),
      'hover',
      'Big preview mode should be hover'
    );
    assert.equal(
      env.eval('gDiscoverBigPreview.username'),
      'model_1'
    );

    // Close via X button
    document.getElementById('cb-enh-disc-hover-close').click();
    await env.flush(40);
    assert.equal(pop.classList.contains('open'), false, 'Hover popup should close on close button');

    // Second click on another card's magnifying glass must open cleanly again
    zoomBtns[1].click();
    await env.flush(80);
    assert.equal(pop.classList.contains('open'), true, 'Hover popup must reopen on second zoom click');
    assert.equal(
      env.eval('gDiscoverBigPreview.username'),
      'model_2'
    );
  } finally {
    env.cleanup();
  }
});

test('Live Auto + Side Preview syncs all visible rows and restores on Side Preview close', async () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      initDiscover();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(12))});
      gDiscoverOpen = true;
      gDiscoverLiveMode = 'off';
      gDiscoverSidePreview = true;
      document.getElementById('cb-enh-disc-overlay').classList.add('open', 'side-preview-open');
      document.getElementById('cb-enh-disc-side-pane').classList.add('open');
      discoverApplyFilters();
    `);
    await env.flush(60);

    // Focus model_1 in Side Preview first
    await env.eval(`discoverStartBigPreview('side', gDiscoverFiltered[0])`);
    await env.flush(60);

    // Switch into Live: Auto mode while Side Preview is active
    document.getElementById('cb-enh-disc-live-toggle').click();
    await env.flush(120);

    assert.equal(env.eval('gDiscoverLiveMode'), 'auto');
    const activeAutoUsers = env.eval('Array.from(gDiscoverPreviews.keys())');
    assert.equal(
      activeAutoUsers.includes('model_1'),
      false,
      'Side preview room must not be duplicated in grid auto previews'
    );
    assert.ok(
      activeAutoUsers.length >= 6,
      `Expected auto previews across multiple rows (>= 6), got ${activeAutoUsers.length}: ${activeAutoUsers.join(',')}`
    );

    // Turn off Side Preview via close button -> grid reflows and missing visible cards get auto previews
    document.getElementById('cb-enh-disc-side-close').click();
    await env.flush(140);

    assert.equal(env.eval('gDiscoverSidePreview'), false);
    const activeAfterClose = env.eval('Array.from(gDiscoverPreviews.keys())');
    assert.ok(
      activeAfterClose.includes('model_1'),
      'Former side-preview room should now start in grid auto previews'
    );
    assert.ok(
      activeAfterClose.length >= 8,
      `Expected >= 8 active grid previews after closing side pane, got ${activeAfterClose.length}`
    );
  } finally {
    env.cleanup();
  }
});

test('watchCollectActiveEntries runs cleanly with gStageStreams, Discover, and Theater active', async () => {
  const env = createMockEnv();
  try {
    env.eval(`
      discoverEnsureStylesAndDOM();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(4))});
      gDiscoverOpen = false;
      gStageOpen = true;
      gStageOrder = ['stage_user_1'];
      gStageStreams.set('stage_user_1', { username: 'stage_user_1', active: true });
    `);
    const entries = env.eval('watchCollectActiveEntries()');
    assert.ok(Array.isArray(entries));
    assert.ok(
      entries.some((e) => e && e.username === 'stage_user_1' && e.source === 'stage'),
      'watchCollectActiveEntries should read gStageStreams without throwing'
    );
  } finally {
    env.cleanup();
  }
});

test('single active audio: unmuting Side Preview mutes card previews and vice versa', async () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      initDiscover();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(6))});
      gDiscoverOpen = true;
      gDiscoverLiveMode = 'auto';
      gDiscoverSidePreview = true;
      document.getElementById('cb-enh-disc-overlay').classList.add('open', 'side-preview-open');
      document.getElementById('cb-enh-disc-side-pane').classList.add('open');
      discoverApplyFilters();
    `);
    await env.flush(80);
    await env.eval(`discoverStartBigPreview('side', gDiscoverFiltered[0])`);
    await env.flush(80);

    // Unmute card 2 (model_2)
    const card2Mute = document.querySelector('.cb-enh-disc-card[data-username="model_2"] .cb-enh-disc-mute-btn');
    assert.ok(card2Mute, 'Expected mute button on model_2 card');
    card2Mute.click();
    await env.flush(40);

    const sideVideo = document.getElementById('cb-enh-disc-side-video');
    assert.equal(sideVideo.muted, true, 'Side preview must mute when a grid card is unmuted');
    assert.equal(env.eval(`gDiscoverPreviews.get('model_2')?.video?.muted`), false, 'model_2 video should be unmuted');

    // Unmute Side Preview -> must mute model_2
    document.getElementById('cb-enh-disc-side-mute').click();
    await env.flush(40);
    assert.equal(sideVideo.muted, false, 'Side preview video should be unmuted');
    assert.equal(env.eval(`gDiscoverPreviews.get('model_2')?.video?.muted`), true, 'model_2 video must mute when Side preview is unmuted');
  } finally {
    env.cleanup();
  }
});

test('HD filter and quality_desc sort order rooms by resolution descending', () => {
  const env = createMockEnv();
  try {
    env.eval(`
      initDiscover();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(10))});
      gDiscoverFilters.hdOnly = true;
      gDiscoverFilters.sort = 'quality_desc';
      discoverApplyFilters();
    `);
    const filtered = env.eval('gDiscoverFiltered.map(r => ({ u: r.username, h: r.maxHeight, hd: r.isHd }))');
    assert.equal(filtered.length, 8, 'hdOnly should keep only the 8 HD rooms');
    assert.ok(filtered.every((r) => r.hd === true));
    assert.equal(filtered[0].h, 1080, 'Top room under quality_desc should be 1080p');
    assert.equal(filtered[filtered.length - 1].h, 720, 'Lowest HD room under quality_desc should be 720p');
  } finally {
    env.cleanup();
  }
});

test('1280px desktop viewport gets >= 8 auto previews and Side Preview hover restores previous card preview', async () => {
  const env = createMockEnv();
  try {
    const { context, document } = env;
    context.innerWidth = 1280;
    env.eval(`
      initDiscover();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(12))});
      gDiscoverOpen = true;
      gDiscoverLiveMode = 'auto';
      gDiscoverSidePreview = false;
      document.getElementById('cb-enh-disc-overlay').classList.add('open');
      discoverApplyFilters();
    `);
    await env.flush(80);

    const noSideCount = env.eval('gDiscoverPreviews.size');
    assert.ok(noSideCount >= 8, `Expected >= 8 previews at 1280px width, got ${noSideCount}`);

    // Enable Side Preview and hover across 4 cards sequentially
    env.eval(`
      gDiscoverSidePreview = true;
      document.getElementById('cb-enh-disc-overlay').classList.add('side-preview-open');
      document.getElementById('cb-enh-disc-side-pane').classList.add('open');
    `);
    await env.eval(`discoverStartBigPreview('side', gDiscoverFiltered[0])`);
    await env.flush(40);
    assert.equal(
      document.getElementById('cb-enh-disc-side-video').poster,
      'https://thumb.example.com/model_1.jpg',
      'Side preview video should show room poster immediately to avoid black frame'
    );

    await env.eval(`discoverStartBigPreview('side', gDiscoverFiltered[1])`);
    await env.flush(40);
    await env.eval(`discoverStartBigPreview('side', gDiscoverFiltered[2])`);
    await env.flush(40);
    await env.eval(`discoverStartBigPreview('side', gDiscoverFiltered[3])`);
    await env.flush(80);

    const activeUsers = env.eval('Array.from(gDiscoverPreviews.keys())');
    assert.equal(activeUsers.includes('model_4'), false, 'Current side-preview room must not duplicate on grid');
    assert.equal(activeUsers.includes('model_1'), true, 'Previously hovered card model_1 must resume live preview');
    assert.equal(activeUsers.includes('model_2'), true, 'Previously hovered card model_2 must resume live preview');
    assert.equal(activeUsers.includes('model_3'), true, 'Previously hovered card model_3 must resume live preview');
    assert.ok(activeUsers.length >= 7, `Expected >= 7 active grid previews after hovering, got ${activeUsers.length}`);
  } finally {
    env.cleanup();
  }
});


test('country bubbles include/exclude rooms and clear countries resets filter', async () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      initDiscover();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(12))});
      gDiscoverOpen = true;
      document.getElementById('cb-enh-disc-overlay').classList.add('open');
      discoverApplyFilters();
    `);
    const usBtn = document.querySelector('#cb-enh-disc-country-bubbles .cb-enh-disc-bubble[data-country="US"]');
    assert.ok(usBtn, 'Expected US country bubble');
    usBtn.click();
    assert.equal(env.eval('gDiscoverFilters.country'), 'US');
    const usFiltered = env.eval('gDiscoverFiltered.every(r => r.country === "US")');
    assert.equal(usFiltered, true, 'All filtered rooms should be US');

    // Exclude CO via contextmenu
    const coBtn = document.querySelector('#cb-enh-disc-country-bubbles .cb-enh-disc-bubble[data-country="CO"]');
    assert.ok(coBtn, 'Expected CO country bubble');
    coBtn.dispatchEvent({ type: 'contextmenu', bubbles: true, cancelable: true });
    assert.equal(env.eval('gDiscoverFilters.country'), 'US, -CO');

    // Clear countries
    document.getElementById('cb-enh-disc-clear-countries').click();
    assert.equal(env.eval('gDiscoverFilters.country'), '');
    assert.equal(env.eval('gDiscoverFiltered.length'), 12);
  } finally {
    env.cleanup();
  }
});

test('age range presets and custom age filter rooms and highlight active pill', () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      initDiscover();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(12))});
      gDiscoverOpen = true;
      document.getElementById('cb-enh-disc-overlay').classList.add('open');
      discoverApplyFilters();
    `);
    const pill1821 = document.querySelector('.cb-enh-disc-age-pill[data-min="18"][data-max="21"]');
    assert.ok(pill1821, 'Expected 18-21 age preset pill');
    pill1821.click();
    assert.equal(env.eval('gDiscoverFilters.minAge'), '18');
    assert.equal(env.eval('gDiscoverFilters.maxAge'), '21');
    assert.equal(pill1821.classList.contains('active'), true);
    assert.equal(env.eval('gDiscoverFiltered.every(r => r.age >= 18 && r.age <= 21)'), true);

    // Custom age range highlights Custom pill
    env.eval(`
      gDiscoverFilters.minAge = '23';
      gDiscoverFilters.maxAge = '35';
      discoverSyncInputsFromFilters();
      discoverApplyFilters();
    `);
    const customPill = document.querySelector('.cb-enh-disc-age-pill[data-custom="1"]');
    assert.equal(customPill.classList.contains('active'), true, 'Custom pill should highlight for non-preset age range');
    assert.equal(env.eval('gDiscoverFiltered.every(r => r.age >= 23 && r.age <= 35)'), true);
  } finally {
    env.cleanup();
  }
});

test('interactive Pie & XY charts open, render 4 SVG cards, and update live with filters', () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      initDiscover();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(12))});
      gDiscoverOpen = true;
      document.getElementById('cb-enh-disc-overlay').classList.add('open');
      discoverApplyFilters();
    `);
    document.getElementById('cb-enh-disc-charts-toggle').click();
    const chartsEl = document.getElementById('cb-enh-disc-charts');
    assert.equal(chartsEl.classList.contains('open'), true, 'Charts panel should open');
    const cards = chartsEl.querySelectorAll('.cb-radar-chart-card');
    assert.equal(cards.length, 4, 'Should render 4 chart cards (Age XY, Countries Pie, Gender Pie, Quality XY)');
    assert.equal(chartsEl.querySelectorAll('svg').length, 4, 'Each chart card should contain an SVG');

    // Click SVG bar for age 21-24 -> filters to 21..24, click again -> clears
    const ageBar = chartsEl.querySelector('rect[data-chart-age="21-24"]');
    assert.ok(ageBar, 'Expected SVG rect[data-chart-age="21-24"] in Age XY chart');
    ageBar.click();
    assert.equal(env.eval('gDiscoverFilters.minAge'), '21');
    assert.equal(env.eval('gDiscoverFilters.maxAge'), '24');
    assert.equal(env.eval('gDiscoverFiltered.every(r => r.age >= 21 && r.age <= 24)'), true);

    // Click country legend item for US -> filters to US, keeps full Countries Pie intact, and highlights US in legend
    const totalCountryLegendBefore = chartsEl.querySelectorAll('.cb-radar-chart-card[data-chart-filter="chart-country"] .cb-radar-chart-leg-item').length;
    const usLeg = chartsEl.querySelector('.cb-radar-chart-leg-item[data-chart-country="US"]');
    assert.ok(usLeg, 'Expected US item in Countries Pie legend');
    usLeg.click();
    assert.equal(env.eval('gDiscoverFilters.country'), 'US');
    assert.equal(env.eval('gDiscoverFiltered.every(r => r.country === "US")'), true);
    const totalCountryLegendAfter = chartsEl.querySelectorAll('.cb-radar-chart-card[data-chart-filter="chart-country"] .cb-radar-chart-leg-item').length;
    assert.equal(totalCountryLegendAfter, totalCountryLegendBefore, 'Countries Pie should keep all slices/legend items when filtered by country');
    const usLegAfter = chartsEl.querySelector('.cb-radar-chart-leg-item[data-chart-country="US"]');
    assert.equal(usLegAfter.classList.contains('inc'), true, 'US legend item should be highlighted as included');

    // Multi-select + exclude Age presets
    const pillAll = document.querySelector('.cb-enh-disc-age-pill[data-min=""][data-max=""]');
    pillAll.click();
    usLeg.click(); // clear US filter
    const p18 = document.querySelector('.cb-enh-disc-age-pill[data-min="18"][data-max="21"]');
    const p26 = document.querySelector('.cb-enh-disc-age-pill[data-min="26"][data-max="30"]');
    p18.click();
    p26.click();
    assert.equal(p18.classList.contains('inc'), true);
    assert.equal(p26.classList.contains('inc'), true);
    assert.equal(env.eval('gDiscoverFiltered.every(r => (r.age >= 18 && r.age <= 21) || (r.age >= 26 && r.age <= 30))'), true);
    // Exclude 26-30 via right-click (contextmenu)
    p26.dispatchEvent({ type: 'contextmenu', bubbles: true, cancelable: true });
    assert.equal(p26.classList.contains('exc'), true);
    assert.equal(env.eval('gDiscoverFiltered.every(r => r.age >= 18 && r.age <= 21)'), true);

    // Exclude via − Exclude mode button (touchscreen workflow)
    pillAll.click();
    document.getElementById('cb-enh-disc-mode-exc').click();
    const p40 = document.querySelector('.cb-enh-disc-age-pill[data-min="40"][data-max=""]');
    p40.click();
    assert.equal(p40.classList.contains('exc'), true);
    assert.equal(env.eval('gDiscoverFiltered.every(r => r.age < 40)'), true);
    document.getElementById('cb-enh-disc-mode-inc').click();
    pillAll.click();

    // UNKNOWN country include/exclude via Countries Pie legend
    env.eval(`
      gDiscoverRooms.push({ username: 'unk_room', gender: 'f', age: 24, numUsers: 50, country: '', tags: ['hd'], subject: 'hi', languages: 'en', showType: 'public', isHd: true, isNew: false, secondsOnline: 100 });
      discoverApplyFilters();
    `);
    const unkLeg = chartsEl.querySelector('.cb-radar-chart-leg-item[data-chart-country="UNKNOWN"]');
    assert.ok(unkLeg, 'Expected UNKNOWN item in Countries Pie legend');
    unkLeg.click();
    assert.equal(env.eval('gDiscoverFiltered.every(r => !r.country)'), true);
    document.getElementById('cb-enh-disc-mode-exc').click();
    unkLeg.click();
    assert.equal(env.eval('gDiscoverFiltered.some(r => r.username === "unk_room")'), false);
  } finally {
    env.cleanup();
  }
});

test('stream quality include/exclude bubbles and Quality XY bar filter rooms', () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      initDiscover();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(10))});
      gDiscoverOpen = true;
      document.getElementById('cb-enh-disc-overlay').classList.add('open');
      discoverApplyFilters();
    `);
    const q1080 = document.querySelector('#cb-enh-disc-qual-bubbles .cb-enh-disc-bubble[data-qual="1080p"]');
    assert.ok(q1080, 'Expected 1080p quality bubble');
    q1080.click();
    assert.equal(env.eval('gDiscoverFilters.qualities'), '1080p');
    assert.equal(env.eval('gDiscoverFiltered.every(r => r.maxHeight === 1080)'), true);

    // Exclude SD via contextmenu after clearing
    document.getElementById('cb-enh-disc-clear-quals').click();
    const q720 = document.querySelector('#cb-enh-disc-qual-bubbles .cb-enh-disc-bubble[data-qual="720p"]');
    q720.dispatchEvent({ type: 'contextmenu', bubbles: true, cancelable: true });
    assert.equal(env.eval('gDiscoverFilters.qualities'), '-720p');
    assert.equal(env.eval('gDiscoverFiltered.some(r => r.maxHeight === 720)'), false);
  } finally {
    env.cleanup();
  }
});

test('watch history renders 4 live charts and supports include/exclude filtering', () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      gWatchDB = {
        version: 1,
        totalSeconds: 1800,
        rooms: {
          alice: { seconds: 900, visits: 3, lastSeen: Date.now(), firstSeen: Date.now(), gender: 'f', country: 'US', tags: { lovense: 600 }, sources: { discover: 900 } },
          bob: { seconds: 500, visits: 2, lastSeen: Date.now(), firstSeen: Date.now(), gender: 'm', country: 'CO', tags: { muscle: 500 }, sources: { stage: 500 } },
          carla: { seconds: 400, visits: 1, lastSeen: Date.now(), firstSeen: Date.now(), gender: 'f', country: 'CO', tags: { asian: 400 }, sources: { room: 400 } }
        },
        tags: { lovense: 600, muscle: 500, asian: 400 },
        genders: { f: 1300, m: 500 },
        daily: { '2026-12-13': 1800 }
      };
      watchStatsOpen();
    `);

    const chartsEl = document.getElementById('cb-enh-watch-charts');
    assert.equal(chartsEl.classList.contains('open'), true, 'Watch charts should be open');
    assert.equal(chartsEl.querySelectorAll('.cb-radar-chart-card').length, 4, 'Watch history should render 4 chart cards');
    assert.equal(chartsEl.querySelectorAll('svg').length, 4, 'Each Watch chart card should render an SVG');

    // Include f, Exclude CO -> only alice remains
    env.eval(`
      gWatchStatsInclude = 'f';
      gWatchStatsExclude = 'CO';
      watchStatsRender();
    `);
    const rows = document.querySelectorAll('#cb-enh-watch-body .cb-enh-watch-row[data-user]');
    assert.equal(rows.length, 1, 'Include f + Exclude CO should leave only alice');
    assert.equal(rows[0].dataset.user, 'alice');

    // Clear filters -> all 3 rooms return
    document.getElementById('cb-enh-watch-filter-clear').click();
    assert.equal(document.querySelectorAll('#cb-enh-watch-body .cb-enh-watch-row[data-user]').length, 3);
  } finally {
    env.cleanup();
  }
});

test('theater Streams popup between Prev/Next renders live cards and switches room on click', async () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(4))});
      gDiscoverFiltered = gDiscoverRooms.slice();
      gStageOrder = ['model_1', 'model_2'];
      roomTheaterOpen('model_1', true);
    `);
    await env.flush(40);

    const browseBtn = document.getElementById('cb-enh-theater-browse-btn');
    assert.ok(browseBtn, 'Expected #cb-enh-theater-browse-btn between Prev and Next');
    browseBtn.click();
    await env.flush(60);

    const picker = document.getElementById('cb-enh-theater-picker');
    assert.equal(picker.classList.contains('open'), true, 'Theater Streams popup should open');
    const cards = picker.querySelectorAll('.cb-theater-pick-card[data-user]');
    assert.equal(cards.length, 2, 'Should render Stage stream cards');
    assert.equal(cards[0].classList.contains('active'), true, 'Current room should be marked active');

    // Click model_2 -> closes picker and switches Theater room to model_2
    cards[1].click();
    await env.flush(40);
    assert.equal(picker.classList.contains('open'), false, 'Picker should close after selecting a stream');
    assert.equal(env.eval('gTheaterRoom'), 'model_2', 'Theater should switch to model_2');
  } finally {
    env.cleanup();
  }
});

test('clicking Discover card thumb opens Theater fullscreen, controls sit below thumb, and mute icon toggles audio', async () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      initDiscover();
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(4))});
      gDiscoverOpen = true;
      gDiscoverLiveMode = 'auto';
      document.getElementById('cb-enh-disc-overlay').classList.add('open');
      discoverApplyFilters();
    `);
    await env.flush(80);

    const card2 = document.querySelector('.cb-enh-disc-card[data-username="model_2"]');
    assert.equal(card2.querySelector('.audio-toggle'), null, 'Redundant .audio-toggle button should be removed');
    assert.equal(card2.querySelector('.cb-enh-disc-thumb-wrap .cb-enh-disc-thumb-controls'), null, 'Controls should not overlay thumb');
    assert.ok(card2.querySelector('.cb-enh-disc-card-body .cb-enh-disc-thumb-controls'), 'Controls should sit inside card body');

    // Click mute icon button on model_2
    const muteBtn = card2.querySelector('.cb-enh-disc-mute-btn');
    assert.ok(muteBtn, 'Expected .cb-enh-disc-mute-btn');
    muteBtn.click();
    await env.flush(40);
    assert.equal(env.eval(`gDiscoverPreviews.get('model_2')?.video?.muted`), false);
    assert.equal(muteBtn.textContent, '🔊');

    // Click thumb-wrap on model_1 -> opens Room Theater fullscreen
    const thumb1 = document.querySelector('.cb-enh-disc-card[data-username="model_1"] .cb-enh-disc-thumb-wrap');
    thumb1.click();
    await env.flush(40);
    assert.equal(env.eval('gTheaterOpen'), true);
    assert.equal(env.eval('gTheaterRoom'), 'model_1');
  } finally {
    env.cleanup();
  }
});

test('theater Discover button, Next cycling Discover updates In Stage, and refresh restores Discover/Side/Picker tab', async () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      localStorage.setItem('cb_enh_discover_side_preview', '1');
      localStorage.setItem('cb-enh-discover-open', '1');
      localStorage.setItem('cb-enh-theater-picker-source', 'discover');
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(4))});
      gDiscoverInitialized = false;
      initRadar();
      gStageOrder = ['model_1'];
    `);
    await env.flush(60);

    // Restored Discover + Side Preview on initRadar()
    assert.equal(env.eval('gDiscoverOpen'), true);
    assert.equal(document.getElementById('cb-enh-disc-overlay').classList.contains('side-preview-open'), true);
    assert.equal(env.eval('gTheaterPickerSource'), 'discover');

    // Open Theater on model_1 (in Stage), click Next -> model_2 (not in Stage) -> button updates to + Stage
    env.eval(`roomTheaterOpen('model_1');`);
    await env.flush(40);
    const stageBtn = document.getElementById('cb-enh-theater-stage-btn');
    assert.equal(stageBtn.textContent, '✓ In Stage');

    document.getElementById('cb-enh-theater-next-btn').click();
    await env.flush(40);
    assert.equal(env.eval('gTheaterRoom'), 'model_2');
    assert.equal(stageBtn.textContent, '+ Stage');

    // Click Theater Discover button -> closes Theater and opens Discover
    const discBtn = document.getElementById('cb-enh-theater-open-discover-btn');
    assert.ok(discBtn, 'Expected #cb-enh-theater-open-discover-btn in Theater');
    discBtn.click();
    await env.flush(40);
    assert.equal(env.eval('gTheaterOpen'), false);
    assert.equal(env.eval('gDiscoverOpen'), true);

    // Open Global Settings & Guide modal from Discover, switch tabs, and toggle restoreViews
    document.getElementById('cb-enh-disc-settings').click();
    await env.flush(20);
    assert.equal(document.getElementById('cb-radar-settings-overlay').classList.contains('open'), true);
    document.querySelector('#cb-radar-settings-modal .cb-rs-tab[data-tab="guide"]').click();
    assert.equal(document.querySelector('#cb-radar-settings-modal .cb-rs-pane[data-pane="guide"]').classList.contains('active'), true);
    const restoreChk = document.getElementById('cb-rs-restore-views');
    restoreChk.checked = false;
    restoreChk.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(env.eval(`getSetting('restoreViews')`), false);
    const blurChk = document.getElementById('cb-rs-privacy-blur');
    blurChk.checked = true;
    blurChk.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(env.eval(`getSetting('privacyBlur')`), true);
    assert.equal(document.documentElement.classList.contains('cb-radar-privacy-blur'), true);
    document.getElementById('cb-rs-close').click();
    assert.equal(document.getElementById('cb-radar-settings-overlay').classList.contains('open'), false);

    // Switch Discover -> Live Stage -> Discover -> Live Stage without blanking out
    const openStageBtn = document.getElementById('cb-enh-disc-open-stage');
    assert.equal(openStageBtn.classList.contains('stage-link'), false);
    openStageBtn.click();
    await env.flush(40);
    assert.equal(env.eval('gDiscoverOpen'), false);
    assert.equal(env.eval('gStageOpen'), true);

    document.getElementById('cb-enh-stage-discover').click();
    await env.flush(40);
    assert.equal(env.eval('gStageOpen'), false);
    assert.equal(env.eval('gDiscoverOpen'), true);

    openStageBtn.click();
    await env.flush(40);
    assert.equal(env.eval('gDiscoverOpen'), false);
    assert.equal(env.eval('gStageOpen'), true);
  } finally {
    env.cleanup();
  }
});

test('v1.0.13.0 backport: Theater /embed/ chat, 100% height + sys-btns alignment, and Stage micro-drag audio', async () => {
  const env = createMockEnv();
  try {
    const { document } = env;
    env.eval(`
      gDiscoverRooms = (${JSON.stringify(env.makeRooms(4))});
      roomTheaterOpen('model_1');
    `);
    await env.flush(40);

    // 1. Theater /embed/ iframe URL & sys-btns grouping
    const iframe = document.getElementById('cb-enh-theater-iframe');
    assert.equal(iframe.src, '/embed/model_1/?embed_video_only=0&disable_sound=1');
    const sysBtns = document.querySelector('#cb-enh-theater-bar .cb-radar-sys-btns');
    assert.ok(sysBtns, 'Expected .cb-radar-sys-btns inside #cb-enh-theater-bar');
    assert.ok(sysBtns.querySelector('#cb-enh-theater-fullscreen'), 'Expected #cb-enh-theater-fullscreen in .cb-radar-sys-btns');
    assert.ok(sysBtns.querySelector('#cb-enh-theater-close'), 'Expected #cb-enh-theater-close in .cb-radar-sys-btns');

    // 2. Non-fullscreen height: 100% (no 100vh) on #cb-enh-theater-overlay
    const stylesText = Array.from(document.querySelectorAll('style')).map(s => s.textContent).join('\n');
    const overlayRule = stylesText.match(/#cb-enh-theater-overlay\s*\{[^}]*\}/)?.[0] || '';
    assert.ok(overlayRule.includes('height: 100%'), 'Expected height: 100% on #cb-enh-theater-overlay');
    assert.equal(overlayRule.includes('100vh'), false, 'Did not expect 100vh on #cb-enh-theater-overlay');

    // 3. Video click toggles mute and updates audio flash badge
    const wrap = document.getElementById('cb-enh-theater-video-wrap');
    const video = document.getElementById('cb-enh-theater-video');
    const flash = document.getElementById('cb-enh-theater-audio-flash');
    assert.ok(flash, 'Expected #cb-enh-theater-audio-flash');
    video.muted = true;
    wrap.click();
    assert.equal(video.muted, false);
    assert.equal(flash.textContent, '🔊 Audio On');
    assert.equal(flash.classList.contains('show'), true);

    // 4. .embedVideoPanel hidden in iframe CSS & Stage micro-drag allows click audio
    assert.equal(env.eval(`roomTheaterIsolateIframeChat.toString().includes('.embedVideoPanel')`), true);
    env.eval(`
      roomTheaterClose(true);
      stageAddRoom('model_1', true);
    `);
    await env.flush(40);
    const tile = document.querySelector('.cb-enh-stage-tile[data-username="model_1"]');
    assert.ok(tile, 'Expected Stage tile for model_1');
    const tileVideo = tile.querySelector('video');
    tileVideo.muted = true;
    tile.click();
    assert.equal(tileVideo.muted, false, 'Expected tile.click() to unmute');
    tile.dispatchEvent({ type: 'dragstart', bubbles: true, clientX: 100, clientY: 100, dataTransfer: { setData() {} } });
    tile.dispatchEvent({ type: 'dragend', bubbles: true, clientX: 102, clientY: 101 });
    assert.equal(tileVideo.muted, true, 'Expected Stage micro-drag dragend to toggle audio back to muted');
  } finally {
    env.cleanup();
  }
});
