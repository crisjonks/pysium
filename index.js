// ── CONFIG ────────────────────────────────────────────────────────────
var CLOAK_DEFAULTS = { title: 'Pysium', favicon: '/favicon.ico' };
var SEARCH_ENGINE  = localStorage.getItem('pysium_engine') || 'https://www.google.com/search?q=%s';
var PANIC_URL      = localStorage.getItem('pysium_panic')  || 'https://classroom.google.com';
var SUGGEST_ON     = localStorage.getItem('pysium_suggest') !== '0';
var cloak          = { enabled: true, auto: false, title: '', favicon: '' };
var LANG           = 'en';
var tabs           = [];
var activeTabId    = null;
var _tid           = 0;

// Icons live on the main site (crisjonks.is-a.dev/icons/<name>.svg), not on this server,
// so the proxy never touches them.
var ICON_BASE = 'https://crisjonks.is-a.dev/icons/';
function iconUrl(name) { return ICON_BASE + name + '.svg'; }

// Default backgrounds, in a "bg" folder on the main site (bg/milkyway.png ...);
// a missing file just doesn't show up in the picker. "mountain" is the original default.
var BG_BASE = 'https://crisjonks.is-a.dev/bg/';
var BG_LIST = [
  { id: 'mountain',  name: 'Mountain',   url: BG_BASE + 'mountain.png', alt: ICON_BASE + 'mountain.png' },   // alt = where it used to live
  { id: 'milkyway',  name: 'Milky Way',  url: BG_BASE + 'milkyway.png' },
  { id: 'mist',      name: 'Mist',       url: BG_BASE + 'mist.png' },
  { id: 'starrysky', name: 'Starry sky', url: BG_BASE + 'starrysky.png' }
];

// [name, url, icon name]
var SHORTCUTS = [
  ['YouTube',      'https://www.youtube.com',         'youtube'],
  ['Reddit',       'https://www.reddit.com',          'reddit'],
  ['X',            'https://x.com',                   'x'],
  ['Discord',      'https://discord.com/app',         'discord'],
  ['Instagram',    'https://www.instagram.com',       'instagram'],
  ['TikTok',       'https://www.tiktok.com',          'tiktok'],
  ['Roblox',       'https://www.roblox.com',          'roblox'],
  ['Snapchat',     'https://web.snapchat.com',        'snapchat'],
  ['WhatsApp',     'https://web.whatsapp.com',        'whatsapp'],
  ['ChatGPT',      'https://chatgpt.com',             'chatgpt'],
  ['Spotify',      'https://open.spotify.com',        'spotify'],
  ['GitHub',       'https://github.com',              'github'],
  ['Claude',       'https://claude.ai',               'claude'],
  ['Amazon',       'https://www.amazon.com',          'amazon'],
  ['Gemini',       'https://gemini.google.com',       'gemini']
];

// cloak presets: tab title + icon
// (the icon is just the button picture; the favicon is what the tab actually gets)
var PRESETS = [
  { name: 'Google Drive', title: 'Google Drive', icon: 'drive',     favicon: 'https://drive.google.com/favicon.ico' },
  { name: 'Canvas',       title: 'Canvas',       icon: 'canvas',    favicon: 'https://du11hjcvx0uqb.cloudfront.net/br/dist/images/favicon-e10d657a73.ico' },
  { name: 'Classroom',    title: 'Classroom',    icon: 'classroom', favicon: 'https://ssl.gstatic.com/classroom/favicon.png' },
  { name: 'Google Docs',  title: 'Google Docs',  icon: 'docs',      favicon: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico' },
  { name: 'Slides',       title: 'Slides',       icon: 'slides',    favicon: 'https://ssl.gstatic.com/docs/presentations/images/favicon5.ico' }
];

function $(id) { return document.getElementById(id); }

// fullscreen button icons (Material Symbols)
var ICON_FS      = 'M120-120v-193h60v133h133v60H120Zm527 0v-60h133v-133h60v193H647ZM120-647v-193h193v60H180v133h-60Zm660 0v-133H647v-60h193v193h-60Z';
var ICON_FS_EXIT = 'M253-120v-133H120v-60h193v193h-60Zm394 0v-193h193v60H707v133h-60ZM120-647v-60h133v-133h60v193H120Zm527 0v-193h60v133h133v60H647Z';

// ── HOME BACKGROUND + WORDMARK ────────────────────────────────────────
var splashStart = Date.now();

// <img> with CORS instead of a CSS background, because this page is cross-origin isolated
function loadBgPref() {
  try { var b = JSON.parse(localStorage.getItem('pysium_bg')); if (b && b.id) return b; } catch (e) {}
  return { id: 'mountain' };
}
function applyBg() {
  var img = $('home-bg'), pref = loadBgPref(), src = '', alt = '';
  if (pref.id === 'custom') {
    try { src = localStorage.getItem('pysium_bg_custom') || ''; } catch (e) {}
  } else if (pref.id !== 'none') {
    var f = BG_LIST.filter(function(x) { return x.id === pref.id; })[0] || BG_LIST[0];
    src = f.url; alt = f.alt || '';
  }
  img.onload = syncMatchTheme;                      // keeps a "match background" theme in step
  img.onerror = function() {
    if (alt) { var a = alt; alt = ''; img.src = a; } else img.style.display = 'none';
  };
  if (!src) { img.style.display = 'none'; img.removeAttribute('src'); return; }
  img.style.display = '';
  if (src.indexOf('data:') === 0) img.removeAttribute('crossorigin'); else img.crossOrigin = 'anonymous';
  img.src = src;
}
// one span per letter, so each letter can animate on its own
function splitLetters(el) {
  var text = el.getAttribute('aria-label') || el.textContent;
  el.textContent = '';
  text.split('').forEach(function(ch, i) {
    var sp = document.createElement('span');
    sp.className = 'wm-l'; sp.setAttribute('aria-hidden', 'true');
    sp.style.setProperty('--i', i);
    sp.textContent = ch;
    el.appendChild(sp);
  });
}

// ── EARLY CLOAK (before anything slow runs) ───────────────────────────
function setFavicon(href) {
  var old  = $('cloak-favicon');
  var link = document.createElement('link');
  link.id = 'cloak-favicon'; link.rel = 'icon'; link.href = href;
  if (old) old.remove();            // swapping the element makes browsers re-read the icon
  document.head.appendChild(link);
}
function applyCloak(title, fav) {
  document.title = title || CLOAK_DEFAULTS.title;
  setFavicon(fav || CLOAK_DEFAULTS.favicon);
}
function readCloakStore() {
  try {
    var s = JSON.parse(localStorage.getItem('pysium_cloak') || '{}');
    cloak.enabled = s.enabled !== false;
    cloak.auto    = s.autoBlank === true;   // new meaning, so it starts off
    cloak.title   = s.title   || '';
    cloak.favicon = s.favicon || '';
    // older saves pointed at /icons/<name>.svg on this server
    if (cloak.favicon.indexOf('/icons/') === 0) cloak.favicon = ICON_BASE + cloak.favicon.slice(7);
    // a preset saved with its button picture gets the real favicon instead
    PRESETS.forEach(function(p) { if (cloak.favicon === iconUrl(p.icon)) cloak.favicon = p.favicon; });
  } catch (e) {}
}
readCloakStore();
if (cloak.enabled && (cloak.title || cloak.favicon)) applyCloak(cloak.title, cloak.favicon);

// ── SCRAMJET INIT ─────────────────────────────────────────────────────
var scramjet   = null;
var connection = null;
var wispUrl    = (location.protocol === 'https:' ? 'wss' : 'ws') + '://' + location.host + '/wisp/';

var _transportP = null;
function ensureTransport() {
  if (_transportP) return _transportP;
  if (!connection) return Promise.resolve();
  _transportP = connection.setTransport('/libcurl/index.mjs', [{ wisp: wispUrl }])
    .then(function() { console.log('[pysium] transport ready'); })
    .catch(function(e) { console.warn('[pysium] transport failed:', e.message); _transportP = null; });
  return _transportP;
}

try {
  var _sj = $scramjetLoadController();
  scramjet = new _sj.ScramjetController({
    files: {
      wasm: '/scram/scramjet.wasm.wasm',
      all:  '/scram/scramjet.all.js',
      sync: '/scram/scramjet.sync.js',
    }
  });
  scramjet.init();
  navigator.serviceWorker.register('/sw.js');
  connection = new BareMux.BareMuxConnection('/baremux/worker.js');
  ensureTransport();
  console.log('[pysium] scramjet ready');
} catch (e) {
  console.error('[pysium] scramjet init failed:', e.message);
}

// ── URL HELPERS ───────────────────────────────────────────────────────
function isURL(s) {
  try { var u = new URL(s); return u.protocol === 'http:' || u.protocol === 'https:'; }
  catch (e) { return false; }
}
function isSearchInput(raw) {
  raw = (raw || '').trim();
  if (isURL(raw)) return false;
  if (raw.indexOf(' ') < 0 && raw.indexOf('.') >= 0 && isURL('https://' + raw)) return false;
  return true;
}
function resolveInput(raw) {
  raw = (raw || '').trim();
  if (!raw) return null;
  if (isURL(raw)) return raw;
  if (!isSearchInput(raw)) return 'https://' + raw;
  return SEARCH_ENGINE.replace('%s', encodeURIComponent(raw));
}
function stripUrl(u) { return u.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, ''); }
function hostOf(u)   { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
function absoluteUrl(u) { try { return new URL(u, location.href).href; } catch (e) { return u; } }

// the proxied address of a page: <this site>/scramjet/<encoded url>
function proxiedLink(url) {
  var path;
  try { path = scramjet.encodeUrl(url); }
  catch (e) { path = '/scramjet/' + encodeURIComponent(url); }
  return location.origin + path;
}

// ── HISTORY (what autofill remembers) ─────────────────────────────────
var HIST_KEY = 'pysium_history';
var hist = (function() {
  try {
    var h = JSON.parse(localStorage.getItem(HIST_KEY) || '{}');
    return { pages: h.pages || {}, searches: h.searches || {} };
  } catch (e) { return { pages: {}, searches: {} }; }
})();

function prune(map, max) {
  var keys = Object.keys(map);
  if (keys.length <= max) return;
  keys.sort(function(a, b) { return map[a].l - map[b].l; });
  for (var i = 0; i < keys.length - max; i++) delete map[keys[i]];
}
function saveHist() {
  prune(hist.pages, 600); prune(hist.searches, 200);
  try { localStorage.setItem(HIST_KEY, JSON.stringify(hist)); } catch (e) {}
}
var SEARCH_PAGE = /^https?:\/\/(www\.)?(google\.[a-z.]+\/search|duckduckgo\.com\/\?|search\.brave\.com\/search|bing\.com\/search)/i;

function recordVisit(url, title) {
  if (!isURL(url) || SEARCH_PAGE.test(url)) return;
  var key = url.split('#')[0];
  var p   = hist.pages[key] || (hist.pages[key] = { t: '', c: 0, l: 0 });
  var now = Date.now();
  if (now - p.l > 4000) p.c++;
  p.l = now;
  if (title) p.t = title;
  saveHist();
}
function recordSearch(q) {
  q = q.trim().toLowerCase();
  if (!q) return;
  var s = hist.searches[q] || (hist.searches[q] = { c: 0, l: 0 });
  s.c++; s.l = Date.now();
  saveHist();
}
function noteTitle(url, title) {
  var p = hist.pages[(url || '').split('#')[0]];
  if (p && title && p.t !== title) { p.t = title; saveHist(); }
}
function frecency(p) {
  var days = (Date.now() - p.l) / 864e5;
  return p.c / (1 + days * 0.15);
}

// Chrome-style inline completion: returns the text to append, or null
function inlineCompletion(typed) {
  var t = typed.toLowerCase();
  if (!t || /\s/.test(t) || /^https?:/.test(t)) return null;
  t = t.replace(/^www\./, '');
  if (!t) return null;
  var withPath = t.indexOf('/') >= 0;
  var score = {};
  Object.keys(hist.pages).forEach(function(u) {
    var p = hist.pages[u];
    var cand = withPath ? stripUrl(u) : hostOf(u);
    if (cand.toLowerCase().indexOf(t) === 0 && cand.length > t.length) {
      score[cand] = (score[cand] || 0) + frecency(p);
    }
  });
  var best = null, top = 0;
  Object.keys(score).forEach(function(k) { if (score[k] > top) { top = score[k]; best = k; } });
  return best ? best.slice(t.length) : null;
}

function localItems(q) {
  var toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!toks.length) return [];
  var pages = [];
  Object.keys(hist.pages).forEach(function(u) {
    var p = hist.pages[u];
    var disp = stripUrl(u).toLowerCase();
    var hay  = disp + ' ' + (p.t || '').toLowerCase();
    for (var i = 0; i < toks.length; i++) if (hay.indexOf(toks[i]) < 0) return;
    var s = frecency(p);
    if (disp.indexOf(toks[0]) === 0 || hostOf(u).indexOf(toks[0]) === 0) s *= 3;
    pages.push({ type: 'page', value: u, fill: stripUrl(u), main: stripUrl(u), sub: p.t, s: s });
  });
  pages.sort(function(a, b) { return b.s - a.s; });

  var searches = [];
  Object.keys(hist.searches).forEach(function(k) {
    if (k.indexOf(q.toLowerCase()) < 0 || k === q.toLowerCase()) return;
    var s = hist.searches[k];
    searches.push({ type: 'recent', value: k, fill: k, main: k, s: frecency(s) + (k.indexOf(q.toLowerCase()) === 0 ? 5 : 0) });
  });
  searches.sort(function(a, b) { return b.s - a.s; });
  return pages.slice(0, 4).concat(searches.slice(0, 2));
}
function recentItems() {
  return Object.keys(hist.pages)
    .map(function(u) { var p = hist.pages[u]; return { type: 'page', value: u, fill: stripUrl(u), main: stripUrl(u), sub: p.t, s: frecency(p) }; })
    .sort(function(a, b) { return b.s - a.s; })
    .slice(0, 6);
}

// ── SEARCH SUGGESTIONS ────────────────────────────────────────────────
var SUGGEST_ENDPOINTS = {
  'https://www.google.com/search?q=%s':  'https://suggestqueries.google.com/complete/search?client=firefox&q=%s',
  'https://duckduckgo.com/?q=%s':        'https://duckduckgo.com/ac/?type=list&q=%s',
  'https://search.brave.com/search?q=%s':'https://search.brave.com/api/suggest?q=%s',
  'https://www.bing.com/search?q=%s':    'https://api.bing.com/osjson.aspx?query=%s'
};
var sgCache = {};
var bareClient = null;

// goes through the proxy transport so there are no CORS problems
function getJSON(url) {
  var viaProxy = function() {
    if (!bareClient && window.BareMux && BareMux.BareClient) bareClient = new BareMux.BareClient('/baremux/worker.js');
    if (!bareClient) return Promise.reject(new Error('no client'));
    return ensureTransport().then(function() { return bareClient.fetch(url); }).then(function(r) { return r.json(); });
  };
  return viaProxy().catch(function() { return fetch(url).then(function(r) { return r.json(); }); });
}
function withTimeout(p, ms) {
  return new Promise(function(resolve, reject) {
    var t = setTimeout(function() { reject(new Error('timeout')); }, ms);
    p.then(function(v) { clearTimeout(t); resolve(v); }, function(e) { clearTimeout(t); reject(e); });
  });
}
function parseSuggestions(j) {
  var arr = Array.isArray(j) && Array.isArray(j[1]) ? j[1] : (Array.isArray(j) ? j : []);
  return arr.map(function(x) { return typeof x === 'string' ? x : ((x && (x.phrase || x.q || x.text)) || ''); }).filter(Boolean);
}
function fetchSuggestions(q) {
  var ep = SUGGEST_ENDPOINTS[SEARCH_ENGINE];
  if (!ep) return Promise.resolve([]);
  var url = ep.replace('%s', encodeURIComponent(q));
  if (sgCache[url]) return Promise.resolve(sgCache[url]);
  return withTimeout(getJSON(url), 3000).then(parseSuggestions).then(function(list) {
    sgCache[url] = list; return list;
  }).catch(function() { return []; });
}
function looksLikeUrl(q) {
  return /^https?:\/\//i.test(q) || (!/\s/.test(q) && q.indexOf('.') > 0 && q.slice(-1) !== '.');
}

// ── AUTOFILL DROPDOWN ─────────────────────────────────────────────────
var SG_ICON = {
  page:   '<svg class="sg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
  recent: '<svg class="sg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
  search: '<svg class="sg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>'
};
var SG_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
var sg = { box: $('suggest-box'), items: [], idx: -1, owner: null, typed: '', seq: 0, timer: null };

function positionSuggest() {
  if (!sg.owner) return;
  var r = sg.owner.wrap.getBoundingClientRect();
  sg.box.style.left  = r.left + 'px';
  sg.box.style.top   = (r.bottom + 6) + 'px';
  sg.box.style.width = r.width + 'px';
}
function closeSuggest() {
  sg.box.classList.remove('open');
  sg.items = []; sg.idx = -1; sg.seq++;
  clearTimeout(sg.timer);
}
function renderSuggest() {
  sg.box.innerHTML = '';
  if (!sg.items.length) { sg.box.classList.remove('open'); return; }
  sg.items.forEach(function(it, i) {
    var row = document.createElement('div');
    row.className = 'sg-item' + (i === sg.idx ? ' sel' : '');
    row.setAttribute('role', 'option');
    row.innerHTML = SG_ICON[it.type];
    var main = document.createElement('span');
    main.className = 'sg-main'; main.textContent = it.main;
    row.appendChild(main);
    if (it.sub) {
      var sub = document.createElement('span');
      sub.className = 'sg-sub'; sub.textContent = it.sub;
      row.appendChild(sub);
    }
    if (it.type === 'page' || it.type === 'recent') {      // remembered by this browser, so it can be forgotten
      var x = document.createElement('button');
      x.className = 'sg-x'; x.type = 'button';
      x.title = t('tipRemove'); x.setAttribute('aria-label', t('tipRemove'));
      x.innerHTML = SG_X;
      x.addEventListener('mousedown', function(e) { e.preventDefault(); e.stopPropagation(); forget(it); });
      row.appendChild(x);
    }
    // mousedown (not click) so the input keeps focus
    row.addEventListener('mousedown', function(e) { e.preventDefault(); pick(it); });
    sg.box.appendChild(row);
  });
  positionSuggest();
  sg.box.classList.add('open');
}
// remove one entry from history, which also stops it being autofilled
function forget(it) {
  if (it.type === 'page') {
    delete hist.pages[it.value];
    var host = hostOf(it.value), root = false;
    try { var o = new URL(it.value); root = o.pathname === '/' && !o.search; } catch (e) {}
    // removing a bare site (youtube.com) forgets everything under that site
    if (root && host) Object.keys(hist.pages).forEach(function(k) { if (hostOf(k) === host) delete hist.pages[k]; });
  } else if (it.type === 'recent') {
    delete hist.searches[it.value];
  }
  saveHist();
  if (sg.owner) { sg.owner.input.value = sg.typed; updateSuggest(sg.typed); }
}
function pick(it) {
  var owner = sg.owner;
  closeSuggest();
  if (owner) { owner.input.value = it.fill; owner.submit(it.value); }
}
function updateSuggest(q) {
  var owner = sg.owner;
  var seq = ++sg.seq;
  var items = q ? localItems(q) : recentItems();
  sg.items = items; sg.idx = -1; sg.typed = q;
  renderSuggest();
  clearTimeout(sg.timer);
  if (!q || !SUGGEST_ON || looksLikeUrl(q)) return;
  sg.timer = setTimeout(function() {
    fetchSuggestions(q).then(function(list) {
      if (seq !== sg.seq || sg.owner !== owner || !list.length) return;
      var seen = {};
      items.forEach(function(it) { seen[it.main.toLowerCase()] = 1; });
      var extra = list.filter(function(s) { return !seen[s.toLowerCase()] && s.toLowerCase() !== q.toLowerCase(); })
        .slice(0, Math.max(0, 8 - items.length))
        .map(function(s) { return { type: 'search', value: s, fill: s, main: s }; });
      var selected = sg.idx >= 0 ? sg.items[sg.idx] : null;
      sg.items = items.concat(extra);
      sg.idx = selected ? sg.items.indexOf(selected) : -1;
      renderSuggest();
    });
  }, 130);
}

function attachSuggest(input, wrap, submit, selectOnFocus) {
  var owner = { input: input, wrap: wrap, submit: submit };
  var skipInline = false;

  input.addEventListener('focus', function() {
    sg.owner = owner;
    if (selectOnFocus) setTimeout(function() { input.select(); }, 0);
    if (!input.value) updateSuggest('');
  });
  input.addEventListener('blur', function() { if (sg.owner === owner) closeSuggest(); });
  input.addEventListener('input', function(e) {
    sg.owner = owner;
    var typed = input.value;
    if (!skipInline && e.inputType === 'insertText' && input.selectionStart === typed.length) {
      var suf = inlineCompletion(typed);
      if (suf) { input.value = typed + suf; input.setSelectionRange(typed.length, input.value.length); }
    }
    skipInline = false;
    updateSuggest(typed);
  });
  input.addEventListener('keydown', function(e) {
    if (e.key === 'Backspace' || e.key === 'Delete') skipInline = true;
    var open = sg.box.classList.contains('open') && sg.owner === owner && sg.items.length;
    if (e.key === 'Delete' && e.shiftKey && open && sg.idx >= 0) {     // Shift+Delete forgets the highlighted entry
      e.preventDefault();
      forget(sg.items[sg.idx]);
      return;
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && open) {
      e.preventDefault();
      var n = sg.items.length;
      if (e.key === 'ArrowDown') sg.idx = sg.idx + 1 >= n ? -1 : sg.idx + 1;
      else                       sg.idx = sg.idx - 1 < -1 ? n - 1 : sg.idx - 1;
      input.value = sg.idx >= 0 ? sg.items[sg.idx].fill : sg.typed;
      renderSuggest();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      var v = (open && sg.idx >= 0) ? sg.items[sg.idx].value : input.value;
      closeSuggest();
      input.blur();
      submit(v);
    } else if (e.key === 'Escape') {
      if (open) { input.value = sg.typed; closeSuggest(); e.stopPropagation(); }
    }
  });
}
window.addEventListener('resize', positionSuggest);

// ── VISIBILITY ────────────────────────────────────────────────────────
function showHome() {
  $('home-page').style.display       = 'flex';
  $('frame-container').style.display = 'none';
}
function showFrame() {
  $('home-page').style.display       = 'none';
  $('frame-container').style.display = 'flex';
}

// ── TABS ──────────────────────────────────────────────────────────────
function createTab(url) {
  var id     = ++_tid;
  var frame  = null;
  var iframe = null;

  if (scramjet) {
    try {
      frame  = scramjet.createFrame();
      iframe = frame.frame;
      iframe.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:none;display:none;background:#fff';
      $('frame-container').appendChild(iframe);

      frame.addEventListener('urlchange', function(e) {
        var t = getTab(id);
        if (!t) return;
        var u = e.url || '';
        if (u && u !== t.url) {
          if (t.history[t.historyIdx] !== u) {
            t.history = t.history.slice(0, t.historyIdx + 1);
            t.history.push(u);
            t.historyIdx = t.history.length - 1;
          }
          t.url = u;
          recordVisit(u);
          if (id === activeTabId) {
            $('address-bar').value = u;
            updateNavBtns();
          }
        }
        pollMeta(id);
      });
    } catch (e) {
      console.warn('[pysium] createFrame:', e.message);
      frame = null; iframe = null;
    }
  }

  tabs.push({ id: id, title: '', favicon: null, url: '', history: [], historyIdx: -1, frame: frame, iframe: iframe });
  renderTabs();
  switchTab(id);
  if (url) navigateTo(url, id);
  return id;
}

function getTab(id) {
  for (var i = 0; i < tabs.length; i++) if (tabs[i].id === id) return tabs[i];
  return null;
}

function closeTab(id) {
  var idx = -1;
  for (var i = 0; i < tabs.length; i++) { if (tabs[i].id === id) { idx = i; break; } }
  if (idx < 0) return;
  if (tabs[idx].iframe) tabs[idx].iframe.remove();
  tabs.splice(idx, 1);
  if (!tabs.length) { createTab(); return; }
  if (activeTabId === id) switchTab(tabs[Math.min(idx, tabs.length - 1)].id);
  else renderTabs();
}

function switchTab(id) {
  activeTabId = id;
  closeSuggest();
  for (var i = 0; i < tabs.length; i++) {
    if (tabs[i].iframe) tabs[i].iframe.style.display = 'none';
  }
  var tab = getTab(id);
  if (!tab) return;
  if (tab.url) {
    showFrame();
    if (tab.iframe) tab.iframe.style.display = 'block';
    $('address-bar').value = tab.url;
  } else {
    showHome();
    $('address-bar').value = '';
  }
  renderTabs();
  updateNavBtns();
}

var DEFAULT_FAV = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236aa3ff' stroke-width='1.5'><circle cx='12' cy='12' r='9'/><path d='M2 12h20M12 3a15 15 0 010 18M12 3a15 15 0 000 18'/></svg>";

function renderTabs() {
  var list = $('tab-list');
  list.innerHTML = '';
  for (var i = 0; i < tabs.length; i++) {
    (function(tab) {
      var el = document.createElement('div');
      el.className = 'tab' + (tab.id === activeTabId ? ' active' : '');

      var fav = document.createElement('img');
      fav.className = 'tab-favicon';
      fav.src = tab.favicon || DEFAULT_FAV;
      fav.onerror = function() { this.style.display = 'none'; };

      var ttl = document.createElement('span');
      ttl.className = 'tab-title';
      ttl.textContent = tab.title || t('newTab');

      var cls = document.createElement('button');
      cls.className = 'tab-close';
      cls.innerHTML = '&times;';
      cls.addEventListener('click', function(e) { e.stopPropagation(); closeTab(tab.id); });

      el.append(fav, ttl, cls);
      el.addEventListener('click', function() { switchTab(tab.id); });
      list.appendChild(el);
    })(tabs[i]);
  }
}

function updateNavBtns() {
  var tab = getTab(activeTabId);
  $('back-btn').disabled    = !tab || tab.historyIdx <= 0;
  $('forward-btn').disabled = !tab || tab.historyIdx >= tab.history.length - 1;
  updateZoomBtn();
}

// ── POLL TITLE + FAVICON ──────────────────────────────────────────────
// ScramjetFrame has no titlechange event, so read the frame's document
function pollMeta(id) {
  var tab = getTab(id);
  if (!tab || !tab.iframe) return;
  try {
    var doc = tab.iframe.contentDocument || (tab.iframe.contentWindow && tab.iframe.contentWindow.document);
    if (!doc || !doc.title) return;
    var changed = false;
    if (doc.title && doc.title !== tab.title) {
      tab.title = doc.title.slice(0, 50);
      noteTitle(tab.url, tab.title);
      changed = true;
    }
    var icon = doc.querySelector('link[rel~="icon"], link[rel~="shortcut"]');
    if (icon && icon.href && icon.href !== tab.favicon) {
      tab.favicon = icon.href;
      changed = true;
    }
    if (changed) renderTabs();
  } catch (e) {}
}
setInterval(function() { pollMeta(activeTabId); }, 1500);

// ── NAVIGATION ────────────────────────────────────────────────────────
function navigateTo(raw, tabId) {
  tabId = tabId || activeTabId;
  var tab = getTab(tabId);
  if (!tab) return;
  var url = resolveInput(raw);
  if (!url) { goHome(); return; }

  if (isSearchInput(raw)) recordSearch(raw); else recordVisit(url);

  if (tab.history[tab.historyIdx] !== url) {
    tab.history = tab.history.slice(0, tab.historyIdx + 1);
    tab.history.push(url);
    tab.historyIdx = tab.history.length - 1;
  }
  tab.url = url;

  showFrame();
  for (var i = 0; i < tabs.length; i++) {
    if (tabs[i].iframe) tabs[i].iframe.style.display = 'none';
  }
  if (tab.iframe) tab.iframe.style.display = 'block';
  if (tabId === activeTabId) $('address-bar').value = url;
  renderTabs();
  updateNavBtns();
  showLoadingBar();

  if (tab.frame) {
    ensureTransport().then(function() {
      try { tab.frame.go(url); } catch (e) { console.error('[pysium] go():', e); }
      hideLoadingBar();
    });
  }
}

function goHome() {
  var tab = getTab(activeTabId);
  if (tab) tab.url = '';
  for (var i = 0; i < tabs.length; i++) {
    if (tabs[i].iframe) tabs[i].iframe.style.display = 'none';
  }
  showHome();
  $('address-bar').value = '';
  renderTabs();
  updateNavBtns();
}

function goBack() {
  var tab = getTab(activeTabId);
  if (!tab || tab.historyIdx <= 0) return;
  tab.historyIdx--;
  tab.url = tab.history[tab.historyIdx];
  $('address-bar').value = tab.url;
  showFrame();
  for (var i = 0; i < tabs.length; i++) {
    if (tabs[i].iframe) tabs[i].iframe.style.display = 'none';
  }
  if (tab.iframe) tab.iframe.style.display = 'block';
  updateNavBtns();
  showLoadingBar();
  if (tab.frame) ensureTransport().then(function() {
    try { tab.frame.back ? tab.frame.back() : tab.frame.go(tab.url); } catch (e) {}
    hideLoadingBar();
  });
}

function goForward() {
  var tab = getTab(activeTabId);
  if (!tab || tab.historyIdx >= tab.history.length - 1) return;
  tab.historyIdx++;
  tab.url = tab.history[tab.historyIdx];
  $('address-bar').value = tab.url;
  showFrame();
  for (var i = 0; i < tabs.length; i++) {
    if (tabs[i].iframe) tabs[i].iframe.style.display = 'none';
  }
  if (tab.iframe) tab.iframe.style.display = 'block';
  updateNavBtns();
  showLoadingBar();
  if (tab.frame) ensureTransport().then(function() {
    try { tab.frame.forward ? tab.frame.forward() : tab.frame.go(tab.url); } catch (e) {}
    hideLoadingBar();
  });
}

function reloadTab() {
  var tab = getTab(activeTabId);
  if (!tab || !tab.url || !tab.frame) return;
  showLoadingBar();
  ensureTransport().then(function() {
    try { tab.frame.reload ? tab.frame.reload() : tab.frame.go(tab.url); } catch (e) {}
    hideLoadingBar();
  });
}

// ── LOADING BAR ───────────────────────────────────────────────────────
function showLoadingBar() {
  var b = $('loading-bar');
  if (b) { b.style.width = '0'; b.style.opacity = '1'; b.style.width = '80%'; }
}
function hideLoadingBar() {
  var b = $('loading-bar');
  if (!b) return;
  b.style.width = '100%';
  setTimeout(function() { b.style.opacity = '0'; setTimeout(function() { b.style.width = '0'; }, 300); }, 200);
}

// ── ABOUT:BLANK TABS ──────────────────────────────────────────────────
// Opens an about:blank tab (with the cloak title/icon) that fills itself with an iframe on `src`.
// Returns the new window, or null if the browser blocked the popup.
function openCloaked(src) {
  var w = window.open('about:blank', '_blank');
  if (!w) return null;
  var d = w.document;
  d.open();
  d.write('<!doctype html><html><head></head><body></body></html>');
  d.close();

  var useCloak = cloak.enabled;
  d.title = (useCloak && cloak.title) || CLOAK_DEFAULTS.title;
  var icon = d.createElement('link');
  icon.rel = 'icon';
  icon.href = absoluteUrl((useCloak && cloak.favicon) || CLOAK_DEFAULTS.favicon);
  d.head.appendChild(icon);

  var style = d.createElement('style');
  style.textContent = 'html,body{margin:0;height:100%;overflow:hidden;background:#fff}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}';
  d.head.appendChild(style);

  var f = d.createElement('iframe');
  f.setAttribute('allow', 'fullscreen; autoplay; clipboard-read; clipboard-write; microphone; camera');
  f.setAttribute('sandbox', 'allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-pointer-lock allow-presentation allow-top-navigation-by-user-activation');
  f.src = src;
  d.body.appendChild(f);

  // Alt+X while the about:blank page itself has focus
  w.addEventListener('keydown', function(e) {
    if (e.altKey && e.key.toLowerCase() === 'x') w.location.replace(PANIC_URL);
  });
  return w;
}

// The "open in new tab" button: the exact page you're on, loaded through
// <this site>/scramjet/<page>, inside an about:blank tab.
function openInNewTab() {
  var tab = getTab(activeTabId);
  var src = (tab && tab.url) ? proxiedLink(tab.url) : location.origin + location.pathname;
  if (!openCloaked(src)) alert(t('allowPopups'));
}

// Auto-cloak: on load, move into an about:blank tab and send this tab to the panic URL.
function autoCloak() {
  if (window.top !== window.self) return;         // already inside the about:blank tab
  if (!cloak.enabled || !cloak.auto) return;
  var done = false;
  function launch() {
    if (done) return true;
    var w = openCloaked(location.origin + location.pathname);
    if (!w) return false;
    done = true;
    location.replace(PANIC_URL);
    return true;
  }
  if (launch()) return;
  // popups are blocked until the person interacts, so try again on the first click or key press
  function retry() {
    if (launch()) {
      document.removeEventListener('click', retry, true);
      document.removeEventListener('keydown', retry, true);
    }
  }
  document.addEventListener('click', retry, true);
  document.addEventListener('keydown', retry, true);
}

// ── PANIC ─────────────────────────────────────────────────────────────
function panic() {
  try { (window.top || window).location.replace(PANIC_URL); }
  catch (e) { window.location.replace(PANIC_URL); }
}

// ── FULLSCREEN (iframe content only) ──────────────────────────────────
function toggleFullscreen() {
  var tab = getTab(activeTabId);
  var el = (tab && tab.iframe) ? tab.iframe : $('frame-container');
  if (!document.fullscreenElement) {
    (el.requestFullscreen || el.webkitRequestFullscreen || function() {}).call(el);
  } else {
    (document.exitFullscreen || document.webkitExitFullscreen || function() {}).call(document);
  }
}

// ── SETTINGS ──────────────────────────────────────────────────────────
function saveCloakSettings() {
  cloak.enabled = $('cloak-toggle').checked;
  cloak.auto    = $('cloak-auto-toggle').checked;
  cloak.title   = $('cloak-title').value.trim();
  cloak.favicon = $('cloak-favicon-url').value.trim();
  localStorage.setItem('pysium_cloak', JSON.stringify({
    enabled: cloak.enabled, autoBlank: cloak.auto, title: cloak.title, favicon: cloak.favicon
  }));
  if (cloak.enabled && (cloak.title || cloak.favicon)) applyCloak(cloak.title, cloak.favicon);
  else if (!cloak.enabled) applyCloak('', '');
}

function autosaveSettings() {
  saveCloakSettings();
  var url = $('panic-url-input').value.trim();
  if (url) { PANIC_URL = url; localStorage.setItem('pysium_panic', url); }
  SEARCH_ENGINE = $('engine-select').value;
  localStorage.setItem('pysium_engine', SEARCH_ENGINE);
  SUGGEST_ON = $('suggest-toggle').checked;
  localStorage.setItem('pysium_suggest', SUGGEST_ON ? '1' : '0');
}

function loadSettingsUI() {
  $('cloak-toggle').checked      = cloak.enabled;
  $('cloak-auto-toggle').checked = cloak.auto;
  $('cloak-title').value         = cloak.title;
  $('cloak-favicon-url').value   = cloak.favicon;
  $('panic-url-input').value     = PANIC_URL;
  $('engine-select').value       = SEARCH_ENGINE;
  $('suggest-toggle').checked    = SUGGEST_ON;
}

function renderPresets() {
  var row = $('preset-row');
  PRESETS.forEach(function(p) {
    var b = document.createElement('button');
    b.className = 'preset-btn';
    b.title = p.name;
    b.setAttribute('aria-label', p.name);
    var img = document.createElement('img');
    img.crossOrigin = 'anonymous';       // needed because this page is cross-origin isolated
    img.alt = '';
    img.onerror = function() { img.remove(); b.textContent = p.name.charAt(0); };
    img.src = iconUrl(p.icon);
    b.appendChild(img);
    b.addEventListener('click', function() {
      $('cloak-title').value       = p.title;
      $('cloak-favicon-url').value = p.favicon;
      $('cloak-toggle').checked    = true;
      autosaveSettings();
    });
    row.appendChild(b);
  });
}

// ── SETTINGS POPUP ────────────────────────────────────────────────────
function setSettings(open) {
  var pop = $('settings-popup');
  pop.classList.toggle('open', open);
  pop.setAttribute('aria-hidden', open ? 'false' : 'true');
  $('popup-backdrop').classList.toggle('open', open);   // so clicks over a site's iframe close it too
  $('settings-btn').classList.toggle('on', open);
  if (open) closeSuggest();
}

// ── THEMES ────────────────────────────────────────────────────────────
var CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

function chooseTheme(th) {
  pysiumApplyTheme(th.color);
  pysiumSaveTheme(th);
  markTheme();
}
function markTheme() {
  var cur = pysiumLoadTheme();
  document.querySelectorAll('#theme-grid .swatch').forEach(function(sw) {
    var isCustom = sw.classList.contains('custom'), isMatch = sw.classList.contains('match');
    var on = isCustom ? cur.id === 'custom'
           : isMatch  ? cur.id === 'match'
           : (cur.id !== 'custom' && cur.id !== 'match' && sw.dataset.color === cur.color.toLowerCase());
    sw.classList.toggle('sel', on);
    if ((isCustom || isMatch) && on) sw.style.setProperty('--c', cur.color);
    if (isMatch && !on) { sw.style.color = ''; return; }
    var c = isCustom && !on ? '#fff' : (isCustom || isMatch) ? cur.color : sw.dataset.color;
    sw.style.color = pysiumHexLightness(c) > 0.6 ? '#0a1222' : '#fff';
  });
}

// the strongest color in the current background picture (null if there's no usable picture)
function bgDominantColor() {
  var img = $('home-bg');
  if (!img || img.style.display === 'none' || !img.complete || !img.naturalWidth) return null;
  try {
    var W = 64, H = 36, B = 24, c = document.createElement('canvas');
    c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, W, H);
    var d = ctx.getImageData(0, 0, W, H).data;
    var wsum = [], rs = [], gs = [], bs = [], j;
    for (j = 0; j < B; j++) { wsum.push(0); rs.push(0); gs.push(0); bs.push(0); }
    var ar = 0, ag = 0, ab = 0, n = 0;
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i], g = d[i + 1], bl = d[i + 2];
      ar += r; ag += g; ab += bl; n++;
      var max = Math.max(r, g, bl), min = Math.min(r, g, bl), v = max / 255, sat = max ? (max - min) / max : 0;
      if (sat < 0.2 || v < 0.2) continue;                       // skip grays, blacks and near-whites
      var dd = max - min, h;
      if (max === r)      h = ((g - bl) / dd) % 6;
      else if (max === g) h = (bl - r) / dd + 2;
      else                h = (r - g) / dd + 4;
      h = (h * 60 + 360) % 360;
      var k = Math.floor(h / (360 / B)) % B, w = sat * v;
      wsum[k] += w; rs[k] += r * w; gs[k] += g * w; bs[k] += bl * w;
    }
    var best = -1, top = 0;
    for (j = 0; j < B; j++) if (wsum[j] > top) { top = wsum[j]; best = j; }
    var R, G, Bb;
    if (best < 0 || top < n * 0.02) { R = ar / n; G = ag / n; Bb = ab / n; }      // basically a gray picture
    else { R = rs[best] / top; G = gs[best] / top; Bb = bs[best] / top; }
    return '#' + [R, G, Bb].map(function(x) { return ('0' + Math.round(x).toString(16)).slice(-2); }).join('');
  } catch (e) { return null; }
}
function syncMatchTheme() {
  if (pysiumLoadTheme().id !== 'match') return;
  var hex = bgDominantColor();
  if (!hex) return;
  pysiumApplyTheme(hex);
  pysiumSaveTheme({ id: 'match', color: hex });
  markTheme();
}
var MATCH_SVG = '<svg class="match-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8L12 2zm7 10l.9 2.6 2.6.9-2.6.9L19 19l-.9-2.6-2.6-.9 2.6-.9L19 12zM6 15l.9 2.6 2.6.9-2.6.9L6 22l-.9-2.6-2.6-.9 2.6-.9L6 15z"/></svg>';
// ── BACKGROUND PICKER ─────────────────────────────────────────────────
var NONE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><line x1="6.5" y1="17.5" x2="17.5" y2="6.5"/></svg>';

function setBg(id) {
  try { localStorage.setItem('pysium_bg', JSON.stringify({ id: id })); } catch (e) {}
  applyBg();
  markBg();
}
function markBg() {
  var cur = loadBgPref().id;
  document.querySelectorAll('#bg-grid .bg-thumb').forEach(function(b) { b.classList.toggle('sel', b.dataset.id === cur); });
}
function renderBgGrid() {
  var grid = $('bg-grid');
  grid.innerHTML = '';
  function thumb(id, label, key) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'bg-thumb'; b.dataset.id = id;
    b.title = label; b.setAttribute('aria-label', label);
    if (key) b.setAttribute('data-i18n-title', key);      // keeps the tooltip translated
    b.addEventListener('click', function() { setBg(id); });
    grid.appendChild(b);
    return b;
  }
  function addImg(b, src, cors, alt) {
    var img = document.createElement('img');
    if (cors) img.crossOrigin = 'anonymous';
    img.alt = '';
    img.onerror = function() {
      if (alt) { var a = alt; alt = ''; img.src = a; } else b.remove();     // file isn't there, so don't offer it
    };
    img.src = src;
    b.appendChild(img);
  }
  BG_LIST.forEach(function(f) { addImg(thumb(f.id, f.name), f.url, true, f.alt); });
  var custom = '';
  try { custom = localStorage.getItem('pysium_bg_custom') || ''; } catch (e) {}
  if (custom) addImg(thumb('custom', t('bgUpload'), 'bgUpload'), custom, false);
  var none = thumb('none', t('bgNone'), 'bgNone');
  none.insertAdjacentHTML('afterbegin', NONE_SVG);
  grid.querySelectorAll('.bg-thumb').forEach(function(b) {
    var c = document.createElement('span');
    c.className = 'bg-check'; c.innerHTML = CHECK_SVG;
    b.appendChild(c);
  });
  markBg();
}
// shrink the picture so it fits in localStorage, and return it as a data URL
function imageToDataUrl(file, maxDim, quality) {
  return new Promise(function(resolve, reject) {
    var reader = new FileReader();
    reader.onerror = reject;
    reader.onload = function() {
      var img = new Image();
      img.onerror = reject;
      img.onload = function() {
        var k = Math.min(1, maxDim / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
function storeCustomBg(file) {
  return imageToDataUrl(file, 1920, 0.85).then(function(url) {
    try { localStorage.setItem('pysium_bg_custom', url); return; } catch (e) {}
    return imageToDataUrl(file, 1280, 0.7).then(function(small) { localStorage.setItem('pysium_bg_custom', small); });
  });
}
function initBgUpload() {
  $('bg-upload-btn').addEventListener('click', function() { $('bg-file').click(); });
  $('bg-file').addEventListener('change', function() {
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    storeCustomBg(f).then(function() { setBg('custom'); renderBgGrid(); }).catch(function() {
      var label = $('bg-upload-btn').querySelector('span');
      label.textContent = t('bgError');
      setTimeout(function() { label.textContent = t('bgUpload'); }, 2200);
    });
  });
}

// ── HIDE TOOLBARS ─────────────────────────────────────────────────────
function setImmersive(on) {
  document.body.classList.toggle('immersive', on);
  $('imm-handle').hidden = !on;
  closeSuggest(); setSettings(false);
}

// ── PAGE ZOOM (Alt + / Alt - / Alt 0) ─────────────────────────────────
var ZOOMS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
function applyZoom(tab) {
  if (!tab || !tab.iframe) return;
  var z = tab.zoom || 1, f = tab.iframe.style;
  if (z === 1) {
    f.width = '100%'; f.height = '100%'; f.transform = '';
    f.top = f.left = f.right = f.bottom = '0';
  } else {
    // scale the frame and make it bigger/smaller to match, so it still fills the window
    f.top = '0'; f.left = '0'; f.right = 'auto'; f.bottom = 'auto';
    f.width = (100 / z) + '%'; f.height = (100 / z) + '%';
    f.transform = 'scale(' + z + ')'; f.transformOrigin = '0 0';
  }
}
function zoomBy(dir) {
  var tab = getTab(activeTabId);
  if (!tab || !tab.url || !tab.iframe) return;
  var cur = tab.zoom || 1, idx = 0, best = 9;
  ZOOMS.forEach(function(z, i) { if (Math.abs(z - cur) < best) { best = Math.abs(z - cur); idx = i; } });
  if (dir === 0) idx = ZOOMS.indexOf(1);
  else idx = Math.max(0, Math.min(ZOOMS.length - 1, idx + dir));
  tab.zoom = ZOOMS[idx];
  applyZoom(tab);
  updateZoomBtn();
}
function updateZoomBtn() {
  var tab = getTab(activeTabId);
  var z = (tab && tab.url && tab.iframe) ? (tab.zoom || 1) : 1;
  var btn = $('zoom-btn');
  btn.hidden = z === 1;
  btn.textContent = Math.round(z * 100) + '%';
}

// ── BACKUP: export / import every Pysium setting ──────────────────────
function exportSettings() {
  var data = {};
  for (var i = 0; i < localStorage.length; i++) {
    var k = localStorage.key(i);
    if (k.indexOf('pysium_') === 0) data[k] = localStorage.getItem(k);
  }
  var blob = new Blob([JSON.stringify({ app: 'pysium', version: 1, data: data }, null, 1)], { type: 'application/json' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'pysium-settings.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function() { URL.revokeObjectURL(a.href); }, 2000);
}
function importSettings(file) {
  function fail() {
    var label = $('import-btn').querySelector('span');
    label.textContent = t('importError');
    setTimeout(function() { label.textContent = t('importSettings'); }, 2200);
  }
  var reader = new FileReader();
  reader.onerror = fail;
  reader.onload = function() {
    try {
      var j = JSON.parse(reader.result);
      if (!j || j.app !== 'pysium' || !j.data || typeof j.data !== 'object') throw new Error('not a Pysium backup');
      Object.keys(j.data).forEach(function(k) {
        if (k.indexOf('pysium_') === 0 && typeof j.data[k] === 'string') localStorage.setItem(k, j.data[k]);
      });
      location.reload();
    } catch (e) { fail(); }
  };
  reader.readAsText(file);
}
function initBackup() {
  $('export-btn').addEventListener('click', exportSettings);
  $('import-btn').addEventListener('click', function() { $('import-file').click(); });
  $('import-file').addEventListener('change', function() {
    var f = this.files && this.files[0];
    this.value = '';
    if (f) importSettings(f);
  });
}

// ── FIRST-RUN WELCOME ─────────────────────────────────────────────────
var wel = { timer: 0, swap: 0, code: '' };
function needsWelcome() {
  try { return localStorage.getItem('pysium_welcomed') !== '1'; } catch (e) { return false; }
}
// title and Continue button always show the same language
function setCycleText(code) {
  var cyc = $('wel-cycle'), btn = $('wel-continue');
  var meta = LANGS.filter(function(l) { return l.code === code; })[0] || {}, tr = I18N[code] || I18N.en;
  cyc.textContent = tr.pickLanguage;
  $('wel-continue-label').textContent = tr.continueBtn;
  [cyc, btn].forEach(function(el) {
    el.setAttribute('lang', code);
    el.setAttribute('dir', meta.rtl ? 'rtl' : 'ltr');
  });
}
// the title fades up and out and the next one fades up in; the button's words just fade (the button doesn't move)
function swapCycle(code, done) {
  var els = [$('wel-cycle'), $('wel-continue-label')];
  els.forEach(function(el) { el.classList.add('out'); });
  clearTimeout(wel.swap);
  wel.swap = setTimeout(function() {
    setCycleText(code);
    els.forEach(function(el) { el.classList.remove('out'); el.classList.add('in'); });
    void els[0].offsetWidth;
    els.forEach(function(el) { el.classList.remove('in'); });
    if (done) done();
  }, 450);
}
function startWelcome() {
  var box = $('welcome'), sel = $('wel-select');
  var order = LANGS.map(function(l) { return l.code; });      // English first, then the rest, then round again
  var idx = 0;

  var ph = document.createElement('option');
  ph.value = ''; ph.textContent = '—'; ph.disabled = true; ph.selected = true; ph.hidden = true;
  sel.appendChild(ph);
  LANGS.forEach(function(l) {
    var o = document.createElement('option');
    o.value = l.code; o.textContent = l.name;
    sel.appendChild(o);
  });

  setCycleText(order[0]);
  document.body.classList.add('welcoming');
  box.classList.add('open');
  box.setAttribute('aria-hidden', 'false');
  void box.offsetWidth;
  box.classList.add('show');

  function next() {
    idx = (idx + 1) % order.length;
    swapCycle(order[idx], function() { wel.timer = setTimeout(next, 450 + 2000); });
  }
  wel.timer = setTimeout(next, 2000);                          // English stays for 2 seconds first

  sel.addEventListener('change', function() { pickWelcomeLanguage(sel.value); });
  $('wel-continue').addEventListener('click', lockWelcomeLanguage);
  $('wel-go').addEventListener('click', finishWelcome);
}
// choosing in the dropdown stops the cycling and shows that language; Continue then locks it in
function pickWelcomeLanguage(code) {
  if (!code) return;
  clearTimeout(wel.timer);
  wel.code = code;
  applyLang(code, false);                                      // preview only, nothing is saved yet
  swapCycle(code, function() { $('wel-continue').disabled = false; });
}
function lockWelcomeLanguage() {
  if (!wel.code) return;
  applyLang(wel.code, true);                                   // saved from here on
  var s1 = $('wel-step1'), s2 = $('wel-step2');
  s1.classList.add('leaving');
  setTimeout(function() {
    s1.classList.add('wel-hidden'); s1.classList.remove('leaving');
    s2.classList.remove('wel-hidden'); s2.classList.add('entering');
    $('wel-go').focus();
  }, 450);
}
function finishWelcome() {
  try { localStorage.setItem('pysium_welcomed', '1'); } catch (e) {}
  var box = $('welcome');
  box.classList.remove('show');
  setTimeout(function() {
    box.classList.remove('open');
    box.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('welcoming');
  }, 520);
}

// ── QUICK JUMP (Ctrl+K) ───────────────────────────────────────────────
var PAL_ICON = {
  tab:    '<svg class="pal-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/></svg>',
  site:   '<svg class="pal-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/></svg>',
  search: '<svg class="pal-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>',
  action: '<svg class="pal-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>'
};
var pal = { items: [], idx: 0 };

function paletteActions() {
  return [
    { label: t('newTab'),        run: function() { createTab(); } },
    { label: t('tipHome'),       run: goHome },
    { label: t('shortcuts'),     run: function() { setPanel('shortcuts-panel', true); } },
    { label: t('settings'),      run: function() { setSettings(true); } },
    { label: t('tipOpenNew'),    run: openInNewTab },
    { label: t('openBlank'),     run: function() { if (!openCloaked(location.origin + location.pathname)) alert(t('allowPopups')); } },
    { label: t('immersive'),     run: function() { setImmersive(!document.body.classList.contains('immersive')); } },
    { label: t('tipFullscreen'), run: toggleFullscreen },
    { label: t('tipPanic'),      run: panic }
  ];
}
function paletteItems(q) {
  q = q.trim();
  var ql = q.toLowerCase(), out = [];
  var has = function(str) { return !ql || (str || '').toLowerCase().indexOf(ql) >= 0; };

  if (q) {
    out.push({ type: 'search', main: isSearchInput(q) ? t('paletteSearch', { q: q }) : q, run: function() { navigateTo(q); } });
  }
  tabs.forEach(function(tab) {
    if (!has(tab.title) && !has(tab.url)) return;
    if (!tab.url && q) return;
    out.push({ type: 'tab', main: tab.title || t('newTab'), sub: tab.url ? stripUrl(tab.url) : '', run: function() { switchTab(tab.id); } });
  });
  allShortcuts().forEach(function(sc) {
    if (q && has(sc[0])) out.push({ type: 'site', main: sc[0], sub: stripUrl(sc[1]), run: function() { navigateTo(sc[1]); } });
  });
  (q ? localItems(q) : recentItems().slice(0, 3)).filter(function(it) { return it.type === 'page'; }).slice(0, 4).forEach(function(it) {
    out.push({ type: 'site', main: it.main, sub: it.sub, run: function() { navigateTo(it.value); } });
  });
  paletteActions().forEach(function(a) { if (has(a.label)) out.push({ type: 'action', main: a.label, run: a.run }); });
  return out.slice(0, 10);
}
function renderPalette() {
  var list = $('palette-list');
  list.innerHTML = '';
  pal.items.forEach(function(it, i) {
    var row = document.createElement('div');
    row.className = 'pal-item' + (i === pal.idx ? ' sel' : '');
    row.setAttribute('role', 'option');
    row.innerHTML = PAL_ICON[it.type];
    var main = document.createElement('span');
    main.className = 'pal-main'; main.textContent = it.main;
    row.appendChild(main);
    if (it.sub) {
      var sub = document.createElement('span');
      sub.className = 'pal-sub'; sub.textContent = it.sub;
      row.appendChild(sub);
    }
    row.addEventListener('mousemove', function() { if (pal.idx !== i) { pal.idx = i; markPalette(); } });
    row.addEventListener('click', function() { runPalette(it); });
    list.appendChild(row);
  });
}
function markPalette() {
  document.querySelectorAll('#palette-list .pal-item').forEach(function(el, i) { el.classList.toggle('sel', i === pal.idx); });
  var sel = document.querySelector('#palette-list .pal-item.sel');
  if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
}
function updatePalette() {
  pal.items = paletteItems($('palette-input').value);
  pal.idx = 0;
  renderPalette();
}
function runPalette(it) { closePalette(); it.run(); }
function openPalette() {
  closeSuggest(); setSettings(false);
  $('palette').classList.add('open');
  $('palette').setAttribute('aria-hidden', 'false');
  $('palette-input').value = '';
  updatePalette();
  $('palette-input').focus();
}
function closePalette() {
  $('palette').classList.remove('open');
  $('palette').setAttribute('aria-hidden', 'true');
}
function initPalette() {
  var inp = $('palette-input');
  $('kbd-hint').textContent = /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘ K' : 'Ctrl K';
  $('palette-btn').addEventListener('click', openPalette);
  $('palette-backdrop').addEventListener('mousedown', closePalette);
  inp.addEventListener('input', updatePalette);
  inp.addEventListener('keydown', function(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      var n = pal.items.length;
      if (!n) return;
      pal.idx = e.key === 'ArrowDown' ? (pal.idx + 1) % n : (pal.idx - 1 + n) % n;
      markPalette();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (pal.items[pal.idx]) runPalette(pal.items[pal.idx]);
    } else if (e.key === 'Escape') {
      e.preventDefault(); closePalette();
    }
  });
  document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      if (document.body.classList.contains('welcoming')) return;
      e.preventDefault();
      if ($('palette').classList.contains('open')) closePalette(); else openPalette();
    }
  });
}

function renderThemes() {
  var grid = $('theme-grid'), cur = pysiumLoadTheme();
  PYSIUM_THEMES.forEach(function(th) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'swatch';
    b.style.setProperty('--c', th.color);
    b.dataset.color = th.color;
    b.setAttribute('aria-label', th.color);
    b.innerHTML = CHECK_SVG;
    b.addEventListener('click', function() { chooseTheme({ id: th.id, color: th.color }); });
    grid.appendChild(b);
  });
  // pick any color; the rest of the palette is worked out from it
  var lab = document.createElement('label');
  lab.className = 'swatch custom';
  lab.setAttribute('data-i18n-title', 'themeCustom');
  lab.innerHTML = CHECK_SVG;
  var inp = document.createElement('input');
  inp.type = 'color';
  inp.value = cur.id === 'custom' ? cur.color : '#3b82f6';
  inp.addEventListener('input', function() { pysiumApplyTheme(inp.value); lab.style.setProperty('--c', inp.value); });  // live preview
  inp.addEventListener('change', function() { chooseTheme({ id: 'custom', color: inp.value }); });
  lab.appendChild(inp);
  grid.appendChild(lab);
  // take the theme color from the background picture, and keep following it when the picture changes
  var match = document.createElement('button');
  match.type = 'button'; match.className = 'swatch match';
  match.setAttribute('data-i18n-title', 'themeMatch');
  match.innerHTML = CHECK_SVG + MATCH_SVG;
  match.addEventListener('click', function() {
    var hex = bgDominantColor();
    if (hex) chooseTheme({ id: 'match', color: hex });
  });
  grid.appendChild(match);
  markTheme();
}

// ── SIDE PANELS ───────────────────────────────────────────────────────
function setPanel(id, open) {
  if (id === 'shortcuts-panel' && !open) $('sc-form').hidden = true;
  var el = $(id);
  el.classList.toggle('open', open);
  el.setAttribute('aria-hidden', open ? 'false' : 'true');
}
function togglePanel(id) { setPanel(id, !$(id).classList.contains('open')); }

var SC_KEY = 'pysium_shortcuts';
var PLUS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
function loadCustomShortcuts() {
  try {
    var a = JSON.parse(localStorage.getItem(SC_KEY) || '[]');
    return Array.isArray(a) ? a.filter(function(x) { return Array.isArray(x) && typeof x[0] === 'string' && isURL(x[1]); }) : [];
  } catch (e) { return []; }
}
function saveCustomShortcuts(list) { try { localStorage.setItem(SC_KEY, JSON.stringify(list)); } catch (e) {} }
function allShortcuts() { return SHORTCUTS.concat(loadCustomShortcuts()); }
function letterColor(name) {
  var h = 0;
  for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return 'hsl(' + h + ',55%,45%)';
}

function renderShortcuts() {
  var grid = $('shortcut-grid');
  grid.innerHTML = '';
  function go(url) { setPanel('shortcuts-panel', false); navigateTo(url); }

  SHORTCUTS.forEach(function(s) {
    var a = document.createElement('a');
    a.className = 'shortcut'; a.href = '#'; a.dataset.url = s[1];
    var img = document.createElement('img');
    img.crossOrigin = 'anonymous';       // needed because this page is cross-origin isolated
    img.alt = '';
    img.onerror = function() { img.style.visibility = 'hidden'; };
    img.src = iconUrl(s[2]);
    var label = document.createElement('span');
    label.textContent = s[0];
    a.append(img, label);
    a.addEventListener('click', function(e) { e.preventDefault(); go(s[1]); });
    grid.appendChild(a);
  });

  // the ones you added yourself (a colored letter stands in for the icon)
  loadCustomShortcuts().forEach(function(s, i) {
    var a = document.createElement('a');
    a.className = 'shortcut custom'; a.href = '#'; a.dataset.url = s[1];
    var letter = document.createElement('div');
    letter.className = 'sc-letter';
    letter.style.background = letterColor(s[0]);
    letter.textContent = (s[0].trim().charAt(0) || '?').toUpperCase();
    var label = document.createElement('span');
    label.textContent = s[0];
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'sc-x';
    x.title = t('tipRemove'); x.setAttribute('aria-label', t('tipRemove'));
    x.innerHTML = SG_X;
    x.addEventListener('click', function(e) {
      e.preventDefault(); e.stopPropagation();
      var list = loadCustomShortcuts();
      list.splice(i, 1);
      saveCustomShortcuts(list);
      renderShortcuts();
    });
    a.append(letter, label, x);
    a.addEventListener('click', function(e) { e.preventDefault(); go(s[1]); });
    grid.appendChild(a);
  });

  var add = document.createElement('a');
  add.className = 'shortcut add'; add.href = '#';
  add.insertAdjacentHTML('afterbegin', PLUS_SVG);
  var addLabel = document.createElement('span');
  addLabel.setAttribute('data-i18n', 'addShortcut');
  addLabel.textContent = t('addShortcut');
  add.appendChild(addLabel);
  add.addEventListener('click', function(e) {
    e.preventDefault();
    var form = $('sc-form');
    form.hidden = !form.hidden;
    if (!form.hidden) { $('sc-name').focus(); form.scrollIntoView({ block: 'nearest' }); }
  });
  grid.appendChild(add);
}
function flagBad(el) {
  el.classList.add('bad');
  setTimeout(function() { el.classList.remove('bad'); }, 700);
  el.focus();
}
function saveShortcut() {
  var nameEl = $('sc-name'), urlEl = $('sc-url');
  var raw = urlEl.value.trim();
  if (!raw) { flagBad(urlEl); return; }
  var url = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : 'https://' + raw;
  var host = hostOf(url);
  // Chrome happily "parses" https://not a url, so check by hand: no spaces, and the host needs a dot (or be localhost)
  if (/\s/.test(raw) || !isURL(url) || !host || (host.indexOf('.') < 0 && host !== 'localhost')) { flagBad(urlEl); return; }
  var list = loadCustomShortcuts();
  if (list.length >= 30) return;
  list.push([nameEl.value.trim() || hostOf(url) || url, url]);
  saveCustomShortcuts(list);
  nameEl.value = ''; urlEl.value = '';
  $('sc-form').hidden = true;
  renderShortcuts();
}
function initShortcutForm() {
  $('sc-save').addEventListener('click', saveShortcut);
  [$('sc-name'), $('sc-url')].forEach(function(el) {
    el.addEventListener('keydown', function(e) { if (e.key === 'Enter') { e.preventDefault(); saveShortcut(); } });
  });
}

// ── LANGUAGE ──────────────────────────────────────────────────────────
function t(key, vars) {
  var table = I18N[LANG] || I18N.en;
  var str = table[key] != null ? table[key] : (I18N.en[key] != null ? I18N.en[key] : key);
  if (vars) Object.keys(vars).forEach(function(k) { str = str.replace('{' + k + '}', vars[k]); });
  return str;
}
function detectLang() {
  var saved = localStorage.getItem('pysium_lang');
  if (saved && I18N[saved]) return saved;
  var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || 'en'];
  for (var i = 0; i < list.length; i++) {
    var c = (list[i] || '').split('-')[0].toLowerCase();
    c = { iw: 'he', tl: 'fil' }[c] || c;
    if (I18N[c]) return c;
  }
  return 'en';
}
function applyLang(code, persist) {
  if (!I18N[code]) code = 'en';
  LANG = code;
  if (persist) { try { localStorage.setItem('pysium_lang', code); } catch (e) {} }

  var meta = LANGS.filter(function(l) { return l.code === code; })[0] || {};
  document.documentElement.lang = code;
  document.documentElement.dir  = meta.rtl ? 'rtl' : 'ltr';

  document.querySelectorAll('[data-i18n]').forEach(function(el) { el.textContent = t(el.getAttribute('data-i18n')); });
  document.querySelectorAll('[data-i18n-ph]').forEach(function(el) { el.placeholder = t(el.getAttribute('data-i18n-ph')); });
  document.querySelectorAll('[data-i18n-title]').forEach(function(el) {
    var txt = t(el.getAttribute('data-i18n-title'));
    el.title = txt; el.setAttribute('aria-label', txt);
  });
  $('lang-select').setAttribute('aria-label', t('secLanguage'));
  $('lang-select').value = code;

  renderTabs();
  refreshStats();
}
function renderLangSelect() {
  var sel = $('lang-select');
  LANGS.forEach(function(l) {
    var o = document.createElement('option');
    o.value = l.code; o.textContent = l.name;
    sel.appendChild(o);
  });
  sel.value = LANG;
  sel.addEventListener('change', function() { applyLang(sel.value, true); });
}

// ── DEVICE STATS ──────────────────────────────────────────────────────
var batRef   = null;

function setStat(id, val, sub) {
  var el = $(id);
  if (!el) return;
  el.hidden = false;
  el.querySelector('.stat-val').textContent = val;
  el.querySelector('.stat-sub').textContent = sub;
}
function fmtDur(s) {
  if (!isFinite(s) || s <= 0) return '';
  var h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? h + t('unitH') + ' ' + m + t('unitM') : m + t('unitM');
}

function updateBattery() {
  if (!batRef) return;
  var pct  = Math.round(batRef.level * 100);
  var left = fmtDur(batRef.charging ? batRef.chargingTime : batRef.dischargingTime);
  var base = batRef.charging ? t('battCharging') : (pct <= 20 ? t('battLow') : t('battery'));
  var more = left ? t(batRef.charging ? 'toFull' : 'left', { t: left }) : '';
  $('st-battery').hidden = false;
  $('batt-pct').textContent    = pct + '%';
  $('batt-status').textContent = base + (more ? ' · ' + more : '');
  var fill = $('batt-fill');
  if (fill) {
    fill.setAttribute('width', (batRef.level * 31).toFixed(1));
    fill.style.fill = pct <= 20 ? '#f87171' : pct <= 50 ? '#fbbf24' : '';   // default comes from the theme accent
  }
}
function initBattery() {
  if (!navigator.getBattery) return;
  navigator.getBattery().then(function(bat) {
    batRef = bat;
    updateBattery();
    ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange'].forEach(function(ev) {
      bat.addEventListener(ev, updateBattery);
    });
  }).catch(function() {});
}

function updateClock() {
  var tz = '', time;
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  try { time = new Date().toLocaleTimeString(LANG, { hour: 'numeric', minute: '2-digit' }); }
  catch (e) { time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  setStat('st-time', time, tz.replace(/_/g, ' ') || t('statLocalTime'));
}
function refreshStats() {
  updateBattery(); updateClock();
}

function initStats() {
  initBattery();
  updateClock();
  setInterval(updateClock, 15000);
}

// ── SPLASH SCREEN ─────────────────────────────────────────────────────
function hideSplash() {
  document.body.classList.add('ready');        // starts the home wordmark animation
  if (needsWelcome()) startWelcome();
  var splash = $('splash');
  if (!splash) return;
  splash.classList.add('splash-out');
  setTimeout(function() { splash.remove(); }, 600);
}
// stay up for at least the intro, and until the proxy is ready (but never longer than 4.5s)
function finishSplash() {
  Promise.race([ensureTransport(), new Promise(function(r) { setTimeout(r, 4500); })]).then(function() {
    setTimeout(hideSplash, Math.max(0, 1900 - (Date.now() - splashStart)));
  });
}

// ── WIRE UP ───────────────────────────────────────────────────────────
$('home-btn').addEventListener('click', goHome);
$('back-btn').addEventListener('click', goBack);
$('forward-btn').addEventListener('click', goForward);
$('reload-btn').addEventListener('click', reloadTab);

// address bar + home search, both with autofill
attachSuggest($('address-bar'), $('address-bar-wrap'), function(v) { navigateTo(v); }, true);
attachSuggest($('sj-address'), $('search-wrap'), function(v) {
  v = (v || '').trim();
  if (v) { navigateTo(v); $('sj-address').value = ''; }
});

// the magnifier on the home search bar searches whatever is typed
$('search-go').addEventListener('click', function() {
  var inp = $('sj-address'), v = inp.value.trim();
  if (!v) { inp.focus(); return; }
  closeSuggest();
  navigateTo(v);
  inp.value = '';
});

$('new-tab-btn').addEventListener('click', function() { createTab(); });
$('newtab-btn').addEventListener('click', openInNewTab);

var fsBtn = $('fullscreen-btn');
fsBtn.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', function() {
  var d = document.fullscreenElement ? ICON_FS_EXIT : ICON_FS;
  fsBtn.innerHTML = '<svg viewBox="0 -960 960 960" fill="currentColor"><path d="' + d + '"/></svg>';
});

$('panic-btn').addEventListener('click', panic);
$('immersive-btn').addEventListener('click', function() { setImmersive(true); });
$('imm-handle').addEventListener('click', function() { setImmersive(false); });
$('zoom-btn').addEventListener('click', function() { zoomBy(0); });
document.addEventListener('keydown', function(e) {
  if (e.altKey && e.key.toLowerCase() === 'x') panic();
  if (e.altKey && !e.ctrlKey && !e.metaKey && !document.body.classList.contains('welcoming')) {
    if (e.code === 'KeyF')                                       { e.preventDefault(); setImmersive(!document.body.classList.contains('immersive')); }
    else if (e.code === 'Equal' || e.code === 'NumpadAdd')       { e.preventDefault(); zoomBy(1); }
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract')  { e.preventDefault(); zoomBy(-1); }
    else if (e.code === 'Digit0' || e.code === 'Numpad0')        { e.preventDefault(); zoomBy(0); }
  }
  if (e.key === 'Escape') { setSettings(false); setPanel('shortcuts-panel', false); }
});

// settings popup (top right) + shortcuts panel (left)
$('settings-btn').addEventListener('click', function() { setSettings(!$('settings-popup').classList.contains('open')); });
$('settings-close').addEventListener('click', function() { setSettings(false); });
document.addEventListener('pointerdown', function(e) {
  if (!$('settings-popup').classList.contains('open')) return;
  if ($('settings-popup').contains(e.target) || $('settings-btn').contains(e.target)) return;
  setSettings(false);
});
$('shortcuts-btn').addEventListener('click', function() { togglePanel('shortcuts-panel'); });
$('shortcuts-close').addEventListener('click', function() { setPanel('shortcuts-panel', false); });

// about:blank cloak of Pysium itself
$('ab-cloak-btn').addEventListener('click', function() {
  if (!openCloaked(location.origin + location.pathname)) alert(t('allowPopups'));
});

$('clear-history-btn').addEventListener('click', function() {
  hist = { pages: {}, searches: {} };
  try { localStorage.removeItem(HIST_KEY); } catch (e) {}
  sgCache = {};
  var label = this.querySelector('span');
  label.textContent = t('cleared');
  setTimeout(function() { label.textContent = t('clearHistory'); }, 1400);
});

// settings save as you change them
['cloak-toggle', 'cloak-auto-toggle', 'cloak-title', 'cloak-favicon-url', 'panic-url-input', 'engine-select', 'suggest-toggle'].forEach(function(id) {
  var el = $(id);
  el.addEventListener('change', autosaveSettings);
  if (el.tagName === 'INPUT' && el.type === 'text') el.addEventListener('input', autosaveSettings);
});

// ── INIT ──────────────────────────────────────────────────────────────
splitLetters($('wordmark'));
splitLetters($('splash-name'));
applyBg();
LANG = detectLang();
renderLangSelect();
renderThemes();
renderBgGrid();
applyLang(LANG, false);
renderShortcuts();
renderPresets();
loadSettingsUI();
initStats();
initBgUpload();
initBackup();
initShortcutForm();
initPalette();
finishSplash();

createTab();
updateNavBtns();
autoCloak();
