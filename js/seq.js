/* MooBoard scroll sequences: rendered frames scrubbed by scroll position.
   renders/manifest.json lists each sequence; frames come in two sizes (960 px for phones, full for everything else)
   plus a tiny poster. A section fetches nothing until it is near the viewport; the hero sequence (right under the fold)
   fetches every 8th frame once the page has loaded and fills the gaps once the visitor scrolls, taps or types.
   Frames stay as <img> elements (the browser keeps the decoded bitmaps it needs); the frames about to be shown are
   decoded ahead with img.decode() so a scrub never waits on a decode. */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }
  function dpr() { return Math.min(devicePixelRatio || 1, 2); }
  var PAR = 6;

  var loaded = new Promise(function (res) { if (document.readyState === 'complete') res(); else addEventListener('load', res); });
  // the visitor has settled in: first scroll, wheel, touch, key or pointer + no timer, so a visit that never moves
  // never pays for the rest of the frames (about 1.1 MB)
  var settled = new Promise(function (res) {
    var evs = ['scroll', 'wheel', 'touchstart', 'keydown', 'pointerdown'];
    var done = function () { res(); evs.forEach(function (e) { removeEventListener(e, done); }); };
    evs.forEach(function (e) { addEventListener(e, done, { passive: true }); });
  });

  function Seq(section, spec) {
    this.section = section; this.spec = spec; this.n = spec.frames;
    this.cv = $('.seq-canvas', section); this.ctx = this.cv.getContext('2d');
    // imgs holds the image drawn for each frame, reqs each frame's request at the current tier
    // one bank of frames per frame color; imgs and ok are the bank on screen
    this.banks = {}; this.shown = spec.dir; this.want = 0; this.poster = null;
    var b = this.bank(spec.dir); this.imgs = b.imgs; this.ok = b.ok;
    this.tier = this.pickTier();
  }
  Seq.prototype.bank = function (dir) {
    return this.banks[dir] || (this.banks[dir] = { imgs: new Array(this.n), ok: new Uint8Array(this.n), reqs: new Array(this.n) });
  };
  // a color shows once its coarse scrub (every 8th frame) is in, so two colors never mix on screen
  Seq.prototype.ready = function (dir) {
    var b = this.banks[dir];
    if (!b) return false;
    for (var i = 0; i < this.n; i += 8) if (!b.ok[i]) return false;
    return true;
  };
  Seq.prototype.show = function (dir) {
    var b = this.bank(dir);
    this.shown = dir; this.imgs = b.imgs; this.ok = b.ok; this.drawn = -1; this.warmed = -1;
    this.draw(); this.warm();
  };
  // Which frame size to fetch, looked at again when the window grows (never stepped down): the full size unless this is
  // a phone or small tablet whose canvas would draw the frame at no more than ~1.4x the 960 px rendition (a 390 px
  // phone at dpr 2 draws it 1209 px wide).
  Seq.prototype.pickTier = function () {
    var s = this.spec, sizes = s.sizes, full = s.width;
    if (!sizes || sizes.length < 2 || innerWidth > 820) return full;
    var d = dpr(), cw = innerWidth * d, ch = innerHeight * d, portrait = cw / ch <= 1, pf = s.portrait;
    var need = portrait ? (pf ? cw / Math.min(pf.from.w, (pf.to || pf.from).w) : cw * 1.55) : Math.max(cw, ch * 16 / 9);
    var pick = full;
    sizes.slice().sort(function (a, b) { return a - b; }).some(function (z) { if (z >= need * .72) { pick = z; return true; } return false; });
    return pick;
  };
  Seq.prototype.url = function (i) {
    var s = this.spec;
    return 'renders/' + s.dir + (this.tier < s.width ? '/' + this.tier : '') + '/' + pad(i + 1, s.pad || 4) + '.' + (s.ext || 'webp');
  };
  Seq.prototype.load = function (i) {
    var self = this, dir = this.spec.dir, b = this.bank(dir), u = this.url(i);
    if (b.reqs[i]) return b.reqs[i].p;
    var img = new Image(); img.decoding = 'async';
    img.p = new Promise(function (res) {
      img.onload = function () {
        // a late frame from before the window grew never replaces its bigger copy
        if (b.ok[i] && b.imgs[i].naturalWidth > img.naturalWidth) return res(true);
        b.imgs[i] = img; b.ok[i] = 1; res(true);
        // a color still loading takes over once its coarse scrub is in
        if (dir !== self.shown) { if (dir === self.spec.dir && self.ready(dir)) self.show(dir); return; }
        var on = self.drawn;
        // repainted when it beats what is on screen: the poster, a frame further from the wanted one or its smaller copy
        if (!(on >= 0) || on === i || Math.abs(i - self.want) < Math.abs(on - self.want)) { self.drawn = -1; self.draw(); self.warm(); }
      };
      img.onerror = function () {
        // a frame that failed twice is let go, so a later pass asks for it again
        if (img.retried) { if (b.reqs[i] === img) b.reqs[i] = null; return res(false); }
        img.retried = true; setTimeout(function () { img.src = u + '?r=1'; }, 400);
      };
    });
    img.src = u; b.reqs[i] = img;
    return img.p;
  };
  // another frame color: the same turn from its own folder + the shown frames stay until their copies land
  Seq.prototype.recolor = function (dir) {
    if (!dir || dir === this.spec.dir) return;
    this.spec = Object.assign({}, this.spec, { dir: dir });
    if (this.ready(dir)) this.show(dir);
    this.load(this.want);
    if (this.pump) { this.at = 0; this.pump(); }
  };
  // the poster: the first frame at 480 px, drawn until real frames arrive and read for the section tint
  Seq.prototype.loadPoster = function () {
    var self = this, s = this.spec;
    if (!s.poster) return this.load(0).then(function (ok) { return ok ? self.imgs[0] : null; });
    var img = new Image(); img.decoding = 'async';
    return new Promise(function (res) {
      img.onload = function () { self.poster = img; res(img); };
      img.onerror = function () { res(null); };
      img.src = 'renders/' + s.dir + '/' + s.poster;
    });
  };
  // fetch order: every 8th frame (a coarse but complete scrub), then stride 4, 2, 1; at most PAR in flight
  Seq.prototype.order = function () {
    var order = [], seen = {}, n = this.n;
    [8, 4, 2, 1].forEach(function (st) { for (var i = 0; i < n; i += st) if (!seen[i]) { seen[i] = 1; order.push(i); } });
    return order;
  };
  // full: everything now. Otherwise the sparse set now and the gaps once the visitor has settled.
  Seq.prototype.preload = function (full) {
    var self = this;
    if (full) this.fill = true;
    if (this.pump) return this.pump();
    var order = this.order(), sparse = Math.ceil(this.n / 8), active = 0, miss = {};
    this.at = 0;
    // a failed frame is queued again after a pause that doubles each time, and at once when the network is back
    var get = function (i) {
      active++;
      self.load(i).then(function (ok) {
        active--;
        if (!ok && (miss[i] = (miss[i] || 0) + 1) < 5) setTimeout(function () { order.push(i); pump(); }, 1000 << miss[i]);
        pump();
      });
    };
    var pump = this.pump = function () {
      while (active < PAR && self.at < order.length) {
        if (self.at >= sparse && !self.fill) return;
        get(order[self.at++]);
      }
    };
    pump();
    if (!this.fill) settled.then(function () { self.fill = true; pump(); });
    addEventListener('online', function () { for (var i in miss) if (!self.ok[i]) { miss[i] = 0; order.push(+i); } pump(); });
  };
  // a window that grew past its frames (a phone turned, a window maximized) gets bigger ones, swapped in as they land
  Seq.prototype.grow = function () {
    var t = this.pickTier();
    if (t <= this.tier) return;
    this.tier = t; this.bank(this.spec.dir).reqs = new Array(this.n);
    if (this.pump) { this.at = 0; this.pump(); }
  };
  // The canvas backing: the screen's pixels, but never much past the frames' own (a 1600 px frame on a 1440 px window
  // at 2x drew 2880 px of canvas, twice the pixels to fill on every scrub step for no detail the frame has)
  Seq.prototype.size = function () {
    var w = this.cv.clientWidth, h = this.cv.clientHeight, k = Math.min(dpr(), Math.max(1, this.tier * 1.25 / Math.max(1, w)));
    var bw = Math.round(w * k), bh = Math.round(h * k);
    if (this.cv.width !== bw || this.cv.height !== bh) { this.cv.width = bw; this.cv.height = bh; this.drawn = -1; }
  };
  Seq.prototype.set = function (p) { this.want = Math.round(Math.max(0, Math.min(1, p)) * (this.n - 1)); this.draw(); this.warm(); };
  // decode the next few frames either side off the main thread
  Seq.prototype.warm = function () {
    var w = this.want;
    if (this.warmed === w) return; this.warmed = w;
    for (var d = 1; d <= 4; d++) {
      var a = this.imgs[w + d], b = this.imgs[w - d];
      if (a && this.ok[w + d] && a.decode && a.warm !== w) { a.warm = w; a.decode().catch(function () {}); }
      if (b && this.ok[w - d] && b.decode && b.warm !== w) { b.warm = w; b.decode().catch(function () {}); }
    }
  };
  Seq.prototype.draw = function () {
    var i = this.want, j = -1;
    for (var d = 0; d < this.n; d++) { if (this.ok[i - d]) { j = i - d; break; } if (this.ok[i + d]) { j = i + d; break; } }
    // the poster is the first frame, so it reports frame 0 (the live board never shows over it)
    var img = j >= 0 ? this.imgs[j] : this.poster, fi = j >= 0 ? j : 0;
    if (!img || !this.cv.clientWidth) return;
    this.size();
    var cw = this.cv.width, ch = this.cv.height, ir = img.naturalWidth / img.naturalHeight;
    var iw = img.naturalWidth, ih = img.naturalHeight, portrait = cw / ch <= 1;
    var key = j >= 0 ? j : -2;
    if (key === this.drawn) return;
    this.drawn = key;
    // landscape: cover. portrait: a little wider than the screen, with the frame's top and bottom rows stretched to fill
    var s = portrait ? cw * 1.55 / iw : Math.max(cw / iw, ch / ih);
    var w = iw * s, h = w / ir, x0 = (cw - w) / 2, y0 = (ch - h) / 2 + ch * (portrait ? 0 : this.spec.shiftY || 0);
    var pf = portrait && this.spec.portrait;
    if (pf) {
      // phones: frame a focus point (x, y as fractions of the render) showing a set share of its width,
      // eased from the first frame's framing to the last one's
      var k = this.n > 1 ? fi / (this.n - 1) : 0, a = pf.from, b = pf.to || pf.from, L = function (u, v) { return u + (v - u) * k; };
      var fw = L(a.w, b.w), fx = L(a.x, b.x), fy = L(a.y, b.y), at = pf.at || .46;
      w = cw / fw; h = w / ir; x0 = cw / 2 - fx * w; y0 = ch * at - fy * h;
    }
    var ctx = this.ctx;
    ctx.clearRect(0, 0, cw, ch);
    var ed = edges(img), fh = Math.round(h * FADE);
    // behind the pinned canvas (the strip a phone shows when its address bar hides): the floor color
    if (ed && ed.floor !== this.floor && this.spec.tint !== false) { this.floor = ed.floor; this.section.style.backgroundColor = ed.floor; }
    if (!ed || (y0 <= 0 && y0 + h >= ch)) {
      if (y0 > 0) ctx.drawImage(img, 0, 0, iw, 1, x0, 0, w, y0 + 1);
      if (y0 + h < ch) ctx.drawImage(img, 0, ih - 1, iw, 1, x0, y0 + h - 1, w, ch - y0 - h + 1);
      ctx.drawImage(img, x0, y0, w, h);
    } else {
      // above and below the frame: the wall and floor colors, and the frame's edges fade into them
      ctx.drawImage(img, x0, y0, w, h);
      if (y0 > 0) { ctx.drawImage(ed.top, 0, 0, EB, 1, x0, 0, w, y0 + 1); ctx.drawImage(ed.top, 0, 0, EB, EF, x0, y0, w, fh); }
      if (y0 + h < ch) { ctx.drawImage(ed.bot, 0, 0, EB, EF, x0, y0 + h - fh, w, fh); ctx.drawImage(ed.bot, 0, EF - 1, EB, 1, x0, y0 + h - 1, w, ch - y0 - h + 1); }
    }
    var q = this.cv.clientWidth / cw;
    this.rect = { x: x0 * q, y: y0 * q, w: w * q, h: h * q };
    if (this.onDraw) this.onDraw(fi);
  };
  Seq.prototype.redraw = function () { this.grow(); this.drawn = -1; this.draw(); };

  // a frame's wall and floor colors for screens taller than the frame, in EB x EF strips whose alpha ramps to the edge:
  // the wall as the median of each of EB column groups of the top rows, the floor as one median of the bottom rows
  // so the cable and the board's shadow never streak down the screen
  var EB = 32, EF = 16, ER = 6, FADE = 0.12;
  function edges(img) {
    if (img.edges !== undefined) return img.edges;
    img.edges = null;
    try {
      var iw = img.naturalWidth, ih = img.naturalHeight;
      var c = document.createElement('canvas'); c.width = iw; c.height = ER * 2;
      var x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, iw, ER, 0, 0, iw, ER); x.drawImage(img, 0, ih - ER, iw, ER, 0, ER, iw, ER);
      var d = x.getImageData(0, 0, iw, ER * 2).data;
      var strip = function (row0, down, one) {
        var o = document.createElement('canvas'); o.width = EB; o.height = EF;
        var ox = o.getContext('2d'), od = ox.createImageData(EB, EF);
        for (var b = 0; b < EB; b++) {
          var a = one ? 0 : Math.floor(b * iw / EB), e = one ? iw : Math.floor((b + 1) * iw / EB), ch = [[], [], []];
          for (var r = row0; r < row0 + ER; r++) for (var px = a; px < e; px++) { var k = (r * iw + px) * 4; ch[0].push(d[k]); ch[1].push(d[k + 1]); ch[2].push(d[k + 2]); }
          var med = ch.map(function (v) { v.sort(function (p, q) { return p - q; }); return v[v.length >> 1]; });
          o.rgb = 'rgb(' + med.join(',') + ')';
          for (var y = 0; y < EF; y++) {
            var i = (y * EB + b) * 4, t = down ? y / (EF - 1) : 1 - y / (EF - 1);
            od.data[i] = med[0]; od.data[i + 1] = med[1]; od.data[i + 2] = med[2];
            od.data[i + 3] = Math.round(255 * t * t * (3 - 2 * t));
          }
        }
        ox.putImageData(od, 0, 0); return o;
      };
      var bot = strip(ER, true, true);
      img.edges = { top: strip(0, false), bot: bot, floor: bot.rgb };
    } catch (e) { /* keep the stretched rows */ }
    return img.edges;
  }

  function tint(section, img) {
    try {
      var c = document.createElement('canvas'); c.width = c.height = 1;
      var x = c.getContext('2d'); x.drawImage(img, 2, 2, 1, 1, 0, 0, 1, 1);
      var d = x.getImageData(0, 0, 1, 1).data;
      section.style.background = 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
      section.classList.toggle('on-light', d[0] * .3 + d[1] * .59 + d[2] * .11 > 150);
    } catch (e) { /* keep css background */ }
  }

  // reads the manifest and sets up every [data-seq] section; resolves to { name: Seq }
  function load() {
    return fetch('renders/manifest.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (man) {
        var list = (man && man.sequences) || {}, seqs = {};
        return Promise.all($$('[data-seq]').map(function (sec) {
          var name = sec.dataset.seq, spec = list[name];
          if (!spec || !(spec.frames > 0)) return null;
          var s = new Seq(sec, spec);
          return s.loadPoster().then(function (img) {
            if (!img) return;
            seqs[name] = s; sec.classList.add('has-frames');
            if (spec.tint !== false) tint(sec, img);
            s.set(0);
            // redrawn when the canvas box changes size, which scrolltrigger can do after the resize event
            if (window.ResizeObserver) new ResizeObserver(function () { s.redraw(); }).observe(s.cv);
            // the hero sequence sits right under the fold: sparse set at load, the rest once the visitor settles;
            // the others fetch everything, but only once they are within 1.5 viewports
            var near = function () { loaded.then(function () { s.preload(name !== 'hero'); }); };
            if ('IntersectionObserver' in window) {
              var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { near(); io.disconnect(); } }, { rootMargin: '150% 0px' });
              io.observe(sec);
            } else near();
          });
        })).then(function () { return seqs; });
      });
  }

  window.MooSeq = { Seq: Seq, load: load, tint: tint };
})();
