/* The board at the top of the shop: the logs fade in and catch, then the screens from the ads and the logo, which dims to black. Then around again.
   shop/img/screens.webp is a strip of 128x32 pictures. Each scene lists the pictures it shows, 10 a second. */
(function () {
  'use strict';
  var led = document.querySelector('[data-reel]');
  if (!led || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var SCENES = [[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39],[40,40,41,41,41,41,41,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56],[57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77],[78,78,78,78,78,78,78,78,78,78,78,78,78,78,78,78,78,78,78,78],[79,79,79,79,79,79,79,79,79,80,80,80,80,80,80,80,80,80,80],[81,81,81,81,81,81,82,83,84,84,85,86,87,88,89,89,90,90,90,90,90,90,90,90,90,90,91,91,91],[92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112],[113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133],[134,135,135,135,135,135,134,134,134,134,134,135,135,135,135,135,134,134,134],[136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,151,152,153,153,153,153,153,153,153,153,153,153]];
  var W = 128, H = 32, K = 8, STEP = 100, SLIDE = 320, IN = 1100, FADE = 1100, DARK = 500;
  var make = function (cls) { var c = document.createElement('canvas'); c.width = W * K; c.height = H * K; c.className = cls; c.setAttribute('aria-hidden', 'true'); return c; };
  var glow = make('led-glow'), dots = make('led-dots'), mask = make(''), g = glow.getContext('2d'), d = dots.getContext('2d'), m = mask.getContext('2d');
  m.fillStyle = '#07080a'; m.fillRect(0, 0, W * K, H * K);                 // the face, with a hole for every LED
  m.globalCompositeOperation = 'destination-out'; m.beginPath();
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { m.moveTo(x * K + K / 2 + K * .42, y * K + K / 2); m.arc(x * K + K / 2, y * K + K / 2, K * .42, 0, 7); }
  m.fill();

  // the first time around starts just before the fire catches
  var strip = new Image(), scene = 0, since = -1400, clock = 0, last = 0, seen = true, raf = 0;
  var pic = function (c, i, dy) { c.drawImage(strip, 0, i * H, W, H, 0, dy * K, W * K, H * K); };
  function draw(t) {
    var s = SCENES[scene], end = s.length * STEP, tail = scene === SCENES.length - 1 ? FADE + DARK : 0;
    if (t >= end + tail) { scene = (scene + 1) % SCENES.length; since = clock; return draw(0); }
    var up = scene && t < SLIDE ? Math.round(H * (1 - Math.pow(1 - t / SLIDE, 3))) : H, prev = SCENES[scene - 1];
    [g, d].forEach(function (c) {
      c.globalAlpha = 1; c.fillStyle = '#060508'; c.fillRect(0, 0, W * K, H * K); c.imageSmoothingEnabled = false;
      if (t > end) c.globalAlpha = Math.max(0, 1 - (t - end) / FADE);       // the logo dims to black
      if (!scene && t < IN) c.globalAlpha = t / IN;                         // the logs fade in
      if (up < H) pic(c, prev[prev.length - 1], -up);                       // the old screen slides up and out
      pic(c, s[Math.min(s.length - 1, Math.floor(t / STEP))], H - up);
      c.globalAlpha = 1;
    });
    d.drawImage(mask, 0, 0);
  }
  function tick(now) {
    raf = 0; clock += Math.min(100, now - (last || now)); last = now; draw(clock - since); run();
  }
  function run() { if (!raf && seen && !document.hidden) raf = requestAnimationFrame(tick); }
  function wake() { last = 0; run(); }
  strip.onload = function () {
    draw(1400); led.appendChild(dots); led.appendChild(glow); run();
    document.addEventListener('visibilitychange', wake);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; wake(); }).observe(led);
  };
  strip.src = led.getAttribute('data-reel');
})();
