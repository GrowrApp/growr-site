/*
 * Home page motion: scroll reveals, count-ups, card spotlight and the
 * phone demo, which plays by itself and turns into a working copy of the
 * workout screen once touched. Without JS the page shows a static mockup.
 */
(function () {
  'use strict';

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;

  // ---- scroll reveal ------------------------------------------------------
  var revealed = document.querySelectorAll('[data-reveal], .split, .showcase .card');
  if (reduce || !('IntersectionObserver' in window)) {
    revealed.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        if (e.target.querySelector('[data-count]')) countUp(e.target);
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    revealed.forEach(function (el) { io.observe(el); });
    // A fast jump can skip an element without it ever intersecting; reveal
    // anything that is already above the fold.
    var pending = false;
    window.addEventListener('scroll', function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        revealed.forEach(function (el) {
          if (el.classList.contains('in')) return;
          if (el.getBoundingClientRect().top < innerHeight * 0.9) {
            el.classList.add('in');
            if (el.querySelector('[data-count]')) countUp(el);
            io.unobserve(el);
          }
        });
      });
    }, { passive: true });
  }

  // ---- count-up -----------------------------------------------------------
  function countUp(scope) {
    scope.querySelectorAll('[data-count]').forEach(function (el) {
      var to = parseFloat(el.getAttribute('data-count'));
      var dec = parseInt(el.getAttribute('data-decimals') || '0', 10);
      var dur = 1100, t0 = null;
      function fmt(v) {
        return v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      }
      function step(now) {
        if (t0 === null) t0 = now;
        var p = Math.min(1, (now - t0) / dur);
        var e = 1 - Math.pow(1 - p, 4);
        el.textContent = fmt(to * e);
        if (p < 1) requestAnimationFrame(step);
      }
      el.textContent = fmt(0);
      requestAnimationFrame(step);
    });
  }

  // ---- spotlight + tilt (fine pointers only) ------------------------------
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('.spot, .tilt').forEach(function (el) {
      el.addEventListener('pointermove', function (ev) {
        var r = el.getBoundingClientRect();
        var x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
        el.style.setProperty('--x', (x * 100).toFixed(1) + '%');
        el.style.setProperty('--y', (y * 100).toFixed(1) + '%');
        if (el.classList.contains('tilt')) {
          el.style.setProperty('--rx', ((0.5 - y) * 4).toFixed(2) + 'deg');
          el.style.setProperty('--ry', ((x - 0.5) * 5).toFixed(2) + 'deg');
        }
      });
      el.addEventListener('pointerleave', function () {
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      });
    });
  }

  // ---- header state -------------------------------------------------------
  var header = document.querySelector('header.site');
  function onScroll() { header.classList.toggle('scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ---- phone demo ---------------------------------------------------------
  // Plays by itself until the visitor touches it, then it is a small working
  // copy of the app's workout screen: check sets, change kg and reps, add a
  // set, run the rest timer (-15 / +15 / Skip, tap to pause), get a record
  // pop-up and finish the workout. Nothing leaves the page.
  var phone = document.querySelector('.phone');
  if (!phone) return;
  var $ = function (id) { return document.getElementById(id); };
  var body = phone.querySelector('.ph-body');
  var bar = $('ph-bar'), doneEl = $('ph-done'), totalEl = $('ph-total');
  var rest = $('ph-rest'), restFill = $('ph-rest-line'), restTime = $('ph-rest-time');
  var restWord = $('ph-rest-word'), restPause = $('ph-rest-pause');
  var toast = $('ph-toast'), live = $('ph-live'), hint = $('ph-hint');
  var pad = $('ph-pad'), padLabel = $('ph-pad-label'), padVal = $('ph-pad-val');
  var sum = $('ph-sum'), elapsed = $('ph-elapsed');
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  var DOTS = '<svg viewBox="0 0 24 24" class="dots" aria-hidden="true"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></svg>';
  var PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

  function fresh() {
    return [
      { name: 'Bench Press', target: '3 &times; 6&ndash;8', rest: 150,
        prev: [[90, 8], [90, 7], [90, 6]], sets: [[90, 8], [90, 8], [92.5, 6]] },
      { name: 'Barbell Row', target: '3 &times; 8&ndash;10', rest: 120,
        prev: [[70, 10], [70, 9], [70, 9]], sets: [[72.5, 10], [72.5, 9], [72.5, 9]] }
    ].map(function (ex) {
      ex.sets = ex.sets.map(function (s) { return { w: s[0], r: s[1], done: false, pr: false }; });
      return ex;
    });
  }
  var exs, interactive = false, prCount = 0;
  function kg(w) { return (Math.round(w * 10) / 10).toString(); }
  function mmss(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function say(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); }

  // ---- render -----------------------------------------------------------
  function build() {
    // The rest strip lives inside the list while it runs; keep it out of the rebuild.
    if (body.contains(rest)) body.after(rest);
    var h = '';
    exs.forEach(function (ex, e) {
      var rm = Math.floor(ex.rest / 60) + ':' + ('0' + ex.rest % 60).slice(-2);
      h += '<div class="ph-ex-block" data-e="' + e + '"><div class="ph-ex"><div><b>' + ex.name + '</b><span>Target ' + ex.target +
        ' &middot; Rest ' + rm + ' &middot; <i class="ph-cnt">0</i>/' + ex.sets.length + ' sets</span></div>' + DOTS + '</div>' +
        '<div class="ph-row ph-labels" aria-hidden="true"><span>Set</span><span>Previous</span><span>kg</span><span>Reps</span><span class="c">' + CHECK + '</span></div>';
      ex.sets.forEach(function (s, i) {
        var p = ex.prev[i];
        var n = i + 1, who = ex.name + ' set ' + n;
        h += '<div class="ph-row set" data-e="' + e + '" data-i="' + i + '"><span class="n">' + n + '<small>PR</small></span>' +
          '<span class="prev">' + (p ? kg(p[0]) + ' &times; ' + p[1] : '&ndash;') + '</span>' +
          '<button type="button" class="f" data-k="w" aria-label="' + who + ' weight, ' + kg(s.w) + ' kg">' + kg(s.w) + '</button>' +
          '<button type="button" class="f" data-k="r" aria-label="' + who + ' reps, ' + s.r + '">' + s.r + '</button>' +
          '<button type="button" class="chk" aria-pressed="false" aria-label="Complete ' + who + '">' + CHECK + '</button></div>';
      });
      h += '<button type="button" class="ph-add" data-e="' + e + '">' + PLUS + 'Add set</button></div>';
    });
    body.innerHTML = h;
    sync(true);
  }
  function rowEl(e, i) { return body.querySelector('.ph-row.set[data-e="' + e + '"][data-i="' + i + '"]'); }
  function sync(quiet) {
    var done = 0, total = 0;
    exs.forEach(function (ex, e) {
      var c = 0;
      ex.sets.forEach(function (s, i) {
        total++; if (s.done) { done++; c++; }
        var row = rowEl(e, i);
        if (!row) return;
        if (row.classList.contains('done') !== s.done) {
          row.classList.toggle('done', s.done);
          if (quiet) row.classList.add('still'); else row.classList.remove('still');
        }
        row.toggleAttribute('data-pr', s.pr);
        row.querySelector('.chk').setAttribute('aria-pressed', s.done ? 'true' : 'false');
        var f = row.querySelectorAll('.f');
        f[0].textContent = kg(s.w); f[1].textContent = s.r;
        var who = ex.name + ' set ' + (i + 1);
        f[0].setAttribute('aria-label', who + ' weight, ' + kg(s.w) + ' kg');
        f[1].setAttribute('aria-label', who + ' reps, ' + s.r);
      });
      body.querySelector('.ph-ex-block[data-e="' + e + '"] .ph-cnt').textContent = c;
    });
    doneEl.textContent = done; totalEl.textContent = total;
    bar.style.transform = 'scaleX(' + (total ? done / total : 0) + ')';
  }

  // ---- records: weight record, or more reps at a weight you have done -----
  function checkPr(ex, i) {
    var s = ex.sets[i];
    var hist = ex.prev.map(function (p) { return { w: p[0], r: p[1] }; })
      .concat(ex.sets.filter(function (x, j) { return x.done && j !== i; }));
    var top = hist.reduce(function (a, x) { return x.w > a.w || (x.w === a.w && x.r > a.r) ? x : a; }, { w: 0, r: 0 });
    if (s.w > top.w) return { kind: 'weight', was: top };
    var same = hist.filter(function (x) { return x.w === s.w; });
    var best = same.reduce(function (a, x) { return x.r > a.r ? x : a; }, { w: s.w, r: 0 });
    if (same.length && s.r > best.r) return { kind: 'rep', was: best };
    return null;
  }
  var toastT = 0;
  function showToast(ex, s, pr) {
    toast.querySelector('em').textContent = pr.kind === 'weight' ? 'New weight record' : 'New rep record';
    toast.querySelector('b').textContent = ex.name;
    toast.querySelector('small').textContent = kg(s.w) + ' kg × ' + s.r + ' · was ' + kg(pr.was.w) + ' kg × ' + pr.was.r;
    toast.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toast.classList.remove('on'); }, interactive ? 4000 : 2600);
  }

  // ---- rest timer: counts down from an end time, like the app -------------
  var R = { on: false, total: 0, left: 0, paused: false, last: 0, speed: 1 }, raf = 0;
  function restRender() {
    restFill.style.transform = 'scaleX(' + (R.total ? Math.max(0, R.left / R.total) : 0).toFixed(4) + ')';
    restTime.textContent = mmss(R.left);
    rest.classList.toggle('paused', R.paused);
    restWord.textContent = R.paused ? 'paused' : 'rest';
    restPause.setAttribute('aria-label', (R.paused ? 'Resume' : 'Pause') + ' rest timer, ' + mmss(R.left) + ' left');
  }
  function loop(now) {
    if (!R.on) return;
    if (!R.paused) R.left -= (now - R.last) / 1000 * R.speed;
    R.last = now;
    if (R.left <= 0) { stopRest(true); return; }
    restRender();
    raf = requestAnimationFrame(loop);
  }
  function startRest(row, secs) {
    row.after(rest);
    R.on = true; R.total = R.left = secs; R.paused = false; R.last = performance.now();
    rest.classList.add('on');
    restRender();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function stopRest(ended) {
    R.on = false; cancelAnimationFrame(raf);
    rest.classList.remove('on');
    if (ended && interactive) say('Rest is over.');
  }

  // ---- actions ------------------------------------------------------------
  function toggle(e, i, auto) {
    var ex = exs[e], s = ex.sets[i];
    s.done = !s.done;
    var pr = s.done ? checkPr(ex, i) : null;
    s.pr = !!pr;
    if (pr) prCount++;
    sync(false);
    var row = rowEl(e, i);
    if (s.done) {
      if (navigator.vibrate && !auto) try { navigator.vibrate(10); } catch (x) {}
      startRest(row, ex.rest);
      if (pr) showToast(ex, s, pr);
      if (!auto) say('Set ' + (i + 1) + ' logged. Rest ' + mmss(ex.rest) + (pr ? '. New record.' : '.'));
    } else {
      if (R.on && rest.previousElementSibling === row) stopRest(false);
      if (!auto) say('Set ' + (i + 1) + ' unchecked.');
    }
  }

  var sel = null;
  function openPad(btn) {
    var row = btn.closest('.ph-row'), e = +row.dataset.e, i = +row.dataset.i, k = btn.dataset.k;
    closePad(true);
    sel = { e: e, i: i, k: k, btn: btn };
    btn.classList.add('sel');
    padLabel.textContent = (k === 'w' ? 'Weight' : 'Reps') + ' · ' + exs[e].name + ' set ' + (i + 1);
    padRender();
    pad.hidden = false;
    requestAnimationFrame(function () { pad.classList.add('on'); });
    pad.querySelector('[data-step="1"]').focus({ preventScroll: true });
  }
  function padRender() {
    var s = exs[sel.e].sets[sel.i];
    padVal.textContent = sel.k === 'w' ? kg(s.w) + ' kg' : s.r + ' reps';
  }
  function step(d) {
    var s = exs[sel.e].sets[sel.i];
    if (sel.k === 'w') s.w = Math.max(0, Math.min(500, s.w + d * 2.5));
    else s.r = Math.max(0, Math.min(99, s.r + d));
    padRender(); sync(true);
  }
  function closePad(keepFocus) {
    if (!sel) return;
    var btn = rowEl(sel.e, sel.i);
    btn = btn && btn.querySelector('.f[data-k="' + sel.k + '"]');
    if (btn) { btn.classList.remove('sel'); if (!keepFocus) btn.focus({ preventScroll: true }); }
    sel = null;
    pad.classList.remove('on'); pad.hidden = true;
  }
  function addSet(e) {
    var ex = exs[e], last = ex.sets[ex.sets.length - 1];
    if (ex.sets.length >= 8) return;
    ex.sets.push({ w: last ? last.w : 20, r: last ? last.r : 8, done: false, pr: false });
    var restHere = R.on ? rest.previousElementSibling : null;
    var keep = restHere && restHere.dataset.e !== undefined ? [restHere.dataset.e, restHere.dataset.i] : null;
    build();
    if (keep && R.on) rowEl(keep[0], keep[1]).after(rest);
    var rows = body.querySelectorAll('.ph-row.set[data-e="' + e + '"]');
    rows[rows.length - 1].querySelector('.chk').focus({ preventScroll: true });
    rows[rows.length - 1].scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    say('Set ' + ex.sets.length + ' added.');
  }
  function finish() {
    closePad(true); stopRest(false); toast.classList.remove('on');
    var sets = 0, vol = 0;
    exs.forEach(function (ex) { ex.sets.forEach(function (s) { if (s.done) { sets++; vol += s.w * s.r; } }); });
    $('ph-sum-sub').textContent = 'Upper B · ' + elapsed.textContent;
    $('ph-sum-sets').textContent = sets;
    $('ph-sum-vol').textContent = Math.round(vol).toLocaleString('en-US');
    $('ph-sum-prs').textContent = exs.reduce(function (n, ex) { return n + ex.sets.filter(function (s) { return s.pr && s.done; }).length; }, 0);
    sum.hidden = false;
    requestAnimationFrame(function () { sum.classList.add('on'); });
    $('ph-sum-h').focus({ preventScroll: true });
  }
  function reset() {
    sum.classList.remove('on'); sum.hidden = true;
    stopRest(false); toast.classList.remove('on'); closePad(true);
    exs = fresh(); prCount = 0; build();
    clockStart = Date.now(); clockBase = 0; tickClock();
    var first = body.querySelector('.chk'); if (first) first.focus({ preventScroll: true });
  }

  // ---- elapsed clock --------------------------------------------------------
  var clockBase = 24 * 60 + 18, clockStart = Date.now();
  function tickClock() { elapsed.textContent = mmss(clockBase + (Date.now() - clockStart) / 1000 - 0.5); }
  setInterval(tickClock, 1000);

  // ---- auto-play until the first touch -----------------------------------
  var timer = 0, visible = true, playI = 0;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }, { threshold: 0.2 }).observe(phone);
  }
  var order = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]];
  function play() {
    if (interactive) return;
    if (!visible || document.hidden) { timer = setTimeout(play, 400); return; }
    if (playI < order.length) {
      toggle(order[playI][0], order[playI][1], true);
      playI++;
      timer = setTimeout(play, 2100);
    } else {
      timer = setTimeout(function () {
        stopRest(false); exs = fresh(); build(); playI = 0; timer = setTimeout(play, 900);
      }, 1800);
    }
  }
  function takeOver() {
    if (interactive) return;
    interactive = true;
    clearTimeout(timer);
    R.speed = 1;
    phone.classList.add('live');
    if (hint) hint.hidden = true;
  }

  // ---- events ---------------------------------------------------------------
  phone.addEventListener('pointerdown', takeOver, true);
  phone.addEventListener('keydown', function (ev) {
    takeOver();
    if (ev.key === 'Escape' && sel) { ev.preventDefault(); closePad(false); }
  }, true);
  phone.addEventListener('click', function (ev) {
    var t = ev.target.closest('button');
    if (!t || !phone.contains(t)) return;
    takeOver();
    if (t.classList.contains('chk')) { var r = t.closest('.ph-row'); closePad(true); toggle(+r.dataset.e, +r.dataset.i); }
    else if (t.classList.contains('f')) { if (sel && sel.btn === t) closePad(false); else openPad(t); }
    else if (t.dataset.step) step(+t.dataset.step);
    else if (t.id === 'ph-pad-done') closePad(false);
    else if (t.classList.contains('ph-add')) addSet(+t.dataset.e);
    else if (t.dataset.rest === 'skip') { stopRest(false); say('Rest skipped.'); }
    else if (t.dataset.rest) { R.left = Math.max(1, R.left + +t.dataset.rest); R.total = Math.max(R.total, R.left); restRender(); say('Rest ' + mmss(R.left) + '.'); }
    else if (t.id === 'ph-rest-pause') { R.paused = !R.paused; R.last = performance.now(); restRender(); say(R.paused ? 'Rest paused.' : 'Rest resumed.'); }
    else if (t.id === 'ph-toast-x') toast.classList.remove('on');
    else if (t.id === 'ph-finish') finish();
    else if (t.id === 'ph-again') reset();
  });

  exs = fresh();
  build();
  if (hint) hint.hidden = false;
  // Direct demo links start with a clean workout, ready for manual logging.
  if (location.hash === '#demo') {
    clockBase = 0;
    clockStart = Date.now();
    tickClock();
    return;
  }
  if (reduce) {
    // No auto-play under reduced motion: show a logged set and its rest, ready to use.
    interactive = true;
    exs[0].sets[0].done = true; sync(true);
    startRest(rowEl(0, 0), 92); R.paused = true; restRender();
    return;
  }
  R.speed = 40;
  timer = setTimeout(play, 900);
})();

// ---- beta steps: remember which steps the visitor has opened ---------------
(function () {
  var steps = document.querySelectorAll('#beta .step');
  if (!steps.length) return;
  var KEY = 'growr-beta-steps';
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function save(done) { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) {} }
  function render() {
    var done = load(), next = null;
    steps.forEach(function (li) {
      var n = li.getAttribute('data-step'), isDone = done.indexOf(n) !== -1;
      li.classList.toggle('is-done', isDone);
      if (!isDone && next === null) next = li;
    });
    steps.forEach(function (li) {
      var isNext = li === next, btn = li.querySelector('.btn');
      li.classList.toggle('is-next', isNext);
      if (btn) btn.classList.toggle('secondary', !isNext);
    });
  }
  document.querySelectorAll('#beta [data-step-link]').forEach(function (a) {
    a.addEventListener('click', function () {
      var done = load(), n = a.getAttribute('data-step-link');
      if (done.indexOf(n) === -1) done.push(n);
      save(done);
      setTimeout(render, 300);
    });
  });
  window.addEventListener('pageshow', render);
  window.addEventListener('focus', render);
  render();
})();
