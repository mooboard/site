/* the shop: the live board, the frame swatches, the countdown, and the reserve buttons */
(function () {
  'use strict';

  // the Stripe Payment Link for the $1 VIP pass
  var RESERVE_URL = 'https://buy.stripe.com/6oUfZhapo0010kzd3B0ZW00';
  // VIP passes close at 11:59 pm ET on December 15, 2026 (EST is UTC-5)
  var CLOSE = Date.parse('2026-12-16T04:59:59Z');
  // the Stripe Payment Link for the $15 reservation. Empty means waitlist
  var RESERVE15_URL = '';
  // reservations close at 11:59 pm ET on January 31, 2027
  var RES_CLOSE = Date.parse('2027-02-01T04:59:59Z');

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var q = new URLSearchParams(location.search);

  // local testing only: ?now=2026-12-20 fakes the date, ?r15=1 fakes the link
  var now = Date.now();
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    if (q.get('now') && !isNaN(Date.parse(q.get('now')))) now = Date.parse(q.get('now'));
    if (q.get('r15') && !RESERVE15_URL) RESERVE15_URL = '#r15-test';
  }

  // vip: passes on sale. res: $15 reservations on sale. shut: neither, so the waitlist
  var vip = now <= CLOSE, res = !vip && now <= RES_CLOSE && !!RESERVE15_URL, shut = !vip && !res;
  document.documentElement.classList.toggle('closed', !vip);
  document.documentElement.classList.toggle('res', res);

  // the reserve buttons: the live Payment Link, else the waitlist
  $$('[data-reserve]').forEach(function (a) {
    if (vip && RESERVE_URL) { a.href = RESERVE_URL; a.rel = 'noopener'; return; }
    if (res) { a.textContent = 'Reserve for $15'; a.href = RESERVE15_URL; a.rel = 'noopener'; return; }
    a.textContent = 'Join the waitlist'; a.href = a.getAttribute('data-wait') || '../#waitlist';
    if (!vip) a.classList.add('ghost');
  });
  $$('[data-open]').forEach(function (el) { el.hidden = !vip; });
  $$('[data-after]').forEach(function (el) { el.hidden = vip; });
  $$('[data-res]').forEach(function (el) { el.hidden = !res; });
  $$('[data-shut]').forEach(function (el) { el.hidden = !shut; });

  // the reserved page: ?r=15 is the $15 reservation, else the VIP pass
  var r15 = q.get('r') === '15', r15Title = document.body.getAttribute('data-r15-title');
  $$('[data-pass]').forEach(function (el) { el.hidden = r15; });
  $$('[data-r15]').forEach(function (el) { el.hidden = !r15; });
  if (r15 && r15Title) document.title = r15Title;

  // the order link form: fixed words for each answer, nothing from the url
  var linkMsg = $('#link-msg');
  if (linkMsg) {
    var said = q.get('sent') === '1' ? ['ok', 'If that email has an order waiting, we just sent you a new link.']
      : q.get('error') === 'checkout' ? ['bad', 'Checkout didn’t open. Try again in a minute, or email support@mooboard.co.'] : null;
    if (said) {
      linkMsg.className = 'link-msg ' + said[0]; linkMsg.textContent = said[1]; linkMsg.hidden = false;
      linkMsg.closest('section').scrollIntoView({ block: 'center' });
    }
  }

  // the live board, drawn the way the real one draws it
  var MB = window.MooBoard, led = $('#shop-board'), hero = $('.shop-hero');
  if (MB && led) {
    var glow = function (c) { if (hero) hero.style.setProperty('--glow', Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2])); };
    var scenes = (led.getAttribute('data-scenes') || 'say,time,moo').split(',');
    var say = led.getAttribute('data-say');
    new MB.Board(led, { scenes: scenes, say: say ? say.split('|') : null, glint: led.hasAttribute('data-glint'), onGlow: glow });
  }

  // the photos: a copy on each side makes the row endless, and it opens on the middle photo
  var strip = $('#gallery'), reel = strip && $('.reel', strip);
  if (reel) {
    var pics = $$('img', reel), n = pics.length, left = document.createDocumentFragment(), right = document.createDocumentFragment();
    pics.forEach(function (img) {
      [left, right].forEach(function (side) { var c = img.cloneNode(true); c.alt = ''; c.setAttribute('aria-hidden', 'true'); side.appendChild(c); });
    });
    reel.insertBefore(left, reel.firstChild); reel.appendChild(right);
    var all = $$('img', reel), drag = null;
    var setWidth = function () { return all[n].offsetLeft - all[0].offsetLeft; };
    var mid = all[n + Math.floor(n / 2)];
    strip.scrollLeft = mid.offsetLeft + mid.offsetWidth / 2 - strip.clientWidth / 2;
    strip.addEventListener('scroll', function () {
      var w = setWidth(), x = strip.scrollLeft, jump = x < w * 0.5 ? w : x > w * 1.5 ? -w : 0;
      if (!jump) return;
      strip.scrollLeft = x + jump;
      if (drag) drag.from += jump;
    }, { passive: true });
    // a mouse can drag it too
    strip.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse') return;
      drag = { x: e.clientX, from: strip.scrollLeft };
      strip.classList.add('drag'); strip.setPointerCapture(e.pointerId);
    });
    strip.addEventListener('pointermove', function (e) { if (drag) strip.scrollLeft = drag.from - (e.clientX - drag.x); });
    ['pointerup', 'pointercancel'].forEach(function (ev) { strip.addEventListener(ev, function () { drag = null; strip.classList.remove('drag'); }); });
  }

  // the frame swatches
  var bezel = $('#shop-bezel'), name = $('#frame-name');
  $$('.sw').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('.sw').forEach(function (o) { o.classList.toggle('on', o === b); o.setAttribute('aria-checked', o === b ? 'true' : 'false'); });
      if (bezel) bezel.setAttribute('data-frame', b.getAttribute('data-frame'));
      if (name) name.textContent = b.getAttribute('aria-label');
    });
  });
})();
