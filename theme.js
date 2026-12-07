// Pysium themes: give it one color and it works out the rest of the palette
// (darker surfaces, lighter accent and text). Loaded in <head> so there's no flash.
(function () {
  var THEMES = [
    { id: 'ocean',    color: '#3b82f6' },
    { id: 'indigo',   color: '#6366f1' },
    { id: 'violet',   color: '#8b5cf6' },
    { id: 'pink',     color: '#ec4899' },
    { id: 'crimson',  color: '#ef4444' },
    { id: 'orange',   color: '#f97316' },
    { id: 'amber',    color: '#f59e0b' },
    { id: 'green',    color: '#22c55e' },
    { id: 'teal',     color: '#14b8a6' },
    { id: 'cyan',     color: '#06b6d4' },
    { id: 'slate',    color: '#64748b' },
    { id: 'graphite', color: '#737373' }
  ];

  function hexToHsl(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex);
    if (!m) return null;
    var n = parseInt(m[1], 16);
    var r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    var l = (max + min) / 2, h = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      if (max === r)      h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else                h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return { h: h, s: s, l: l };
  }
  function hsl(h, s, l, a) {
    var c = Math.round(h) + ',' + (s * 100).toFixed(1) + '%,' + (l * 100).toFixed(1) + '%';
    return a == null ? 'hsl(' + c + ')' : 'hsla(' + c + ',' + a + ')';
  }

  function palette(hex) {
    var c  = hexToHsl(hex) || hexToHsl(THEMES[0].color);
    var h  = c.h;
    var S  = Math.min(c.s, 0.62);          // surfaces stay muted however loud the pick is
    var ss = S * 0.92;
    var as = c.s < 0.08 ? c.s : Math.max(c.s, 0.45);   // accent keeps some color unless the pick is gray
    as = Math.min(as, 0.95);
    var tint = Math.min(c.s, 1);
    return {
      '--bg':        hsl(h, ss, 0.075),
      '--bar':       hsl(h, ss, 0.12),
      '--bar-2':     hsl(h, ss, 0.155),
      '--panel':     hsl(h, ss, 0.06),       // popups and panels sit darker than what's behind them
      '--pop':       hsl(h, ss, 0.055),
      '--field':     hsl(h, ss, 0.105),
      '--field-hi':  hsl(h, ss, 0.135),
      '--tab-on':    hsl(h, ss, 0.23),
      '--slider-off':hsl(h, ss * 0.9, 0.22),
      '--fill':      hsl(h, tint, 0.74, 0.10),
      '--fill-hi':   hsl(h, tint, 0.74, 0.18),
      '--rule':      hsl(h, tint, 0.74, 0.12),
      '--accent':    hsl(h, as, 0.68),
      '--text':      hsl(h, S * 0.9, 0.94),
      '--muted':     hsl(h, S * 0.5, 0.65),
      '--home-surface':    hsl(h, ss, 0.07, 0.92),
      '--home-surface-hi': hsl(h, ss, 0.2, 0.95),
      '--scrim-a':   hsl(h, Math.min(ss * 1.1, 0.6), 0.05, 0.38),
      '--scrim-b':   hsl(h, Math.min(ss * 1.1, 0.6), 0.05, 0.55),
      '--home-fallback': hsl(h, ss, 0.16)
    };
  }

  function applyTheme(hex) {
    var p = palette(hex), st = document.documentElement.style;
    Object.keys(p).forEach(function (k) { st.setProperty(k, p[k]); });
  }
  function loadTheme() {
    try {
      var t = JSON.parse(localStorage.getItem('pysium_theme'));
      if (t && /^#[0-9a-f]{6}$/i.test(t.color)) return t;
    } catch (e) {}
    return { id: 'ocean', color: THEMES[0].color };
  }
  function saveTheme(t) {
    try { localStorage.setItem('pysium_theme', JSON.stringify(t)); } catch (e) {}
  }

  window.PYSIUM_THEMES = THEMES;
  window.pysiumApplyTheme = applyTheme;
  window.pysiumLoadTheme  = loadTheme;
  window.pysiumSaveTheme  = saveTheme;
  window.pysiumHexLightness = function (hex) { var c = hexToHsl(hex); return c ? c.l : 0.5; };

  applyTheme(loadTheme().color);
})();
