/* Deterministic RNG + small math helpers */
window.AOH = window.AOH || {};

AOH.RNG = function (seed) {
  let s = (seed >>> 0) || 1;
  const self = {
    seed: s,
    next() { s |= 0; s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296; },
    range(a, b) { return a + self.next() * (b - a); },
    int(a, b) { return Math.floor(a + self.next() * (b - a + 1)); },
    chance(p) { return self.next() < p; },
    pick(arr) { return arr[Math.floor(self.next() * arr.length)]; },
    weighted(arr, wf) {
      let tot = 0; for (const a of arr) tot += wf(a);
      let r = self.next() * tot;
      for (const a of arr) { r -= wf(a); if (r <= 0) return a; }
      return arr[arr.length - 1];
    },
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(self.next() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    },
    gauss(mu, sd) {
      const u = Math.max(1e-9, self.next()), v = self.next();
      return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
  };
  return self;
};

AOH.util = {
  clamp: (v, a, b) => v < a ? a : v > b ? b : v,
  lerp: (a, b, t) => a + (b - a) * t,
  smooth: t => t * t * (3 - 2 * t),
  fmt(n) {
    n = Math.round(n);
    if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (Math.abs(n) >= 1e4) return (n / 1e3).toFixed(1) + 'K';
    return n.toLocaleString('tr-TR');
  },
  fmtShort(n) {
    n = Math.round(n);
    if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return '' + n;
  },
  year(y) { return y < 0 ? Math.abs(y) + ' MÖ' : y + ''; },
  esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  },
  rgbToHex(r, g, b) {
    const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + c(r) + c(g) + c(b);
  },
  shade(hex, amt) {
    const [r, g, b] = AOH.util.hexToRgb(hex);
    return amt >= 0
      ? AOH.util.rgbToHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt)
      : AOH.util.rgbToHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
  },
  lum(hex) { const [r, g, b] = AOH.util.hexToRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; },
  hsl(h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return AOH.util.rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }
};
