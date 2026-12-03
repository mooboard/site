/* the footer cow's pupils follow the pointer, as on the home page */
(function () {
  'use strict';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(pointer: fine)').matches) return;
  var eyes = [];
  Array.prototype.forEach.call(document.querySelectorAll('.foot-mark .mark'), function (svg) {
    var half = svg.viewBox.baseVal.width / 2, sides = {};
    Array.prototype.forEach.call(svg.querySelectorAll('.pupil'), function (c) {
      var x = +c.getAttribute('cx'), y = +c.getAttribute('cy'), s = x < half ? 'l' : 'r';
      (sides[s] = sides[s] || { svg: svg, cells: [], at: '0,0' }).cells.push({ el: c, cx: x, cy: y });
    });
    Object.keys(sides).forEach(function (s) {
      var e = sides[s], sum = function (k) { return e.cells.reduce(function (t, c) { return t + c[k]; }, 0); };
      e.cx = sum('cx') / e.cells.length; e.cy = sum('cy') / e.cells.length;
      eyes.push(e);
    });
  });
  if (!eyes.length) return;
  // one LED step, the whole pupil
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
    eyes.forEach(function (e) {
      var m = e.svg.getScreenCTM();
      if (!m) return;
      var r = e.svg.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      var ex = m.a * e.cx + m.c * e.cy + m.e, ey = m.b * e.cx + m.d * e.cy + m.f, step = 4 * Math.hypot(m.a, m.b);
      var dx = x - ex, dy = y - ey;
      if (Math.hypot(dx, dy) < step * 2) return pupilTo(e, 0, 0);
      var s = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
      pupilTo(e, Math.round(Math.cos(s)), Math.round(Math.sin(s)));
    });
  }
  var raf = 0, px = 0, py = 0;
  addEventListener('pointermove', function (e) {
    px = e.clientX; py = e.clientY;
    if (!raf) raf = requestAnimationFrame(function () { raf = 0; lookAt(px, py); });
  });
  // for screenshots
  window.MooFootLook = lookAt;
})();
