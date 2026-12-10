// Microsoft Clarity, cookieless
(function (c, l, a, r, i, t, y) {
  // honor Do Not Track, GPC
  var n = navigator;
  if (n.globalPrivacyControl || n.doNotTrack === '1' || c.doNotTrack === '1') return;
  c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
  t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
  y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
  // no cookies, no ads
  c[a]('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' });
})(window, document, 'clarity', 'script', 'zr0p7v1cjo');
