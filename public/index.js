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
  ['WeChat',       'https://web.wechat.com',          'wechat'],
  ['GitHub',       'https://github.com',              'github'],
  ['Claude',       'https://claude.ai',               'claude'],
  ['CoolMathGames','https://www.coolmathgames.com',   'coolmathgames'],
  ['Temu',         'https://www.temu.com',            'temu'],
  ['Amazon',       'https://www.amazon.com',          'amazon'],
  ['Gemini',       'https://gemini.google.com',       'gemini']
];

// cloak presets: tab title + icon
var PRESETS = [
  { name: 'Google Drive', title: 'Google Drive',  icon: 'drive' },
  { name: 'Canvas',       title: 'Canvas',        icon: 'canvas' },
  { name: 'Classroom',    title: 'Classroom',     icon: 'classroom' },
  { name: 'Google Docs',  title: 'Google Docs',   icon: 'docs' },
  { name: 'Slides',       title: 'Slides',        icon: 'slides' }
];

function $(id) { return document.getElementById(id); }

// fullscreen button icons (Material Symbols)
var ICON_FS      = 'M120-120v-193h60v133h133v60H120Zm527 0v-60h133v-133h60v193H647ZM120-647v-193h193v60H180v133h-60Zm660 0v-133H647v-60h193v193h-60Z';
var ICON_FS_EXIT = 'M253-120v-133H120v-60h193v193h-60Zm394 0v-193h193v60H707v133h-60ZM120-647v-60h133v-133h60v193H120Zm527 0v-193h60v133h133v60H647Z';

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
    // mousedown (not click) so the input keeps focus
    row.addEventListener('mousedown', function(e) { e.preventDefault(); pick(it); });
    sg.box.appendChild(row);
  });
  positionSuggest();
  sg.box.classList.add('open');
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
      $('cloak-favicon-url').value = iconUrl(p.icon);
      $('cloak-toggle').checked    = true;
      autosaveSettings();
    });
    row.appendChild(b);
  });
}

// ── SIDE PANELS ───────────────────────────────────────────────────────
function setPanel(id, open) {
  var el = $(id);
  el.classList.toggle('open', open);
  el.setAttribute('aria-hidden', open ? 'false' : 'true');
}
function togglePanel(id) { setPanel(id, !$(id).classList.contains('open')); }

function renderShortcuts() {
  var grid = $('shortcut-grid');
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
    a.addEventListener('click', function(e) {
      e.preventDefault();
      setPanel('shortcuts-panel', false);
      navigateTo(s[1]);
    });
    grid.appendChild(a);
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
    var c = (list[i] || '').slice(0, 2).toLowerCase();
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
var lastPing;                       // undefined = not measured yet, null = failed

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
    fill.setAttribute('fill', pct <= 20 ? '#f87171' : pct <= 50 ? '#fbbf24' : '#6aa3ff');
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

function updateNet() {
  var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!navigator.onLine) { setStat('st-net', t('statOffline'), t('statNetwork')); return; }
  if (c && (c.downlink || c.effectiveType)) {
    var bits = [];
    if (c.effectiveType) bits.push(c.effectiveType.toUpperCase());
    if (c.rtt) bits.push(c.rtt + ' ms');
    setStat('st-net', c.downlink ? c.downlink + ' Mbps' : t('statOnline'), bits.join(' · ') || t('statNetwork'));
  } else {
    setStat('st-net', t('statOnline'), t('statNetwork'));
  }
}
function renderPing() {
  if (lastPing === undefined) return;
  setStat('st-ping', lastPing === null ? '—' : lastPing + ' ms', t('statPing'));
}
function measurePing() {
  var t0 = performance.now();
  fetch('/config.js?p=' + Date.now(), { cache: 'no-store' })
    .then(function() { lastPing = Math.round(performance.now() - t0); renderPing(); })
    .catch(function() { lastPing = null; renderPing(); });
}
function updateClock() {
  var tz = '', time;
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  try { time = new Date().toLocaleTimeString(LANG, { hour: 'numeric', minute: '2-digit' }); }
  catch (e) { time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  setStat('st-time', time, tz.replace(/_/g, ' ') || t('statLocalTime'));
}
function refreshStats() {
  updateBattery(); updateNet(); renderPing(); updateClock();
}

function initStats() {
  initBattery();
  updateNet();
  var c = navigator.connection;
  if (c && c.addEventListener) c.addEventListener('change', updateNet);
  window.addEventListener('online', updateNet);
  window.addEventListener('offline', updateNet);

  measurePing();
  setInterval(measurePing, 10000);

  updateClock();
  setInterval(updateClock, 15000);
}

// ── SPLASH SCREEN ─────────────────────────────────────────────────────
function hideSplash() {
  var splash = $('splash');
  if (!splash) return;
  splash.classList.add('splash-out');
  setTimeout(function() { splash.remove(); }, 500);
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

$('new-tab-btn').addEventListener('click', function() { createTab(); });
$('newtab-btn').addEventListener('click', openInNewTab);

var fsBtn = $('fullscreen-btn');
fsBtn.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', function() {
  var d = document.fullscreenElement ? ICON_FS_EXIT : ICON_FS;
  fsBtn.innerHTML = '<svg viewBox="0 -960 960 960" fill="currentColor"><path d="' + d + '"/></svg>';
});

$('panic-btn').addEventListener('click', panic);
document.addEventListener('keydown', function(e) {
  if (e.altKey && e.key.toLowerCase() === 'x') panic();
  if (e.key === 'Escape') { setPanel('settings-panel', false); setPanel('shortcuts-panel', false); }
});

// side panels
$('settings-btn').addEventListener('click', function() { togglePanel('settings-panel'); });
$('settings-close').addEventListener('click', function() { setPanel('settings-panel', false); });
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
  var b = this, old = b.textContent;
  b.textContent = 'Cleared';
  setTimeout(function() { b.textContent = old; }, 1400);
});

// settings save as you change them
['cloak-toggle', 'cloak-auto-toggle', 'cloak-title', 'cloak-favicon-url', 'panic-url-input', 'engine-select', 'suggest-toggle'].forEach(function(id) {
  var el = $(id);
  el.addEventListener('change', autosaveSettings);
  if (el.tagName === 'INPUT' && el.type === 'text') el.addEventListener('input', autosaveSettings);
});

// ── INIT ──────────────────────────────────────────────────────────────
LANG = detectLang();
renderLangSelect();
applyLang(LANG, false);
renderShortcuts();
renderPresets();
loadSettingsUI();
initStats();
setTimeout(hideSplash, 1400);

createTab();
updateNavBtns();
autoCloak();
