// mooboard.co/guide: page list on phones, search, tap to enlarge, on-page links
(function () {
  'use strict';
  var root = document.body.getAttribute('data-guide') || './';
  var wide = window.matchMedia('(min-width: 1000px)');

  // the page list folds away on phones
  var toc = document.getElementById('toc');
  if (toc && !wide.matches) toc.open = false;
  wide.addEventListener && wide.addEventListener('change', function (e) { if (e.matches && toc) toc.open = true; });

  // ---------- search ----------
  var q = document.getElementById('q'), hits = document.getElementById('hits'), pages = null, loading = null;
  function load() {
    if (pages || loading) return loading;
    loading = fetch(root + 'search.json').then(function (r) { return r.json(); }).then(function (d) { pages = d; return d; })
      .catch(function () { pages = []; });
    return loading;
  }
  function escHtml(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fold(s) { return s.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"'); }
  function mark(text, words) {
    var out = escHtml(text);
    words.forEach(function (w) {
      var re = new RegExp('(' + escHtml(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      out = out.replace(re, '<mark>$1</mark>');
    });
    return out;
  }
  function snippet(text, word) {
    var i = fold(text).indexOf(word);
    if (i < 0) return '';
    var a = Math.max(0, text.lastIndexOf(' ', Math.max(0, i - 50)));
    var b = text.indexOf(' ', Math.min(text.length, i + word.length + 80));
    if (b < 0) b = text.length;
    return (a > 0 ? '…' : '') + text.slice(a, b).trim() + (b < text.length ? '…' : '');
  }
  function pageUrl(slug) {
    if (slug === 'index') return root;
    return root + slug + '/';
  }
  function search(raw) {
    var words = fold(raw).split(/\s+/).filter(function (w) { return w.length > 1 || /\d/.test(w); });
    if (!words.length) return [];
    var found = [];
    pages.forEach(function (p) {
      var title = fold(p.t), heads = p.h.map(function (h) { return fold(h[1]); }), body = fold(p.x), all = title + ' ' + heads.join(' ') + ' ' + body;
      var flat = all.replace(/-/g, '');
      // wifi finds Wi-Fi
      if (!words.every(function (w) { return all.indexOf(w) >= 0 || flat.indexOf(w.replace(/-/g, '')) >= 0; })) return;
      var score = 0, at = null;
      words.forEach(function (w) {
        if (title.indexOf(w) >= 0) score += 10;
        heads.forEach(function (h, k) { if (h.indexOf(w) >= 0) { score += 4; if (!at) at = p.h[k]; } });
        if (body.indexOf(w) >= 0) score += 1;
      });
      found.push({ p: p, score: score, at: at, snip: snippet(p.x, words[0]) });
    });
    found.sort(function (a, b) { return b.score - a.score; });
    return found.slice(0, 8);
  }
  function show() {
    var raw = q.value.trim();
    if (!raw) { hits.hidden = true; hits.innerHTML = ''; if (toc) toc.hidden = false; return; }
    load().then(function () {
      if (q.value.trim() !== raw) return;
      var words = fold(raw).split(/\s+/).filter(Boolean), res = search(raw);
      hits.hidden = false;
      if (toc) toc.hidden = true;
      if (!res.length) { hits.innerHTML = '<p class="none">Nothing found. Try another word.</p>'; return; }
      hits.innerHTML = '<ol>' + res.map(function (r) {
        var href = pageUrl(r.p.s) + (r.at ? '#' + r.at[0] : '');
        return '<li><a href="' + href + '"><b>' + mark(r.p.t, words) + '</b>' +
          (r.at ? '<span class="in">' + mark(r.at[1], words) + '</span>' : '') +
          (r.snip ? '<span class="snip">' + mark(r.snip, words) + '</span>' : '') + '</a></li>';
      }).join('') + '</ol>';
    });
  }
  if (q && hits) {
    q.addEventListener('focus', load);
    q.addEventListener('input', show);
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { q.value = ''; show(); }
      if (e.key === 'Enter') { var a = hits.querySelector('a'); if (a) { e.preventDefault(); location.href = a.href; } }
    });
  }

  // ---------- tap to enlarge ----------
  var box = document.getElementById('lightbox');
  if (box && box.showModal) {
    var big = box.querySelector('img');
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a.zoom');
      if (!a) return;
      e.preventDefault();
      var img = a.querySelector('img');
      big.src = a.getAttribute('href');
      big.alt = img ? img.alt : '';
      box.showModal();
    });
    box.addEventListener('click', function (e) { if (e.target !== box.querySelector('.close')) box.close(); });
  }

  // ---------- reduced motion pauses board clips ----------
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('.shot video').forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); v.controls = true; });
  }

  // ---------- the section you are reading ----------
  var links = document.querySelectorAll('.onpage a');
  if (links.length && window.IntersectionObserver) {
    var byId = {}, heads = [];
    links.forEach(function (a) { var id = a.getAttribute('href').slice(1); byId[id] = a; var h = document.getElementById(id); if (h) heads.push(h); });
    var io = new IntersectionObserver(function () {
      var current = null;
      heads.forEach(function (h) { if (h.getBoundingClientRect().top < window.innerHeight * 0.35) current = h.id; });
      links.forEach(function (a) { a.classList.remove('on'); });
      if (current && byId[current]) byId[current].classList.add('on');
    }, { rootMargin: '0px 0px -60% 0px' });
    heads.forEach(function (h) { io.observe(h); });
  }
})();

// ---------- voice command builder ----------
(function () {
  'use strict';
  var box = document.querySelector('[data-vb]'), src = document.querySelector('.vb-data');
  if (!box || !src) return;
  var d; try { d = JSON.parse(src.textContent); } catch (e) { return; }
  var keys = Object.keys(d.assistants || {});
  var st = { a: keys[0], name: '', g: 0, c: 0, p: {} };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function chips(label, items, cur, pick) {
    var wrap = el('div', 'vb-row'), h = el('span', 'vb-lab', label), list = el('div', 'vb-chips');
    list.setAttribute('role', 'group'); list.setAttribute('aria-label', label);
    items.forEach(function (it, i) {
      var b = el('button', 'vb-chip', it.label); b.type = 'button';
      b.setAttribute('aria-pressed', String(it.key === cur));
      b.addEventListener('click', function () { pick(it.key, i); draw(); });
      list.appendChild(b);
    });
    wrap.appendChild(h); wrap.appendChild(list); return wrap;
  }
  function fill(t, cmd) {
    return t.replace(/\{(\w+)\}/g, function (m, k) {
      if (k === 'name') return (st.name.trim() || 'mooboard').toLowerCase();
      var opts = (d.params[k] || {}).options || [];
      return (st.p[k] != null ? st.p[k] : opts[0] || k).toLowerCase();
    });
  }
  function draw() {
    box.innerHTML = '';
    box.appendChild(chips('Assistant', keys.map(function (k) { return { key: k, label: d.assistants[k].label }; }), st.a, function (k) { st.a = k; }));
    var nm = el('label', 'vb-row'), nl = el('span', 'vb-lab', 'Board name'), inp = el('input', 'vb-name');
    inp.type = 'text'; inp.placeholder = 'mooboard'; inp.value = st.name; inp.maxLength = 40; inp.autocomplete = 'off';
    inp.addEventListener('input', function () { st.name = inp.value; out(); });
    nm.appendChild(nl); nm.appendChild(inp); box.appendChild(nm);
    var groups = d.groups || [];
    box.appendChild(chips('Area', groups.map(function (g, i) { return { key: i, label: g.label }; }), st.g, function (k) { st.g = k; st.c = 0; }));
    var g = groups[st.g] || { commands: [] };
    box.appendChild(chips('Action', g.commands.map(function (c, i) { return { key: i, label: c.label }; }), st.c, function (k) { st.c = k; }));
    var cmd = g.commands[st.c];
    if (cmd) (cmd.params || []).forEach(function (k) {
      var pr = d.params[k]; if (!pr) return;
      if (st.p[k] == null || pr.options.indexOf(st.p[k]) < 0) st.p[k] = pr.options[0];
      var row = el('label', 'vb-row'), sel = el('select', 'vb-sel');
      pr.options.forEach(function (o) { var op = el('option', null, o); op.value = o; if (o === st.p[k]) op.selected = true; sel.appendChild(op); });
      sel.addEventListener('change', function () { st.p[k] = sel.value; out(); });
      row.appendChild(el('span', 'vb-lab', pr.label)); row.appendChild(sel); box.appendChild(row);
    });
    var res = el('div', 'vb-out'); res.setAttribute('aria-live', 'polite'); box.appendChild(res);
    out();
  }
  function out() {
    var res = box.querySelector('.vb-out'); if (!res) return;
    res.innerHTML = '';
    var g = (d.groups || [])[st.g], cmd = g && g.commands[st.c], a = d.assistants[st.a];
    if (!cmd) return;
    var list = cmd[st.a] || [];
    if (!list.length) {
      res.appendChild(el('p', 'vb-no', a.label + ' cannot do this one.'));
    } else {
      list.forEach(function (t, i) {
        var q = el('p', i ? 'vb-say alt' : 'vb-say');
        q.appendChild(el('span', 'vb-wake', a.wake + ' '));
        q.appendChild(document.createTextNode(fill(t, cmd)));
        res.appendChild(q);
      });
    }
    if (cmd.does) res.appendChild(el('p', 'vb-does', cmd.does));
    if (cmd.note) res.appendChild(el('p', 'vb-note', cmd.note));
  }
  draw();
})();
