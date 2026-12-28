/* MooBoard site */

(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function setRadioTabStop(selector, selected) {
    $$(selector).forEach(function (item) {
      item.tabIndex = item.dataset.frame === selected ? 0 : -1;
    });
  }
  function bindRadioKeys(selector) {
    var items = $$(selector);
    items.forEach(function (item, index) {
      item.tabIndex = item.getAttribute('aria-checked') === 'true' ? 0 : -1;
      item.addEventListener('keydown', function (event) {
        var next;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % items.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index + items.length - 1) % items.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = items.length - 1;
        else return;
        event.preventDefault();
        items[next].focus();
        items[next].click();
      });
    });
  }
  var REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var params = new URLSearchParams(location.search);
  var gsap = window.gsap, ST = window.ScrollTrigger;
  var ANIM = !!(gsap && ST) && !params.has('static') && !REDUCED;
  // touch-only devices scroll natively under Lenis anyway (it smooths the wheel, not touch), so there it is only overhead
  var TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches;
  var root = document.documentElement;
  // without motion there is no intro to take the hero over from the head script
  if (!ANIM) { root.classList.add('no-anim'); root.classList.remove('intro', 'intro-late'); }
  var MB = window.MooBoard;

  // motion always plays now that the pause motion button is gone + reduced motion still holds the boards still
  var paused = false;

  // ask the browser for the board fonts so the canvas can use them
  if (document.fonts && document.fonts.load) {
    // (the Prayer face's Devanagari is pre-rendered, the board's own strips, so no Devanagari font loads)
    ['500 30px Fredoka', '600 30px Fredoka', '700 28px Fredoka']
      .forEach(function (f) { document.fonts.load(f, 'A1').catch(function () {}); });
  }

  /* ---------- boards ---------- */
  // the buttons keep this order (games last), and ?scene= only picks the one the board starts on
  var CHIP_SCENES = ['time', 'song', 'art', 'calendar', 'score', 'weather', 'invaders'], HERO_SCENES = CHIP_SCENES;
  var first = CHIP_SCENES.indexOf(params.get('scene'));
  if (first > 0) HERO_SCENES = CHIP_SCENES.slice(first).concat(CHIP_SCENES.slice(0, first));
  var heroEl = $('#hero-board');
  var hero = new MB.Board(heroEl, { scenes: HERO_SCENES, onGlow: tileGlow($('#top')) });

  var chips = $('#chips'), LABEL = {};
  MB.labels(CHIP_SCENES).forEach(function (label, i) {
    var sc = CHIP_SCENES[i], on = sc === HERO_SCENES[0];
    LABEL[sc] = label;
    var b = document.createElement('button');
    b.className = 'chip' + (on ? ' on' : ''); b.textContent = label; b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.dataset.scene = sc;
    b.addEventListener('click', function () { hero.go(sc); });
    chips.appendChild(b);
  });
  // the board's accessible name says what it shows, the clock with its time
  var heroScene = HERO_SCENES[0];
  function heroName() {
    var what = heroScene === 'time' ? 'the time, ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : (LABEL[heroScene] || heroScene).toLowerCase();
    var name = 'Live mooboard display showing ' + what;
    if (heroEl.getAttribute('aria-label') !== name) heroEl.setAttribute('aria-label', name);
  }
  heroName(); setInterval(heroName, 10000);
  LABEL.play = LABEL.invaders;
  heroEl.addEventListener('scene', function (e) {
    heroScene = e.detail; heroName();
    var lit = e.detail === 'play' ? 'invaders' : e.detail;
    $$('.chip', chips).forEach(function (c) { var on = c.dataset.scene === lit; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
  });

  // the easter egg: on the games view, the arrow keys (and space) play invaders on the hero, held there while it's played
  // + idle for 12 s, a lost game, another button, or the board scrolled away hands it back to the recorded games view
  (function () {
    var P = MB.play, playing = false, lastKey = 0, KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'fire', ' ': 'fire' };
    if (!P || REDUCED) return;
    function onScreen() { var r = heroEl.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }
    function stop() {
      if (!playing) return;
      playing = false; P.left = P.right = P.fire = false;
      hero.release('invaders');
    }
    window.addEventListener('keydown', function (e) {
      var k = KEYS[e.key];
      if (!k || e.metaKey || e.ctrlKey || e.altKey || !onScreen()) return;
      if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
      if (!playing) {
        if (heroScene !== 'invaders' || heldByMusic || (MB.paused && MB.paused())) return;
        playing = true; hero.hold('play');
      }
      e.preventDefault(); lastKey = Date.now(); P[k] = true;
    });
    window.addEventListener('keyup', function (e) { var k = KEYS[e.key]; if (k && playing) P[k] = false; });
    window.addEventListener('blur', function () { P.left = P.right = P.fire = false; });
    chips.addEventListener('click', stop, true);
    setInterval(function () {
      if (playing && (P.over || Date.now() - lastKey > 12000 || !onScreen())) stop();
    }, 500);
  })();
  $('#hero-tilt').addEventListener('click', function () { hero.step(); });

  // the glow goes on the board's own section (on :root it would restyle the whole page), and only when it changed
  function tileGlow(el) {
    var last = '';
    // in steps of 12 per channel: the glow drifts slowly, and each change restyles the whole tile
    var q = function (x) { return Math.min(255, Math.round(x / 12) * 12); };
    return function (c) { var v = q(c[0]) + ', ' + q(c[1]) + ', ' + q(c[2]); if (v !== last) el.style.setProperty('--glow', last = v); };
  }
  var boards = { hero: hero };
  // the story's board: once the camera settles it is the board's Cover lyric view of the song that's on (the album art,
  // the time under it, the lyrics beside); with nothing playing, the next song's cover and its first line, unsung. It
  // draws only while it shows (storyLive)
  var storyLive = 1;
  var story = new MB.Board($('#story-board'), { scenes: ['combo', 'time', 'weather'], auto: false, minScale: 10, onGlow: tileGlow($('#story')), when: function () { return storyLive > 0; } });
  boards.story = story;
  boards.wl = new MB.Board($('#wl-board'), { scenes: ['moo', 'time', 'calendar'], onGlow: tileGlow($('#waitlist')) });

  // the tiles and the app strip are far below the fold: their boards are built when they come within two
  // viewports (or on tap), and run at 30 fps
  var buildQueue = [];
  function drainBuilds() { var f = buildQueue.shift(); if (f) { f(); if (buildQueue.length) requestAnimationFrame(drainBuilds); } }
  function lazyBoard(led, opts, watch) {
    var b = null, make = function () { return b || (b = new MB.Board(led, opts)); };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (e) {
        if (!e[0].isIntersecting) return;
        io.disconnect();
        // one board per frame: twenty at once would be a 100 ms task mid-scroll
        buildQueue.push(make); if (buildQueue.length === 1) requestAnimationFrame(drainBuilds);
      }, { rootMargin: '200% 0px' });
      io.observe(watch || led);
    } else make();
    return { moo: function () { make().moo(); } };
  }
  $$('.tile').forEach(function (t) {
    var bz = document.createElement('div'); bz.className = 'bezel'; bz.dataset.frame = t.dataset.frame;
    var led = document.createElement('div'); led.className = 'led'; bz.appendChild(led);
    t.insertBefore(bz, t.firstChild);
    var b = lazyBoard(led, { scenes: [t.dataset.scene], auto: false, weather: 'snow', fps: MB.sceneFps(t.dataset.scene), slide: t.hasAttribute('data-slide'), onGlow: tileGlow(t) }, t);
    t.addEventListener('click', function () { b.moo(); });
  });

  /* ---------- apps strip: rounded icons with an LED dot screen, like the cow ---------- */
  var APP_ART = {
    clock:    ['..####..', '.#....#.', '#..#...#', '#..#...#', '#..###.#', '#......#', '.#....#.', '..####..'],
    weather:  ['........', '..###...', '.#####..', '########', '########', '.#.#.#..', '#.#.#...', '........'],
    music:    ['....##..', '....###.', '....#.##', '....#...', '....#...', '.####...', '#####...', '.###....'],
    calendar: ['.#....#.', '########', '########', '#......#', '#.#.#.##', '#......#', '#.#.#..#', '########'],
    lights:   ['..####..', '.######.', '########', '########', '.######.', '..####..', '..#..#..', '..####..'],
    prayer:   ['...#....', '...##...', '..###...', '..####..', '...##...', '#......#', '.######.', '..####..'],
    sports:   ['..####..', '.#.##.#.', '#..##..#', '########', '########', '#..##..#', '.#.##.#.', '..####..'],
    tv:       ['.#....#.', '..#..#..', '########', '#......#', '#......#', '#......#', '########', '.##..##.'],
    seasons:  ['......##', '....####', '..######', '.######.', '.#####..', '.####...', '.#......', '#.......'],
    more:     ['........', '........', '........', '##.##.##', '##.##.##', '........', '........', '........'],
    aquarium: ['........', '..##....', '.####..#', '########', '########', '.####..#', '..##....', '........'],
    blocks:   ['........', '.##.....', '.##.....', '.####...', '.####.##', '####..##', '########', '########'],
    aurora:   ['#..#..#.', '#..#..#.', '##.##.##', '.##.##.#', '..#..#..', '........', '.#.#.#.#', '########'],
    snake:    ['........', '.####...', '.#..#...', '.#..####', '.#.....#', '.####..#', '....#..#', '....####'],
    sunmoon:  ['..##....', '.####..#', '.####.##', '..##..##', '......##', '.......#', '........', '########'],
    printer:  ['########', '#......#', '#.####.#', '#..##..#', '#......#', '#.####.#', '#......#', '########'],
    lava:     ['..####..', '.#....#.', '.#.##.#.', '.#....#.', '.##..##.', '.#.##.#.', '..####..', '.######.'],
    pong:     ['........', '#......#', '#..#...#', '#......#', '#......#', '#......#', '#......#', '........'],
    countdown:['########', '.######.', '..####..', '...##...', '...##...', '..#..#..', '.#....#.', '########'],
    message:  ['########', '#......#', '#.####.#', '#......#', '#.###..#', '########', '..#.....', '.#......'],
    blossom:  ['.#....#.', '###..###', '.#....#.', '...##...', '..####..', '...##...', '...#....', '########'],
    fireflies:['#.....#.', '........', '...#....', '.......#', '.#......', '....#...', '#.#.#.#.', '########'],
    tide:     ['......#.', '.....###', '......#.', '........', '.##..##.', '#..##..#', '........', '########'],
    lanterns: ['.##.....', '####..##', '####.###', '.##..###', '......#.', '..##....', '.####...', '########'],
    tasks:    ['#.......', '.#.####.', '........', '#.......', '.#.####.', '........', '#.......', '.#.####.'],
    digitalrain:['#..#..#.', '#..#.##.', '##.#.#..', '.#...#.#', '.##..#.#', '..#..#..', '..#...#.', '......#.'],
    fireworks:['...#....', '.#.#.#..', '..###...', '#######.', '..###...', '.#.#.#..', '...#....', '...#....'],
    fireplace:['...#....', '..##..#.', '..###.#.', '.######.', '.######.', '..####..', '########', '#.#..#.#'],
    starfield:['#.....#.', '...#....', '.#....#.', '....#...', '#.......', '..#...#.', '.....#..', '.#..#...'],
    synthwave:['..####..', '.######.', '........', '.######.', '........', '########', '#..##..#', '.#.##.#.'],
    life:     ['........', '..#.....', '...#....', '.###....', '.....##.', '.....##.', '..##....', '..##....'],
    snowglobe:['..####..', '.#.#..#.', '#..#.#.#', '#.#..#.#', '#.....##', '.######.', '..####..', '.######.'],
    cycles:   ['........', '####....', '...#....', '...#####', '........', '.#######', '.#......', '.#......'],
    flappy:   ['........', '#.....##', '#......#', '#..##..#', '#.####.#', '....##.#', '#......#', '#.....##'],
    lander:   ['...##...', '..####..', '.#.##.#.', '..####..', '.#....#.', '#......#', '........', '########'],
    pinball:  ['########', '#......#', '#.##...#', '#.##.#.#', '#......#', '#.#..#.#', '#..##..#', '########']
  };
  var APP_BG = { orange: ['#FF7A21', '#ff9f5c'], white: ['#F5F3EF', '#ffffff'], black: ['#17191C', '#33373d'], teal: ['#77EDD7', '#b9fae9'], ghost: ['rgba(255,255,255,.06)', 'rgba(255,255,255,.12)'] };
  function appIcon(li, n) {
    var art = APP_ART[li.dataset.app] || APP_ART.more, bg = APP_BG[li.dataset.bg], c = li.dataset.c, id = 'ag' + n, dots = '';
    art.forEach(function (row, y) {
      for (var x = 0; x < 8; x++) {
        var on = row[x] === '#';
        dots += '<circle cx="' + (30 + x * 9.4) + '" cy="' + (30 + y * 9.4) + '" r="' + (on ? 3.6 : 2.4) + '" fill="' + (on ? c : '#1F2E38') + '"/>';
      }
    });
    var ghost = li.dataset.bg === 'ghost';
    return '<svg viewBox="0 0 126 126" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + bg[1] + '"/><stop offset=".5" stop-color="' + bg[0] + '"/></linearGradient></defs>' +
      '<rect width="126" height="126" rx="30" fill="url(#' + id + ')"' + (ghost ? ' stroke="rgba(255,255,255,.3)" stroke-dasharray="8 7" stroke-width="3"' : '') + '/>' +
      // the coloured frame 9 units of the 126 (it was 16): a thin rim round the dark tile, the same colours and corners
      (ghost ? '' : '<rect x="9" y="9" width="108" height="108" rx="23" fill="#0E1A22"/>') + dots + '</svg>';
  }
  var FRAME_OF = { orange: 'orange', white: 'white', black: 'black', teal: 'teal', ghost: 'black' };
  $$('#app-row li').forEach(function (li, n) {
    var name = li.textContent.trim(); li.textContent = '';
    var bz = document.createElement('div'); bz.className = 'bezel'; bz.dataset.frame = FRAME_OF[li.dataset.bg];
    var led = document.createElement('div'); led.className = 'led'; led.setAttribute('role', 'img'); led.setAttribute('aria-label', name + ' on mooboard');
    bz.appendChild(led); li.appendChild(bz);
    // the name goes back in as text, never as markup
    var label = document.createElement('span'); label.textContent = name;
    li.insertAdjacentHTML('beforeend', '<div class="app-name">' + appIcon(li, n) + '</div>');
    li.lastChild.appendChild(label);
    var b = lazyBoard(led, { scenes: [li.dataset.scene], auto: false, fps: MB.sceneFps(li.dataset.scene) }, $('#app-row'));
    bz.addEventListener('click', function () { b.moo(); });
  });
  $$('.an').forEach(function (btn) {
    // one app a press, so the next one lands in the middle
    btn.addEventListener('click', function () {
      var r = $('#app-row'), li = $('li', r), step = li ? li.offsetWidth + parseFloat(getComputedStyle(r).columnGap || 0) : r.clientWidth * .8;
      r.scrollBy({ left: +btn.dataset.dir * step, behavior: REDUCED ? 'auto' : 'smooth' });
    });
  });

  /* ---------- the 4,096 LEDs card: a close-up of the dot matrix with a full-spectrum wave running across it ---------- */
  // Every LED is one cell of a tiny color image, scaled up without smoothing and cut into round dots by a pattern,
  // over the unlit panel, with a soft glow and a glassy sheen: five GPU draws a frame at 20 fps, only while the card
  // is on screen; one still frame under reduced motion or a pause
  (function () {
    var cv = $('.rainbow-leds');
    if (!cv || !cv.getContext) return;
    var card = cv.parentNode, ctx = cv.getContext('2d'), PITCH = 26, FPS = 20;
    var src = document.createElement('canvas'), sx = src.getContext('2d'), data = null;
    var W = 0, H = 0, cd = 0, cols = 0, rows = 0, pats = null, on = false, raf = 0, last = 0, prev = 0;
    function tile(cd, draw) { var c = document.createElement('canvas'); c.width = c.height = cd; draw(c.getContext('2d'), cd / 2); return ctx.createPattern(c, 'repeat'); }
    function size() {
      var dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(card.clientWidth * dpr), h = Math.round(card.clientHeight * dpr);
      if (!w || !h || (w === W && h === H)) return;
      W = cv.width = w; H = cv.height = h;
      cd = Math.max(10, Math.round(PITCH * dpr)); cols = Math.ceil(W / cd); rows = Math.ceil(H / cd);
      src.width = cols; src.height = rows; data = sx.createImageData(cols, rows);
      pats = {
        // a lit LED: a disc 62% of the pitch with a soft edge
        dot: tile(cd, function (x, m) { var g = x.createRadialGradient(m, m, 0, m, m, cd * .32); g.addColorStop(0, '#fff'); g.addColorStop(.78, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, cd, cd); }),
        // the unlit panel: dark board, gray dots with a faint rim
        panel: tile(cd, function (x, m) { x.fillStyle = '#141617'; x.fillRect(0, 0, cd, cd); x.fillStyle = '#25292b'; x.beginPath(); x.arc(m, m, cd * .3, 0, 6.3); x.fill(); x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = Math.max(1, cd * .03); x.beginPath(); x.arc(m, m - cd * .02, cd * .29, 3.6, 5.8); x.stroke(); }),
        // each LED cap catches a little light at its upper left
        sheen: tile(cd, function (x, m) { var g = x.createRadialGradient(m - cd * .1, m - cd * .11, 0, m - cd * .1, m - cd * .11, cd * .16); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, cd, cd); })
      };
      draw(last);
    }
    function hue(h) {   // h in turns -> [r, g, b] at full saturation
      h = ((h % 1) + 1) % 1 * 6;
      var f = h - Math.floor(h), q = 1 - f, i = Math.floor(h);
      return [[1, f, 0], [q, 1, 0], [0, 1, f], [0, q, 1], [f, 0, 1], [1, 0, q]][i];
    }
    function draw(t) {
      if (!W) return;
      var d = data.data;
      for (var y = 0; y < rows; y++) {
        // dimmer toward the bottom, where the number sits
        var fall = 1 - .5 * Math.max(0, Math.min(1, (y / rows - .4) / .6));
        for (var x = 0; x < cols; x++) {
          var c = hue(x / cols * .85 + y / rows * .22 + t * .09), v = (.5 + .5 * Math.sin(x * .55 + y * .3 + t * 2.6)) * .75 + .25;
          var k = v * fall * 255, i = (y * cols + x) * 4;
          // a little white in the brightest cores, like a real LED
          var wv = Math.max(0, v - .8) * 1.6;
          d[i] = Math.min(255, (c[0] + wv) * k); d[i + 1] = Math.min(255, (c[1] * .92 + wv) * k); d[i + 2] = Math.min(255, (c[2] + wv) * k); d[i + 3] = 255;
        }
      }
      sx.putImageData(data, 0, 0);
      var fw = cols * cd, fh = rows * cd;
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'copy'; ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, 0, 0, fw, fh);
      ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = pats.dot; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = pats.panel; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .3; ctx.imageSmoothingEnabled = true; ctx.drawImage(src, 0, 0, fw, fh);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = pats.sheen; ctx.fillRect(0, 0, W, H);
    }
    function loop(now) {
      raf = on && !paused ? requestAnimationFrame(loop) : 0;
      if (now - prev < 1000 / FPS - 4) return;
      // the wave's clock runs only while it draws, so it carries on from the frame a pause held
      last += Math.min(now - prev, 100) / 1000; prev = now; draw(last);
    }
    function run() { if (on && !paused && !raf) raf = requestAnimationFrame(loop); }
    if (window.ResizeObserver) new ResizeObserver(size).observe(card); else addEventListener('resize', size);
    size();
    if (REDUCED || !('IntersectionObserver' in window)) return;
    addEventListener('moomotion', run);
    new IntersectionObserver(function (e) {
      on = e[0].isIntersecting;
      run();
    }, { rootMargin: '100px' }).observe(card);
  })();

  /* ---------- frame colors ---------- */
  // the hero's turn in the picked color, once the frames are known
  function heroTurn(f) {
    var h = seqs && seqs.hero, c = h && h.spec.colors;
    if (c) h.recolor(c[f]);
  }
  // the frame colors, in the order they are shown everywhere: Mint Glow, Sunset, Midnight, Moonlight
  var FRAMES = ['teal', 'orange', 'black', 'white'];
  var CBG = { teal: '#D5F8EF', orange: '#FFE7D6', black: '#E9FBF7', white: '#E3F2EE' };
  var MARK_FRAME = { teal: '#77EDD7', orange: '#FF7A21', black: '#17191C', white: '#FFFFFF' };
  function setHeroFrame(f) {
    $('#hero-bezel').dataset.frame = f;
    heroTurn(f);
    if ($('#ctl-bezel')) $('#ctl-bezel').dataset.frame = f;
    if (controls) controls.setFrame(f);
    $('.hero .stage').dataset.frame = f;
    $$('.mark').forEach(function (m) { m.style.setProperty('--mark-frame', MARK_FRAME[f]); m.dataset.frame = f; });
    $$('.swatches .sw').forEach(function (s) { s.classList.toggle('on', s.dataset.frame === f); s.setAttribute('aria-checked', s.dataset.frame === f); });
    setRadioTabStop('.swatches .sw', f);
  }
  $$('.swatches .sw').forEach(function (s) {
    s.addEventListener('click', function (e) { e.stopPropagation(); setColor(FRAMES.indexOf(s.dataset.frame), true); pulse($('#hero-bezel')); });
  });
  bindRadioKeys('.swatches .sw');

  // Pick your frame: the four frames in a row, Mint Glow first. Picking a color (button, arrow keys, a tap on a frame
  // or a sideways swipe) slides the row straight to that frame; no scroll scrubbing. Each frame's live board is built
  // when the section comes near and runs at 30 fps (only the frames on screen draw)
  var colorsSec = $('#colors'), frameRow = $('.frames', colorsSec), track = $('.frames-track', colorsSec), slides = $$('.fslide', colorsSec);
  var colorIdx = -1, swiped = false;
  slides.forEach(function (sl) {
    var led = $('.led', sl);
    lazyBoard(led, { scenes: [led.dataset.scene], auto: false, fps: 30, weather: led.dataset.weather, onGlow: tileGlow(sl) }, colorsSec);
    sl.addEventListener('click', function () { if (!swiped) setColor(FRAMES.indexOf(sl.dataset.frame), true); });
  });
  function setColor(i, fromUser) {
    if (i < 0) return;
    var f = FRAMES[i];
    // the hero, the row and the 3d board all wear the frame last picked, whichever picker it came from
    if (fromUser) setHeroFrame(f);
    if (i === colorIdx) return; colorIdx = i;
    colorsSec.style.setProperty('--cbg', CBG[f]);
    colorsSec.dataset.frame = f;
    track.style.setProperty('--i', i);
    slides.forEach(function (sl) { sl.classList.toggle('on', sl.dataset.frame === f); });
    $$('.cp').forEach(function (c) { c.classList.toggle('on', c.dataset.frame === f); c.setAttribute('aria-checked', c.dataset.frame === f); });
    setRadioTabStop('.color-pick .cp', f);
    if (viewer) viewer.setFrame(f);
  }
  var viewer = null;
  $$('.cp').forEach(function (c) { c.addEventListener('click', function () { setColor(FRAMES.indexOf(c.dataset.frame), true); }); });
  bindRadioKeys('.color-pick .cp');
  setColor(0);
  // a sideways swipe or drag steps one frame (the row is touch-action: pan-y, so vertical drags still scroll the page)
  var swipeAt = null;
  frameRow.addEventListener('pointerdown', function (e) { swipeAt = [e.clientX, e.clientY]; swiped = false; });
  frameRow.addEventListener('pointercancel', function () { swipeAt = null; });
  frameRow.addEventListener('pointerup', function (e) {
    if (!swipeAt) return;
    var dx = e.clientX - swipeAt[0], dy = e.clientY - swipeAt[1]; swipeAt = null;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    swiped = true; setTimeout(function () { swiped = false; }, 0);
    setColor(Math.max(0, Math.min(FRAMES.length - 1, colorIdx + (dx < 0 ? 1 : -1))), true);
  });
  /* ---------- the board in 3D: js/viewer.mjs and three.js load only when the section is a viewport away ---------- */
  // Until then (and wherever WebGL or the import fails) the poster stands in. The LED face is a board.js board drawn
  // by the viewer itself: the Cover lyric view (album art, small clock, lyrics) of the song that's on, as on the board
  (function () {
    var sec = $('#viewer');
    if (!sec) return;
    var cv = $('.v-canvas', sec), spinBtn = $('.v-spin', sec), closeBtn = $('.v-close', sec), hint = $('.v-hint span', sec);
    // the rail and hooks in black or white + the pick stays when the frame color changes
    var railDots = $$('.v-dot', sec), rail = 'black';
    function setRail(r) {
      rail = r === 'white' ? 'white' : 'black';
      sec.dataset.rail = rail;   // the buttons take the rail's color
      railDots.forEach(function (d) { var on = d.dataset.rail === rail; d.classList.toggle('on', on); d.setAttribute('aria-checked', on); d.tabIndex = on ? 0 : -1; });
      if (viewer) viewer.setRail(rail);
    }
    railDots.forEach(function (d) { d.addEventListener('click', function () { setRail(d.dataset.rail); }); });
    bindRadioKeys('.v-rail .v-dot');
    if (TOUCH && hint) hint.textContent = 'Swipe to turn it';
    var started = false;
    // (a browser that has WebGL but can't make a context fails in the viewer's start and keeps the poster)
    function gl() { return !!window.WebGLRenderingContext; }
    function begin() {
      if (started) return; started = true;
      if (!gl() || params.has('static')) return;
      var led = new MB.Board(document.createElement('div'), { scenes: ['combo'], auto: false, external: true, minScale: 8, maxScale: 8, look: { crisp: true } });
      busy(import(new URL('js/viewer.mjs', document.baseURI).href).then(function (m) {
        return m.start({
          canvas: cv, led: led, frame: colorsSec.dataset.frame || 'teal', rail: rail, reduced: REDUCED, model: 'assets/3d/board.glb',
          onSpin: function (on) { spinBtn.setAttribute('aria-pressed', on); $('span', spinBtn).textContent = on ? 'Pause' : 'Spin'; spinBtn.setAttribute('aria-label', on ? 'Pause the spin' : 'Spin it'); },
          onClose: function (on) { spinBack = false; closeBtn.setAttribute('aria-pressed', on); },
          onTouch: function () { spinBack = false; sec.classList.add('v-touched'); }
        });
      }).then(function (v) {
        viewer = v; sec.classList.add('v-live');
        if (paused) spinMotion();
      }).catch(function (e) { sec.classList.add('v-failed'); if (window.console) console.warn('3D viewer:', e && e.message); }));
    }
    // a pause stops the spin, and play starts it again if the pause was what stopped it and nobody has moved it since
    var spinBack = false;
    function spinMotion() {
      if (!viewer) return;
      if (paused) { spinBack = viewer.spinning(); if (spinBack) viewer.setSpin(false); }
      else if (spinBack) { spinBack = false; viewer.setSpin(true); }
    }
    addEventListener('moomotion', spinMotion);
    // the arrow and zoom keys and a trackpad pinch move it without a touch or a close-up
    cv.addEventListener('keydown', function (e) { if (/^(Arrow|[-+=_]$)/.test(e.key)) spinBack = false; });
    cv.addEventListener('wheel', function (e) { if (e.ctrlKey) spinBack = false; }, { passive: true });
    spinBtn.addEventListener('click', function () { spinBack = false; if (viewer) viewer.setSpin(!viewer.spinning()); });
    closeBtn.addEventListener('click', function () { if (viewer) viewer.closeUp(!viewer.close()); });
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (e) {
        if (!e[0].isIntersecting) return;
        io.disconnect();
        if (document.readyState === 'complete') begin(); else addEventListener('load', begin);
      }, { rootMargin: '100% 0px' });
      io.observe(sec);
    } else begin();
  })();

  function pulse(el) {
    if (!ANIM) return;
    gsap.fromTo(el, { scale: .97 }, { scale: 1, duration: .6, ease: 'elastic.out(1, .5)' });
  }

  /* ---------- moo ---------- */
  var wiggleT = 0;
  function moo(from) {
    MB.boards.forEach(function (b) { if (b.visible) b.moo(); });
    $$('.mark').forEach(function (m) { m.classList.remove('wiggle'); void m.getBoundingClientRect(); m.classList.add('wiggle'); });
    clearTimeout(wiggleT); wiggleT = setTimeout(function () { $$('.mark').forEach(function (m) { m.classList.remove('wiggle'); }); }, 1000);
    var pop = $('#moo-pop'), r = (from || $('#logo')).getBoundingClientRect();
    pop.style.left = Math.min(innerWidth - 90, r.right - 6) + 'px';
    pop.style.top = Math.max(8, r.top - 30) + 'px';
    pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
  }
  $('#logo').addEventListener('click', function () { moo($('#logo')); });
  $('#foot-mark').addEventListener('click', function () { moo($('#foot-mark')); });
  var typed = '';
  addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    typed = (typed + (e.key || '')).slice(-3).toLowerCase();
    if (typed === 'moo') moo();
  });

  /* ---------- the cow's eyes ---------- */
  var marks = $$('.mark'), loads = 0, glad = false;
  // thinking, while something loads and when the cow is happy: the pupils stay dark and the ring of white dots round
  // each eye spins the rainbow (owner 2026-10-19: "the spinning rainbow ring"), two dots a color, one dot on clockwise
  // every 100 ms and both eyes together (sync-mark.py numbers the ring dots clockwise in data-ring). While it loads the
  // mark jitters too (CSS). Less motion holds the ring still in its rainbow.
  var RING_COLORS = ['#ff4d6d', '#ffb81c', '#77edd7', '#2bd47d', '#5aa9ff', '#c77dff'];
  var ringDots = $$('.mark .ring'), ringT = 0, ringK = 0, ringOn = false;
  function ringAt(k) {
    ringDots.forEach(function (c) {
      c.style.fill = RING_COLORS[((Math.floor((+c.getAttribute('data-ring') - k) / 2) % 6) + 6) % 6];
    });
  }
  function spin() {
    var on = loads > 0 || glad;
    if (on === ringOn) return;
    ringOn = on; clearInterval(ringT); ringT = 0;
    if (!on) { ringDots.forEach(function (c) { c.style.fill = ''; }); return; }
    // the footer cow's pupils look straight ahead while the ring spins, so none of the ring hides behind them
    if (EYES) EYES.forEach(function (e) { pupilTo(e, 0, 0); });
    ringAt(ringK = 0);
    if (!REDUCED && !paused) ringT = setInterval(function () { ringAt(++ringK); }, 100);
  }
  addEventListener('moomotion', function () { if (ringOn) { ringOn = false; spin(); } });
  function busy(p) {
    if (++loads === 1) { marks.forEach(function (m) { m.classList.add('loading'); }); spin(); }
    var done = function () { if (--loads <= 0) { loads = 0; marks.forEach(function (m) { m.classList.remove('loading'); }); spin(); } };
    Promise.resolve(p).then(done, done);
    return p;
  }
  // happy eyes: the ring spins the rainbow, ears wiggle, confetti in the brand colors
  var happyT = 0;
  function happy(from) {
    marks.forEach(function (m) { m.classList.remove('happy'); void m.getBoundingClientRect(); m.classList.add('happy'); });
    glad = true; spin();
    clearTimeout(happyT); happyT = setTimeout(function () { marks.forEach(function (m) { m.classList.remove('happy'); }); glad = false; spin(); }, 2800);
    if (!REDUCED) confetti(from);
  }
  function confetti(from) {
    var cv = document.createElement('canvas'), dpr = Math.min(devicePixelRatio || 1, 2);
    cv.className = 'confetti'; cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; document.body.appendChild(cv);
    var x = cv.getContext('2d'), r = from ? from.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
    var ox = (r.left + r.width / 2) * dpr, oy = (r.top + r.height / 2) * dpr;
    var cols = ['#77EDD7', '#FFB81C', '#FF2E88', '#FF7A21', '#FFB7C9', '#77EDD7', '#F5E9D6', '#FFFFFF'], ps = [];
    for (var i = 0; i < 160; i++) {
      var a = -Math.PI / 2 + (Math.random() - .5) * 2.4, v = (6 + Math.random() * 12) * dpr;
      ps.push({ x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: cols[i % cols.length], s: (4 + Math.random() * 7) * dpr, dot: Math.random() < .55, rot: Math.random() * 6, vr: (Math.random() - .5) * .4 });
    }
    var t0 = performance.now();
    (function frame(now) {
      var t = (now - t0) / 1000;
      x.clearRect(0, 0, cv.width, cv.height);
      x.globalAlpha = Math.max(0, Math.min(1, 3 - t));
      ps.forEach(function (p) {
        p.vy += .38 * dpr; p.vx *= .985; p.vy *= .985; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        x.fillStyle = p.c;
        if (p.dot) { x.shadowColor = p.c; x.shadowBlur = 8 * dpr; x.beginPath(); x.arc(p.x, p.y, p.s / 2, 0, 6.3); x.fill(); x.shadowBlur = 0; }
        else { x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }
      });
      if (t < 3) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }
  // pupils: the header logo's stay still (owner 2026-10-19: "the mooboard logo on my site top left should not have
  // moving pupils"). The footer cow's look toward the pointer, in any of the eight directions around each eye's center
  // (or straight ahead when the pointer is on the eye itself). Each pupil is the middle three by three dots of its eye
  // and moves as one square, one step out on the mark's 4-unit LED grid, so white still shows around it (a dot that
  // lands on the eye's missing corner hides). Touch screens: it follows a finger, and glances around on its own now and
  // then.
  var EYES = [];
  $$('#foot-mark .mark').forEach(function (svg) {
    var half = svg.viewBox.baseVal.width / 2, sides = {};
    $$('.pupil', svg).forEach(function (c) {
      var x = +c.getAttribute('cx'), y = +c.getAttribute('cy'), s = x < half ? 'l' : 'r';
      (sides[s] = sides[s] || { svg: svg, cells: [], at: '0,0' }).cells.push({ el: c, cx: x, cy: y });
    });
    Object.keys(sides).forEach(function (s) {
      var e = sides[s], sum = function (k) { return e.cells.reduce(function (t, c) { return t + c[k]; }, 0); };
      e.cx = sum('cx') / e.cells.length; e.cy = sum('cy') / e.cells.length;
      EYES.push(e);
    });
  });
  function pupilTo(e, ox, oy) {
    var k = ox + ',' + oy;
    if (k === e.at) return;
    e.at = k;
    e.cells.forEach(function (c) {
      var x = c.cx + ox * 4, y = c.cy + oy * 4;
      c.el.setAttribute('cx', x); c.el.setAttribute('cy', y);
      c.el.style.visibility = Math.abs(x - e.cx) > 6 && Math.abs(y - e.cy) > 6 ? 'hidden' : '';
    });
  }
  function lookAt(x, y) {
    EYES.forEach(function (e) {
      var svg = e.svg, m = svg.getScreenCTM();
      if (!m) return;
      var r = svg.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      // the eye's center on screen, and how far away the pointer is in LED steps
      var ex = m.a * e.cx + m.c * e.cy + m.e, ey = m.b * e.cx + m.d * e.cy + m.f, step = 4 * Math.hypot(m.a, m.b);
      var dx = x - ex, dy = y - ey;
      if (Math.hypot(dx, dy) < step * 2 || ringOn) return pupilTo(e, 0, 0);
      var s = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
      pupilTo(e, Math.round(Math.cos(s)), Math.round(Math.sin(s)));
    });
  }
  if (!REDUCED && EYES.length) {
    var eyeRaf = 0, eyeX = 0, eyeY = 0;
    var aim = function (x, y) {
      eyeX = x; eyeY = y;
      if (!eyeRaf) eyeRaf = requestAnimationFrame(function () { eyeRaf = 0; lookAt(eyeX, eyeY); });
    };
    if (matchMedia('(pointer: fine)').matches) addEventListener('pointermove', function (e) { aim(e.clientX, e.clientY); });
    else {
      var touchedAt = 0, glanceT = 0;
      var touch = function (x, y) { touchedAt = performance.now(); aim(x, y); };
      addEventListener('pointerdown', function (e) { touch(e.clientX, e.clientY); }, { passive: true });
      addEventListener('touchmove', function (e) { var t = e.touches[0]; if (t) touch(t.clientX, t.clientY); }, { passive: true });
      // idle: every few seconds both eyes glance somewhere (a side more often than up or down) or look back ahead
      var glance = function () {
        glanceT = setTimeout(glance, 1800 + Math.random() * 2600);
        if (document.hidden || paused || ringOn || performance.now() - touchedAt < 2500) return;
        if (Math.random() < .4) { EYES.forEach(function (e) { pupilTo(e, 0, 0); }); return; }
        var dirs = [[1, 0], [-1, 0], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]], d = dirs[Math.floor(Math.random() * dirs.length)];
        EYES.forEach(function (e) { pupilTo(e, d[0], d[1]); });
      };
      glanceT = setTimeout(glance, 2500);
    }
  }

  /* ---------- music: playlist player, tint, now playing ---------- */
  var MINT = '#77EDD7', INK = '#0E1A22';
  function rgbOf(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function hexOf(c) { return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function mixHex(a, b, t) { var x = rgbOf(a), y = rgbOf(b); return hexOf([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]); }
  function lum(h) { return rgbOf(h).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce(function (s, v, i) { return s + v * [.2126, .7152, .0722][i]; }, 0); }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
  // the page accent follows the track color; every text on it keeps AA contrast
  function setAccent(hex) {
    var solid = hex, k = 0, text = contrast(hex, INK) >= contrast(hex, '#FFFFFF') ? INK : '#FFFFFF';
    while (contrast(solid, text) < 4.5 && k++ < 20) solid = mixHex(solid, text === INK ? '#FFFFFF' : '#000000', .06);
    var lite = hex; k = 0;
    while (contrast(lite, INK) < 4.5 && k++ < 20) lite = mixHex(lite, '#FFFFFF', .08);
    root.style.setProperty('--accent', hex);
    root.style.setProperty('--accent-solid', solid);
    root.style.setProperty('--accent-ink', text);
    root.style.setProperty('--accent-lite', lite);
    root.style.setProperty('--accent-rgb', rgbOf(hex).join(', '));
    var tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = mixHex(hex, INK, .8);
  }

  var player = $('#player'), plPlay = $('#pl-play'), plMute = $('#pl-mute'), np = $('#np');
  var heldByMusic = false, lastTrack = null, swapT = 0;
  function musicUI(type) {
    var M = window.MooMusic; if (!M || !M.ready()) return;
    var tr = M.track(), playing = M.playing(), muted = M.muted(), audible = playing && !muted;
    player.classList.toggle('paused', !playing);
    plPlay.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    // the name stays sound and aria-pressed says whether it is on, so a screen reader hears the state, not the action
    plMute.classList.toggle('on', !muted); plMute.setAttribute('aria-pressed', !muted);
    $$('.mark').forEach(function (m) { m.classList.toggle('music', audible); });
    setAccent(playing && tr ? tr.tint : MINT);
    np.classList.toggle('muted', !audible);
    if (tr && tr !== lastTrack) {
      lastTrack = tr;
      var cov = M.cover(tr);
      var fill = function () {
        $('.np-cover', np).src = cov; $('.np-t', np).textContent = tr.title; $('.np-a', np).textContent = tr.artist;
        // radio songs are Apple Music previews: the card links to the song there
        np.classList.toggle('linked', !!tr.link);
        if (tr.link) { np.setAttribute('role', 'link'); np.tabIndex = 0; np.title = tr.title + ' on Apple Music'; }
        else { np.removeAttribute('role'); np.removeAttribute('tabindex'); np.removeAttribute('title'); }
      };
      // the card fades out and back in with the new song, as the radio is by then (a newer song cancels the wait)
      clearTimeout(swapT); swapT = 0;
      if (np.classList.contains('show') && !REDUCED) { np.classList.remove('show'); swapT = setTimeout(function () { swapT = 0; fill(); musicUI(); }, 380); }
      else fill();
    }
    if (!swapT) np.classList.toggle('show', playing && !!tr);
    // hidden, the card leaves the tab order and what a screen reader can reach
    np.inert = !np.classList.contains('show');
    if (audible && !heldByMusic && heroScene !== 'play') { heldByMusic = true; hero.hold('song'); $$('.chip', chips).forEach(function (c) { var on = c.dataset.scene === 'song'; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); }); }
    else if (!audible && heldByMusic) { heldByMusic = false; hero.release(); }
  }
  addEventListener('moomusic', function (e) { musicUI(e.detail.type); });
  function openSong(e) {
    var M = window.MooMusic, tr = M && M.track();
    if (!tr || !tr.link || !np.classList.contains('show') || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); window.open(tr.link, '_blank', 'noopener');
  }
  np.addEventListener('click', openSong); np.addEventListener('keydown', openSong);
  if (window.MooMusic && window.MooMusic.loaded) busy(window.MooMusic.loaded);
  plPlay.addEventListener('click', function () { var M = window.MooMusic; if (!M) return; if (M.playing()) M.pause(); else M.play(); });
  $('#pl-next').addEventListener('click', function () { if (window.MooMusic) window.MooMusic.next(); });
  plMute.addEventListener('click', function () { var M = window.MooMusic; if (!M) return; if (M.muted()) { M.unmute(); if (!M.playing()) M.play(); } else M.mute(); });

  /* ---------- the $15 reservation: the bar up top, and its panel after a waitlist signup, both gone once reservations close ---------- */
  // 11:59 pm ET on January 31, 2027 (EST is UTC-5)
  var VIP_CLOSE = Date.parse('2027-02-01T04:59:59Z'), vipOpen = Date.now() <= VIP_CLOSE, pop = $('#vip-pop');
  if (!vipOpen) { var bar = $('#vip-bar'); if (bar) bar.remove(); document.body.classList.remove('has-bar'); }
  if (pop) {
    // the close button, or a click on the dimmed page around the panel, closes it
    pop.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { pop.close(); return; }
      var r = pop.getBoundingClientRect();
      if (e.target === pop && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) pop.close();
    });
  }
  function vipPop() {
    if (!vipOpen || !pop || typeof pop.showModal !== 'function' || pop.open) return;
    // a beat after the board's moo, so the signup lands first
    setTimeout(function () { pop.showModal(); }, 900);
  }

  /* ---------- waitlist ---------- */
  var form = $('#wl-form'), msg = $('#wl-msg');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('#wl-email').value.trim(), btn = $('button', form);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'That email looks off.'; $('#wl-email').focus(); return; }
    btn.disabled = true; msg.textContent = '';
    // signups go to our own server (api.mooboard.co), which keeps every one and adds it to the mailing list
    var hp = form.querySelector('[name="hp"]');
    var send = fetch('https://api.mooboard.co/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, hp: hp ? hp.value : '' }) })
      .then(function (r) { if (!r.ok) throw new Error(r.status === 429 ? 'rate' : 'bad'); return 'sent'; });
    busy(send).then(function (how) {
      if (how === 'sent') { form.classList.add('done'); form.reset(); msg.textContent = "You're on the list. moo."; try { localStorage.setItem('moo-wl-pop', 'joined'); } catch (e) {} vipPop(); }
      else { form.classList.add('soon'); msg.textContent = 'Coming soon. The list opens any day now.'; }
      boards.wl.moo(); happy(btn);
    }, function () { msg.textContent = 'Could not send. Try again in a moment.'; })
      .then(function () { btn.disabled = false; });
  });

  /* ---------- still deciding: the shop's waitlist panel (js/shop.js), here too. Once per person on either page ---------- */
  (function () {
    var dp = $('#dc-pop'), f = $('#dc-form'), SEEN = 'moo-wl-pop', off = false;
    if (!dp || !f || typeof dp.showModal !== 'function') return;
    var input = $('#dc-email'), go = $('.btn', f), out = $('#dc-msg');
    function flag(v) { try { if (v) localStorage.setItem(SEEN, v); return localStorage.getItem(SEEN); } catch (e) { return null; } }
    go.disabled = false;   // off in the page until this can send
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { out.textContent = 'That email looks off.'; input.focus(); return; }
      go.disabled = true; out.textContent = '';
      fetch('https://api.mooboard.co/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, hp: f.querySelector('[name="hp"]').value }) })
        .then(function (r) { if (!r.ok) throw new Error('bad'); })
        .then(function () { flag('joined'); f.reset(); f.classList.add('done'); out.textContent = 'You\u2019re on the list. moo.'; }, function () { out.textContent = 'Could not send. Try again in a moment.'; })
        .then(function () { go.disabled = false; });
    });
    dp.addEventListener('click', function (e) {
      var r = dp.getBoundingClientRect();
      if (e.target.closest('[data-close]') || (e.target === dp && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom))) dp.close();
    });
    if (flag()) return;
    // someone on their way to the list or the shop is left alone
    document.addEventListener('click', function (e) { if (e.target.closest('a[href="#waitlist"], a[href^="shop"], a[href^="/shop"]')) off = true; });
    form.addEventListener('focusin', function () { off = true; });
    form.addEventListener('submit', function () { off = true; });
    function open() { if (off || $('dialog[open]')) return; off = true; flag('seen'); dp.showModal(); }
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      // a mouse on its way to the tabs
      var from = Date.now();
      document.addEventListener('mouseout', function (e) { if (!e.relatedTarget && e.clientY <= 0 && Date.now() - from >= 2000) open(); });
      return;
    }
    // phones never say when a page is closing: 12 seconds in view, then 2 seconds with no scrolling or tapping
    var seen = 0, moved = 0;
    ['scroll', 'touchstart', 'touchmove', 'touchend'].forEach(function (ev) { window.addEventListener(ev, function () { moved = Date.now(); }, { passive: true }); });
    var tick = setInterval(function () {
      if (off) { clearInterval(tick); return; }
      if (document.hidden) return;
      seen += 500;
      if (seen >= 12000 && Date.now() - moved >= 2000) open();
    }, 500);
  })();

  /* ---------- render stills (used until the scroll sequences exist) ---------- */
  $$('.stills').forEach(function (st) {
    var sec = st.closest('section'), first = $('img', st);
    if (!first) return;
    function ok() { sec.classList.add('has-stills'); if (ST) ST.refresh(); }
    if (first.complete && first.naturalWidth) ok(); else first.addEventListener('load', ok);
  });

  /* ---------- press it: the controls in 3d and a board doing what they do (js/controls.mjs), started near view ---------- */
  var controls = null;
  (function () {
    var sec = $('#press');
    if (!sec) return;
    var started = false;
    function begin() {
      if (started) return; started = true;
      var board = new MB.Board($('#ctl-board'), { scenes: ['time', 'weather', 'song', 'art', 'calendar', 'score'], onGlow: tileGlow(sec) });
      import(new URL('js/controls.mjs', document.baseURI).href).then(function (m) {
        return m.start({
          stage: $('.ctl-stage', sec), canvas: $('.ctl-canvas', sec), board: board, caption: $('.ctl-caption', sec),
          viewBtns: $$('.ctl-view', sec), bubbles: $$('.bubble', sec), reduced: REDUCED, frame: $('#ctl-bezel').dataset.frame
        });
      }).then(function (c) { controls = c; }).catch(function (e) { if (window.console) console.warn('controls:', e && e.message); });
    }
    if (window.IntersectionObserver) new IntersectionObserver(function (e, o) { if (e.some(function (x) { return x.isIntersecting; })) { o.disconnect(); begin(); } }, { rootMargin: '400px' }).observe(sec);
    else begin();
  })();

  /* ---------- size in cm or inches: inches in the US, a click switches every size on the page ---------- */
  (function () {
    var sizes = $$('.stat-size, .stat-thin');
    if (!sizes.length) return;
    var lang = (navigator.language || '').toUpperCase(), inch = /-(US|LR|MM)$/.test(lang);
    try { var kept = localStorage.getItem('moo-units'); if (kept) inch = kept === 'in'; } catch (e) {}
    function show() {
      sizes.forEach(function (el) {
        var v = el.dataset[inch ? 'in' : 'cm'].split('|'), u = v.pop();
        $('.v1', el).textContent = v[0]; if (v[1]) $('.v2', el).textContent = v[1];
        $('.u', el).textContent = u;
        el.setAttribute('aria-label', (el.classList.contains('stat-size') ? 'Size ' : 'Thickness ') + v.join(' by ') + ' ' + (u === 'in' ? 'inches' : u === 'cm' ? 'centimeters' : 'millimeters') + ', switch to ' + (inch ? 'metric' : 'inches'));
      });
    }
    sizes.forEach(function (el) { el.addEventListener('click', function () { inch = !inch; try { localStorage.setItem('moo-units', inch ? 'in' : 'cm'); } catch (e) {} show(); }); });
    show();
  })();

  /* ---------- scroll-scrubbed render sequences: js/seq.js ---------- */
  var seqs = {};
  addEventListener('resize', function () { Object.keys(seqs).forEach(function (k) { seqs[k].redraw(); }); });

  /* ---------- nav ---------- */
  // solid once the page has scrolled, with motion or without (the white wordmark needs it over the light sections)
  var nav = $('#nav');
  function navSolid() { nav.classList.toggle('solid', scrollY > 40); }
  addEventListener('scroll', navSolid, { passive: true });
  navSolid();

  /* ---------- motion ---------- */
  // the story board follows the scroll only once the sequences are in, so it never sets off before one that holds it
  var storyST = null, seqsIn = false, lastScene = 'combo';
  function storyScene(p) {
    if (!seqsIn) return;
    // over the sequence: the real time as the camera settles, then the lyrics
    var sc = seqs.hero && seqs.hero.spec.screen ? (p < .7 ? 'time' : 'combo') : p < .36 ? 'time' : p < .7 ? 'combo' : 'weather';
    if (sc !== lastScene) { lastScene = sc; story.go(sc); }
  }
  function initMotion() {
    gsap.registerPlugin(ST);
    // whatever is already on screen when motion starts (a deep link, a restored position) stays as it is
    var shown = $$('[data-reveal], .tile, #app-row li, .tag').filter(function (el) { var r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    function unseen(el) { return shown.indexOf(el) < 0; }
    var lenis = null;
    if (window.Lenis && !TOUCH) {
      var appRow = $('#app-row');
      lenis = new window.Lenis({
        lerp: .1, smoothWheel: true,
        // a mostly sideways swipe over the apps strip scrolls the strip, not the page
        virtualScroll: function (e) { return !(Math.abs(e.deltaX) > Math.abs(e.deltaY) && appRow.contains(e.event.target)); }
      });
      lenis.on('scroll', ST.update);
      gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      gsap.ticker.lagSmoothing(0);
    }
    function scrollTo(y) { if (lenis) lenis.scrollTo(y, { duration: 1.2 }); else window.scrollTo({ top: y, behavior: 'smooth' }); }
    $$('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href'), t = $(id);
        // a click meant for a new tab or window stays the browser's
        if (!t || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault(); scrollTo(t.getBoundingClientRect().top + scrollY);
        // as a native jump would, the url names the section and the next tab starts from it
        if (location.hash !== id) history.pushState(null, '', id);
        if (!t.hasAttribute('tabindex')) t.tabIndex = -1;
        t.focus({ preventScroll: true });
      });
    });

    // nav: slides away on the way down, back on the way up
    var lastY = 0;
    ST.create({ start: 0, end: 'max', onUpdate: function (self) {
      var y = self.scroll();
      // (the last small steps of a smooth scroll keep it as it is)
      if (y > 400 && y > lastY + 2) nav.classList.add('hide');
      else if (y <= 400 || y < lastY - 2) nav.classList.remove('hide');
      lastY = y;
    } });

    // hero intro: "mood board" drops its d and becomes mooboard
    var d = $('.pun .d'), gap = $('.pun .gap'), intro = gsap.timeline({ delay: .15 });
    // the words rise in only while the head script still hides them (a load slower than 3 s shows them, then the d drops)
    if (root.classList.contains('intro')) {
      intro.from('.pun .w, .pun .d', { yPercent: 60, opacity: 0, duration: .9, stagger: .08, ease: 'back.out(1.8)' })
        .from('[data-hero]', { y: 40, opacity: 0, duration: 1, stagger: .1, ease: 'power3.out', clearProps: 'transform' }, '-=.5');
    }
    root.classList.remove('intro', 'intro-late');
    // the widths are read just before the drop, once the display font is in
    intro.call(function () { gsap.set([d, gap], { width: function (i, el) { return el.getBoundingClientRect().width; } }); }, null, 1.45)
      .to(d, { rotation: 38, duration: .35, ease: 'power1.inOut' }, 1.5)
      .to(d, { rotation: 8, duration: .25, ease: 'power1.inOut' })
      .to(d, { y: '120%', rotation: 70, opacity: 0, duration: .6, ease: 'power2.in' })
      .to([d, gap], { width: 0, duration: .55, ease: 'power3.inOut' }, '-=.35')
      .fromTo('.pun', { scale: 1 }, { scale: 1.04, duration: .18, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '-=.1');

    // hero parallax + tilt
    gsap.to('.dotfield', { yPercent: 18, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    // parallax lives on wrappers so it never fights the intro tweens on the same elements (that caused the board to jump)
    gsap.fromTo('.stage-par', { y: 0, scale: 1 }, { y: 60, scale: .95, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.fromTo('.pun-par', { y: 0, opacity: 1 }, { y: -60, opacity: .2, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    if (matchMedia('(pointer: fine)').matches) {
      var tilt = $('#hero-tilt');
      $('.hero').addEventListener('pointermove', function (e) {
        var x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
        tilt.style.transform = 'rotateY(' + (x * 10).toFixed(2) + 'deg) rotateX(' + (-y * 8).toFixed(2) + 'deg)';
      });
      $('.hero').addEventListener('pointerleave', function () { tilt.style.transform = ''; });
    }

    // story: pinned from the start, as deep links and restored positions count on its length
    var caps = $$('#story .cap'), bar = $('#story .progress i');
    gsap.set('#story .spin', { rotateX: 58, rotateZ: -10, scale: .8, y: 40 });
    var storyTl = gsap.timeline({
      scrollTrigger: {
        trigger: '#story', start: 'top top', end: '+=260%', pin: '#story .pin', scrub: .6,
        onUpdate: function (self) {
          var p = self.progress;
          if (seqs.hero) seqs.hero.set(p);
          bar.style.transform = 'scaleX(' + p.toFixed(3) + ')';
          storyScene(p);
        }
      }
    });
    storyST = storyTl.scrollTrigger;
    // the 3d board turns until a sequence takes its place (the fallback is hidden from then on)
    gsap.set('#story .spin', { transformOrigin: '64% 50%' });
    storyTl.to('#story .spin', { rotateX: 0, rotateZ: 0, scale: 1, y: 0, duration: .34, ease: 'power2.out' }, 0)
      .to('#story .spin', { scale: 2.3, duration: .2, ease: 'power2.inOut' }, .38)
      .to('#story .spin', { scale: 1, rotateY: -12, duration: .18, ease: 'power2.inOut' }, .6)
      .to('#story .spin', { rotateY: 10, rotateX: 6, scale: .94, duration: .22, ease: 'sine.inOut' }, .78);
    storyTl.to(caps[0], { opacity: 0, y: -30, duration: .08 }, .3)
      .fromTo(caps[1], { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .08 }, .38)
      .to(caps[1], { opacity: 0, y: -30, duration: .08 }, .64)
      .fromTo(caps[2], { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .08 }, .72)
      .to({}, { duration: .2 }, .8);

    $$('.card img').forEach(function (im) {
      gsap.to(im, { scale: 1, yPercent: 4, ease: 'none', scrollTrigger: { trigger: im.parentNode, start: 'top bottom', end: 'bottom top', scrub: true } });
    });

    // reveals
    $$('[data-reveal]').filter(unseen).forEach(function (el) {
      gsap.from(el, { y: 60, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
    });
    var tiles = $$('.tile').filter(unseen), apps = $$('#app-row li').filter(unseen);
    if (tiles.length) {
      // the css hover transition stays off while gsap moves them, and the hover lift is theirs again once they land
      gsap.set(tiles, { y: 90, opacity: 0, rotate: function (i) { return i % 2 ? 2 : -2; }, transition: 'none' });
      ST.batch(tiles, {
        start: 'top 92%',
        onEnter: function (b) { gsap.to(b, { y: 0, opacity: 1, rotate: 0, duration: .9, stagger: .09, ease: 'back.out(1.4)', clearProps: 'transform,transition' }); }
      });
    }
    if (apps.length) gsap.from(apps, { y: 70, opacity: 0, rotate: function (i) { return i % 2 ? 8 : -8; }, duration: .8, stagger: .07, ease: 'back.out(1.7)', scrollTrigger: { trigger: '#app-row', start: 'top 88%' } });
    if (unseen($('.shows .big'))) gsap.from('.shows .big em', { x: 80, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: '.shows .big', start: 'top 85%' } });

    // numbers count up
    $$('[data-count]').forEach(function (el) {
      var end = +el.dataset.count, o = { v: 0 };
      ST.create({ trigger: el, start: 'top 90%', once: true, onEnter: function () {
        gsap.to(o, { v: end, duration: 1.6, ease: 'power3.out', onUpdate: function () {
          var v = Math.round(o.v); el.textContent = el.dataset.format === 'comma' ? v.toLocaleString('en-US') : v;
        } });
      } });
    });
    if (unseen($('.tag'))) gsap.from('.tag', { scale: 0, duration: .8, ease: 'back.out(2.5)', scrollTrigger: { trigger: '.wl-price', start: 'top 85%' } });
    gsap.from('.foot-mark', { y: 40, rotate: -15, duration: 1, ease: 'elastic.out(1, .5)', scrollTrigger: { trigger: '.foot', start: 'top 95%' } });
  }

  // the CSS matrix3d that takes a w x h box onto four points (top-left, top-right, bottom-right, bottom-left), the
  // square to quad projective map scaled to the box
  function warp(p, w, h) {
    var x0 = p[0][0], y0 = p[0][1], x1 = p[1][0], y1 = p[1][1], x2 = p[2][0], y2 = p[2][1], x3 = p[3][0], y3 = p[3][1];
    var dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    var den = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / den, k = (dx1 * dy3 - dx3 * dy1) / den;
    var a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
    return 'matrix3d(' + [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].join(',') + ')';
  }

  // the story's sequence joins once it has loaded
  function attachStory() {
    var storySeq = seqs.hero, scr = storySeq && storySeq.spec.screen;
    seqsIn = true;
    if (scr) {
      // the live board takes over the rendered LED face once the camera settles
      var live = $('#story .seq-live');
      live.appendChild($('#story-board'));
      // hidden, as .seq-live starts in css, until a frame shows it (a landing past the story starts it at the end)
      storyLive = 0;
      // with corners: the board at a fixed size, warped onto the face's four corners in each frame (a CSS
      // perspective transform, so a scrub never relayouts it); without: placed on rect
      var BW = 1280, BH = 320, liveKey = '';
      if (scr.corners) { live.style.left = live.style.top = '0'; live.style.width = BW + 'px'; live.style.height = BH + 'px'; live.style.transformOrigin = '0 0'; }
      storySeq.onDraw = function (j) {
        var r = storySeq.rect, c = scr.corners && scr.corners[j], key = j + '|' + r.x + '|' + r.y + '|' + r.w + '|' + r.h;
        if (key !== liveKey) {
          liveKey = key;
          if (c) live.style.transform = warp(c.map(function (pt) { return [r.x + pt[0] * r.w, r.y + pt[1] * r.h]; }), BW, BH);
          else if (!scr.corners) {
            var q = scr.rect;
            live.style.left = (r.x + q[0] * r.w) + 'px'; live.style.top = (r.y + q[1] * r.h) + 'px';
            live.style.width = ((q[2] - q[0]) * r.w) + 'px'; live.style.height = ((q[3] - q[1]) * r.h) + 'px';
          }
        }
        // from the frame the face lights up (manifest screen.from), faded in over 4 frames; written only when it
        // changes, and the board stops drawing while it is hidden
        var op = Math.max(0, Math.min(1, (j - scr.from + 2) / 4));
        if (op !== storyLive) { storyLive = op; live.style.opacity = op; }
      };
    }
    if (storySeq && storyST) storySeq.set(storyST.progress);
    if (storySeq) storySeq.redraw();
    if (storyST) storyScene(storyST.progress);
  }

  if (ANIM) {
    try { initMotion(); } catch (e) { root.classList.add('no-anim'); root.classList.remove('intro', 'intro-late'); setTimeout(function () { throw e; }); }
  }
  busy(Promise.all([
    new Promise(function (res) { if (document.readyState === 'complete') res(); else addEventListener('load', res); }),
    document.fonts ? document.fonts.ready : null
  ]));
  var boot = busy(ANIM && window.MooSeq ? window.MooSeq.load().then(function (s) { seqs = s; heroTurn($('#hero-bezel').dataset.frame); }) : Promise.resolve());
  // with a sequence or without, the story board follows the scroll from here
  boot.then(attachStory, attachStory);
  boot.then(function () {
    if (ANIM && params.has('y')) setTimeout(function () { window.scrollTo(0, +params.get('y')); ST.update(); }, 300);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (ST) ST.refresh(); });
    // draw each sequence's current frame once layout has settled
    requestAnimationFrame(function () { Object.keys(seqs).forEach(function (k) { seqs[k].redraw(); }); });
  });
})();
