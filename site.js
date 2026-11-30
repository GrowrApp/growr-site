/*
 * Small helpers for the text pages (privacy, terms, support...).
 * - "Back" returns to the page you came from on this site, or to the home page.
 * - Contents links scroll without adding history entries, so the browser's
 *   Back button leaves the page instead of stepping through its sections.
 */
(function () {
  'use strict';
  var back = document.querySelector('[data-back]');
  if (back) {
    back.addEventListener('click', function (e) {
      var ref = document.referrer;
      if (ref && ref.indexOf(location.origin + '/') === 0 && history.length > 1) {
        e.preventDefault();
        history.back();
      }
    });
  }
  document.querySelectorAll('.read a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href').slice(1);
      var t = id && document.getElementById(id);
      if (!t) return;
      e.preventDefault();
      var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
      t.focus({ preventScroll: true });
      history.replaceState(null, '', '#' + id);
    });
  });
})();
