/* the shop: the reservation form, live stock, reviews, the photos, and the thanks pages */
(function () {
  'use strict';

  // reviews stay hidden until the owner turns them on
  var SHOW_REVIEWS = false;

  // every word this script writes, in one place
  var WORDS = {
    refPop: {
      tag: 'From a friend',
      title: 'You get $10 off',
      body: 'Your friend’s code takes $10 off your mooboard one when you order at full price. Reserve today for $15 and we keep the code with your reservation.',
      go: 'Reserve for $15',
      no: 'Not now'
    },
    soldOut: 'Sold out',
    allOut: 'Reservations are sold out. Join the waitlist to hear when boards are back.',
    waitlist: 'Join the waitlist',
    waitlistShort: 'Waitlist',
    going: 'Opening checkout',
    refSaved: 'Your friend’s $10 off is saved for when your board is ready.',
    errors: {
      'sold-out': 'That color just sold out. Pick another one.',
      ref: 'That friend link didn’t work. You can still reserve.',
      'ref-used': 'Your friend’s $10 off is for a first order only. You can still reserve.',
      checkout: 'Checkout didn’t open. Try again in a minute, or email support@mooboard.co.'
    },
    linkSent: 'If that email has an order waiting, we just sent you a new link.',
    stars: '{n} out of 5 stars',
    photo: 'Photo from {name}',
    video: 'Video from {name}',
    verified: 'Verified buyer',
    media: 'Photos from {name}',
    play: 'Play video',
    prev: 'Previous photo',
    next: 'Next photo'
  };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var q = new URLSearchParams(location.search);
  var say = function (t, vars) { return t.replace(/\{(\w+)\}/g, function (_, k) { return vars[k]; }); };

  // the api, or a local stand-in for testing on localhost only
  var API = 'https://api.mooboard.co';
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    var alt = q.get('api') || window.MOO_API;
    if (alt && /^http:\/\/(localhost|127\.0\.0\.1)(:[0-9]{1,5})?$/.test(alt)) API = alt;
  }
  var getJson = function (path) {
    return fetch(API + path, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  };

  // the reserved page: ?r=15 is the $15 reservation, else the VIP pass
  var r15 = q.get('r') === '15', r15Title = document.body.getAttribute('data-r15-title');
  $$('[data-pass]').forEach(function (el) { el.hidden = r15; });
  $$('[data-r15]').forEach(function (el) { el.hidden = !r15; });
  if (r15 && r15Title) document.title = r15Title;

  // reserved, so the friend code went with it
  if (r15 || /^cs_/.test(q.get('s') || '')) { try { localStorage.removeItem('moo-ref'); } catch (e) { /* storage off */ } }

  // the reservation form
  var form = $('#reserve'), bezel = $('#shop-bezel'), name = $('#frame-name');
  var picks = form ? $$('input[name="frame"]', form) : [];
  var showPick = function (input) {
    if (!input) return;
    if (bezel) bezel.setAttribute('data-frame', input.getAttribute('data-frame'));
    if (name) name.textContent = $('.sr', input.parentNode).textContent;
  };
  picks.forEach(function (input) { input.addEventListener('change', function () { showPick(input); }); });

  if (form) {
    form.action = API + '/shop/reserve';
    var msg = $('#res-msg'), go = $('#res-go'), goWord = go.textContent;
    var note = function (kind, text) { msg.className = 'note-msg ' + kind; msg.textContent = text; };

    // fixed words for each answer, nothing from the url
    var err = q.get('error');
    if (Object.prototype.hasOwnProperty.call(WORDS.errors, err)) {
      note('bad', WORDS.errors[err]);
      form.scrollIntoView({ block: 'center' });
    }

    // a friend's code waits here until the order link
    var REF_KEY = 'moo-ref', ref = q.get('ref');
    try {
      if (err === 'ref') localStorage.removeItem(REF_KEY);
      else if (ref && /^[A-Za-z0-9]{6}$/.test(ref)) localStorage.setItem(REF_KEY, JSON.stringify({ code: ref.toUpperCase(), at: Date.now() }));
      var kept = JSON.parse(localStorage.getItem(REF_KEY) || 'null');
      if (kept && /^[A-Z0-9]{6}$/.test(kept.code)) $('#res-ref').value = kept.code;
      if (err !== 'ref' && err !== 'ref-used' && localStorage.getItem(REF_KEY)) {
        var refNote = $('#ref-note');
        refNote.textContent = WORDS.refSaved; refNote.hidden = false;
        if (!err) refPop();
      }
    } catch (e) { /* storage off */ }

    // a friend's link opens a note once a visit
    function refPop() {
      var pop = $('#ref-pop'), POP_KEY = 'moo-ref-pop';
      if (!pop || typeof pop.showModal !== 'function' || sessionStorage.getItem(POP_KEY)) return;
      sessionStorage.setItem(POP_KEY, '1');
      $('#rp-tag').textContent = WORDS.refPop.tag; $('#rp-h').textContent = WORDS.refPop.title; $('#rp-p').textContent = WORDS.refPop.body;
      var go = $('#rp-go'), no = $('#rp-no');
      go.textContent = WORDS.refPop.go; no.textContent = WORDS.refPop.no;
      no.addEventListener('click', function () { pop.close(); });
      go.addEventListener('click', function () {
        pop.close();
        form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        $('#res-email').focus({ preventScroll: true });
      });
      pop.showModal();
      go.focus();
    }

    // one tap, one checkout
    form.addEventListener('submit', function () {
      setTimeout(function () { go.disabled = true; go.textContent = WORDS.going; }, 0);
    });
    window.addEventListener('pageshow', function () { go.disabled = false; go.textContent = goWord; });

    // sold out a color, never a count
    getJson('/api/shop/stock').then(function (s) {
      var frames = s && s.ok && s.frames;
      if (!frames) return;
      picks.forEach(function (input) {
        var out = !!(frames[input.value] && frames[input.value].sold_out === true);
        input.disabled = out;
        input.parentNode.classList.toggle('gone', out);
        $('.out', input.parentNode).hidden = !out;
      });
      var left = picks.filter(function (i) { return !i.disabled; });
      if (!left.length) {
        $('#res-lede').textContent = WORDS.allOut;
        $('.ask', form).hidden = true; $('.hold', form).hidden = true; $('.clock', form).hidden = true; $('.small', form).hidden = true; $('#res-wait').hidden = false;
        picks.forEach(function (i) { i.checked = false; });
        if (name) name.hidden = true;
        $$('[data-reserve]').forEach(function (a) { a.textContent = a.hasAttribute('data-short') ? WORDS.waitlistShort : WORDS.waitlist; a.href = '../#waitlist'; });
        return;
      }
      var on = picks.filter(function (i) { return i.checked; })[0];
      if (!on || on.disabled) { left[0].checked = true; showPick(left[0]); }
    });
  }
  if (picks.length) showPick(picks.filter(function (i) { return i.checked; })[0]);

  // reviews, hidden until there is one
  var FRAMES = { midnight: 'Midnight', mintglow: 'Mint Glow', moonlight: 'Moonlight', sunset: 'Sunset' };

  // a review's photos and video, one at a time
  var carousel = function (media, who) {
    var box = document.createElement('div'); box.className = 'car';
    box.setAttribute('role', 'region'); box.setAttribute('aria-roledescription', 'carousel');
    box.setAttribute('aria-label', say(WORDS.media, { name: who }));
    var track = document.createElement('div'); track.className = 'car-track';
    media.forEach(function (m, i) {
      var item = document.createElement('div'); item.className = 'car-item';
      item.setAttribute('role', 'group'); item.setAttribute('aria-roledescription', 'slide');
      item.setAttribute('aria-label', (i + 1) + '/' + media.length);
      if (m.type === 'video') {
        var vid = document.createElement('video'); vid.src = m.url + '#t=0.1'; vid.preload = 'metadata'; vid.playsInline = true;
        vid.setAttribute('playsinline', ''); vid.setAttribute('aria-label', say(WORDS.video, { name: who }));
        var play = document.createElement('button'); play.type = 'button'; play.className = 'car-play'; play.setAttribute('aria-label', WORDS.play);
        play.addEventListener('click', function () { vid.controls = true; play.hidden = true; vid.play(); });
        vid.addEventListener('pause', function () { if (vid.ended) { vid.controls = false; play.hidden = false; } });
        item.appendChild(vid); item.appendChild(play);
      } else {
        var img = document.createElement('img'); img.src = m.url; img.loading = 'lazy';
        img.alt = say(WORDS.photo, { name: who }); img.draggable = false;
        item.appendChild(img);
      }
      track.appendChild(item);
    });
    box.appendChild(track);
    if (media.length < 2) return box;

    box.tabIndex = 0;
    var count = document.createElement('span'); count.className = 'car-count'; count.setAttribute('aria-hidden', 'true');
    var prev = document.createElement('button'), next = document.createElement('button');
    prev.type = next.type = 'button'; prev.className = 'car-prev'; next.className = 'car-next';
    prev.setAttribute('aria-label', WORDS.prev); next.setAttribute('aria-label', WORDS.next);
    box.appendChild(count); box.appendChild(prev); box.appendChild(next);
    var at = function () { return Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); };
    var go = function (i) {
      i = Math.max(0, Math.min(media.length - 1, i));
      track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
    };
    var show = function () {
      var i = at(); count.textContent = (i + 1) + '/' + media.length;
      prev.disabled = i === 0; next.disabled = i === media.length - 1;
      $$('video', track).forEach(function (vv, k) { if (!vv.paused && vv.closest('.car-item') !== track.children[i]) vv.pause(); });
    };
    prev.addEventListener('click', function () { go(at() - 1); });
    next.addEventListener('click', function () { go(at() + 1); });
    track.addEventListener('scroll', show, { passive: true });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(at() - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); go(at() + 1); }
    });
    show();
    return box;
  };

  var revBox = $('#reviews'), revList = $('#review-list');
  if (SHOW_REVIEWS && revBox && revList) {
    getJson('/api/reviews').then(function (r) {
      var list = r && r.ok && Array.isArray(r.reviews) ? r.reviews.filter(function (v) { return v && typeof v.text === 'string'; }) : [];
      if (!list.length) return;
      list.sort(function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0); });
      var mediaOk = function (u) { return typeof u === 'string' && u.indexOf(API + '/media/review/') === 0; };
      list.slice(0, 12).forEach(function (v) {
        var who = String(v.name || '').slice(0, 40), n = Math.max(1, Math.min(5, Math.round(Number(v.stars) || 5)));
        var card = document.createElement('article'); card.className = 'review';
        var stars = document.createElement('p'); stars.className = 'stars'; stars.setAttribute('role', 'img');
        stars.setAttribute('aria-label', say(WORDS.stars, { n: n }));
        for (var i = 0; i < 5; i++) { var st = document.createElement('span'); st.textContent = '★'; if (i >= n) st.className = 'off'; stars.appendChild(st); }
        var text = document.createElement('p'); text.className = 'text'; text.textContent = v.text;
        // media, stars, color, words, then who
        var media = (Array.isArray(v.media) ? v.media : []).filter(function (m) { return m && mediaOk(m.url); }).slice(0, 8);
        if (media.length) card.appendChild(carousel(media, who));
        card.appendChild(stars);
        var fname = typeof v.frameName === 'string' && v.frameName ? v.frameName.slice(0, 20) : FRAMES[v.frame];
        if (fname) {
          var chip = document.createElement('p'); chip.className = 'chip';
          chip.textContent = fname;
          if (FRAMES[v.frame]) chip.setAttribute('data-frame', v.frame);
          card.appendChild(chip);
        }
        card.appendChild(text);
        var foot = document.createElement('p'); foot.className = 'rev-foot';
        var ok = document.createElement('span'); ok.className = 'verified'; ok.textContent = WORDS.verified;
        var by = document.createElement('span'); by.className = 'who'; by.textContent = who;
        foot.appendChild(ok); foot.appendChild(by);
        card.appendChild(foot);
        revList.appendChild(card);
      });
      revBox.hidden = false;
    });
  }

  // the order link form
  var linkForm = $('.relink form');
  if (linkForm) linkForm.action = API + '/shop/link';
  var linkMsg = $('#link-msg');
  if (linkMsg && q.get('sent') === '1') {
    linkMsg.className = 'link-msg ok'; linkMsg.textContent = WORDS.linkSent; linkMsg.hidden = false;
    linkMsg.closest('section').scrollIntoView({ block: 'center' });
  }

  // the live board, drawn the way the real one draws it
  var MB = window.MooBoard, led = $('#shop-board'), hero = $('.shop-hero');
  if (MB && led) {
    var glow = function (c) { if (hero) hero.style.setProperty('--glow', Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2])); };
    var scenes = (led.getAttribute('data-scenes') || 'say,time,moo').split(',');
    var sayWords = led.getAttribute('data-say');
    new MB.Board(led, { scenes: scenes, say: sayWords ? sayWords.split('|') : null, glint: led.hasAttribute('data-glint'), onGlow: glow });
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
})();
