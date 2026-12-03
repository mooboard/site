/* mooboard.co/order: the order number and email, then the buyer's tracker */
(function () {
  'use strict';

  // every word this script writes, in one place
  var WORDS = {
    title: 'Order #{number}',
    board: 'Board {n}',
    oneBoard: 'Your board',
    steps: { paid: 'Paid', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', online: 'Set up' },
    now: {
      packed: 'We’re getting your board ready.',
      shipped: 'Your board is packed and ships soon.',
      delivered: 'Your board is on its way.',
      online: 'Your board is here. Let’s set it up.',
      done: 'Your board is set up. Enjoy!'
    },
    frames: { midnight: 'Midnight', mintglow: 'Mint Glow', moonlight: 'Moonlight', sunset: 'Sunset' },
    carriers: { ups: 'UPS', usps: 'USPS', fedex: 'FedEx', dhl: 'DHL' },
    track: 'Track with {carrier}',
    trackAny: 'Track your package',
    setup: 'Set up your board',
    refunded: 'This order was refunded. Questions? Write to us at support@mooboard.co.',
    checking: 'Checking',
    missing: 'Enter your order number and email.',
    notFound: 'We couldn’t find that order. Check the number and use the email from your receipt.',
    rate: 'Too many tries. Wait a minute and try again.',
    down: 'We couldn’t check right now. Try again in a minute, or write to us at support@mooboard.co.'
  };
  // the buyer's steps, in order + qa, label, and reviews stay in admin
  var STEPS = ['paid', 'packed', 'shipped', 'delivered', 'online'];
  var SETUP = '../start/';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var q = new URLSearchParams(location.search);
  var say = function (t, vars) { return t.replace(/\{(\w+)\}/g, function (_, k) { return vars[k]; }); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // the api, or a local stand-in for testing on localhost only
  var API = 'https://api.mooboard.co';
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    var alt = q.get('api') || window.MOO_API;
    if (alt && /^http:\/\/(localhost|127\.0\.0\.1)(:[0-9]{1,5})?$/.test(alt)) API = alt;
  }

  var form = $('#lookup'), numIn = $('#o-number'), mailIn = $('#o-email'), go = $('#o-go'), msg = $('#o-msg');
  var result = $('#result'), tracks = $('#tracks'), goWord = go.textContent;
  var clean = function (v) { return String(v || '').replace(/[\s#]/g, '').toUpperCase(); };
  var tell = function (text) { msg.className = text ? 'link-msg bad' : 'link-msg'; msg.textContent = text; };

  // ?n= fills the number, never the email
  var pre = clean(q.get('n'));
  if (/^[A-Z0-9-]{1,16}$/.test(pre)) { numIn.value = pre; mailIn.focus(); }
  if (q.has('n')) {
    q.delete('n');
    try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch (e) { /* file urls */ }
  }

  var when = function (v) {
    if (v == null || v === '') return '';
    var t = typeof v === 'number' ? (v < 1e11 ? v * 1000 : v) : Date.parse(v);
    if (!isFinite(t)) return '';
    return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  var drawBoard = function (b, count) {
    var steps = b && typeof b.steps === 'object' && b.steps ? b.steps : {};
    var card = el('article', 'track');
    var head = el('div', 'track-head');
    head.appendChild(el('h3', null, count > 1 ? say(WORDS.board, { n: b.n }) : WORDS.oneBoard));
    if (WORDS.frames[b.frame]) {
      var chip = el('span', 'chip', WORDS.frames[b.frame]); chip.setAttribute('data-frame', b.frame); head.appendChild(chip);
    }
    card.appendChild(head);

    var next = 'done';
    for (var i = 0; i < STEPS.length; i++) if (!steps[STEPS[i]]) { next = STEPS[i]; break; }
    if (WORDS.now[next]) card.appendChild(el('p', 'track-now', WORDS.now[next]));

    var ol = el('ol', 'trk');
    STEPS.forEach(function (k) {
      var done = !!steps[k], li = el('li', done ? 'done' : k === next ? 'now' : '');
      li.appendChild(el('span', 'dot'));
      var words = el('span', 'step-words');
      words.appendChild(el('span', 'step-name', WORDS.steps[k]));
      if (done && when(steps[k])) words.appendChild(el('span', 'step-when', when(steps[k])));
      li.appendChild(words);
      if (k === next) li.setAttribute('aria-current', 'step');
      ol.appendChild(li);
    });
    card.appendChild(ol);

    // once it's here, setting up comes first
    var links = el('p', 'track-links'), here = next === 'online';
    if (here) { var s = el('a', 'btn btn-sm', WORDS.setup); s.href = SETUP; links.appendChild(s); }
    if (typeof b.track_url === 'string' && /^https:\/\//.test(b.track_url)) {
      var a = el('a', here ? 'btn btn-sm ghost' : 'btn btn-sm', WORDS.carriers[b.carrier] ? say(WORDS.track, { carrier: WORDS.carriers[b.carrier] }) : WORDS.trackAny);
      a.href = b.track_url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      links.appendChild(a);
    }
    if (links.childNodes.length) card.appendChild(links);
    return card;
  };

  var draw = function (r) {
    $('#result-h').textContent = say(WORDS.title, { number: r.number });
    var sub = $('#result-sub');
    tracks.textContent = '';
    if (r.status === 'refunded') {
      sub.textContent = WORDS.refunded; sub.hidden = false;
    } else {
      sub.hidden = true;
      var boards = Array.isArray(r.boards) ? r.boards : [];
      boards.forEach(function (b) { tracks.appendChild(drawBoard(b, boards.length)); });
    }
    result.hidden = false;
    $('#result-h').focus();
  };

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var number = clean(numIn.value), email = mailIn.value.trim();
    if (!number || !email) { tell(WORDS.missing); (number ? mailIn : numIn).focus(); return; }
    tell('');
    go.disabled = true; go.textContent = WORDS.checking;
    fetch(API + '/api/order/status', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ number: number, email: email }) })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (body) { return { code: res.status, body: body }; });
      })
      .then(function (r) {
        if (r.code === 200 && r.body && r.body.ok) { draw(r.body); return; }
        result.hidden = true;
        tell(r.code === 404 ? WORDS.notFound : r.code === 429 ? WORDS.rate : WORDS.down);
      })
      .catch(function () { result.hidden = true; tell(WORDS.down); })
      .then(function () { go.disabled = false; go.textContent = goWord; });
  });
})();
