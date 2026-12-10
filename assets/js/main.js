/* =========================================================
   House of Artemis — interactions
   ========================================================= */
(function () {
  'use strict';

  var CFG = window.HOA_CONFIG || {};
  var I18N = window.HOA_I18N || { ui: {} };
  var LANGS = ['en', 'el', 'sr', 'bg'];
  var EN = {};          // English strings captured from the page
  var EN_ATTR = {};     // English attribute strings captured from the page
  var lang = 'en';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function store(key, value) {
    try {
      if (value === undefined) return window.localStorage.getItem(key);
      window.localStorage.setItem(key, value);
    } catch (e) { return null; }
    return null;
  }

  function fmt(str, vars) {
    return String(str).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? vars[k] : m; });
  }

  function ui(key) {
    var table = I18N.ui[lang] || I18N.ui.en || {};
    return table[key] !== undefined ? table[key] : (I18N.ui.en || {})[key] || '';
  }

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------- Contact links ---------------- */
  var digits = String(CFG.phone || '').replace(/[^\d]/g, '');
  var LINKS = {
    tel: 'tel:+' + digits,
    viber: 'viber://chat?number=%2B' + digits,
    whatsapp: 'https://wa.me/' + digits,
    tiktok: CFG.tiktok || '',
    instagram: CFG.instagram || ''
  };

  /* ---------------- Config → page ---------------- */
  function hasValue(v) { return v !== null && v !== undefined && v !== ''; }

  function fillConfig() {
    $$('[data-cfg]').forEach(function (el) {
      var v = CFG[el.getAttribute('data-cfg')];
      if (hasValue(v)) el.textContent = v;
    });
    $$('[data-cfg-show]').forEach(function (el) {
      el.hidden = !hasValue(CFG[el.getAttribute('data-cfg-show')]);
    });
    $$('[data-cfg-hide]').forEach(function (el) {
      el.hidden = hasValue(CFG[el.getAttribute('data-cfg-hide')]);
    });
  }

  function applyLinks() {
    $$('[data-cfg-href]').forEach(function (el) {
      var href = LINKS[el.getAttribute('data-cfg-href')];
      if (href) el.setAttribute('href', href);
    });
    var dir = $('#directions');
    if (dir && CFG.mapsUrl) dir.setAttribute('href', CFG.mapsUrl);
  }

  /* ---------------- Translation ---------------- */
  function captureEnglish() {
    $$('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (!(key in EN)) EN[key] = el.innerHTML;
    });
    $$('[data-i18n-attr]').forEach(function (el) {
      el.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var parts = pair.split(':');
        var attr = parts[0].trim(), key = (parts[1] || '').trim();
        if (attr && key && !(key in EN_ATTR)) EN_ATTR[key] = el.getAttribute(attr) || '';
      });
    });
  }

  function translate(key, isAttr) {
    var table = I18N[lang];
    if (lang !== 'en' && table && table[key] !== undefined) return table[key];
    return isAttr ? EN_ATTR[key] : EN[key];
  }

  function detectLang() {
    var saved = store('hoa-lang');
    if (saved && LANGS.indexOf(saved) > -1) return saved;
    var prefs = navigator.languages || [navigator.language || 'en'];
    for (var i = 0; i < prefs.length; i++) {
      var code = String(prefs[i]).toLowerCase().split('-')[0];
      if (code === 'el') return 'el';
      if (['sr', 'hr', 'bs', 'sh', 'cnr'].indexOf(code) > -1) return 'sr';
      if (['bg', 'mk'].indexOf(code) > -1) return 'bg';
      if (code === 'en') return 'en';
    }
    return 'en';
  }

  function setLang(next, persist) {
    if (LANGS.indexOf(next) === -1) next = 'en';
    lang = next;
    document.documentElement.lang = next;

    $$('[data-i18n]').forEach(function (el) {
      var value = translate(el.getAttribute('data-i18n'), false);
      if (value !== undefined && el.innerHTML !== value) el.innerHTML = value;
    });
    $$('[data-i18n-attr]').forEach(function (el) {
      el.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var parts = pair.split(':');
        var attr = parts[0].trim(), key = (parts[1] || '').trim();
        var value = translate(key, true);
        if (attr && value !== undefined) el.setAttribute(attr, value);
      });
    });
    $$('.lang button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-lang') === next ? 'true' : 'false');
    });

    fillConfig();
    updateForm();
    updateLightboxTitle();
    if (persist) store('hoa-lang', next);
  }

  /* ---------------- Navigation ---------------- */
  var nav = $('#nav');
  var hero = $('#sequence-track');
  var actionbar = $('#actionbar');
  var bookForm = $('#bookForm');
  var formVisible = false;

  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    // The nav stays transparent over the whole drone sequence, then turns solid.
    var heroEnd = hero ? hero.offsetTop + hero.offsetHeight - window.innerHeight - 8 : 24;
    nav.classList.toggle('is-solid', y > Math.max(24, heroEnd));
    // The phone bar appears once the first hero buttons have faded away.
    var pastHero = y > window.innerHeight * 0.75;
    actionbar.classList.toggle('is-visible', pastHero && !formVisible);
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (!ticking) {
      window.requestAnimationFrame(function () { onScroll(); ticking = false; });
      ticking = true;
    }
  }, { passive: true });

  if ('IntersectionObserver' in window && bookForm) {
    new IntersectionObserver(function (entries) {
      formVisible = entries[0].isIntersecting;
      onScroll();
    }, { threshold: 0.15 }).observe(bookForm);
  }

  /* Mobile menu */
  var menu = $('#menu');
  var menuOpen = $('#menuOpen');
  var menuClose = $('#menuClose');

  function openMenu() {
    menu.classList.add('is-open');
    menu.setAttribute('aria-hidden', 'false');
    menuOpen.setAttribute('aria-expanded', 'true');
    document.body.classList.add('is-locked');
    menuClose.focus();
  }
  function closeMenu(returnFocus) {
    menu.classList.remove('is-open');
    menu.setAttribute('aria-hidden', 'true');
    menuOpen.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('is-locked');
    if (returnFocus) menuOpen.focus();
  }
  menuOpen.addEventListener('click', openMenu);
  menuClose.addEventListener('click', function () { closeMenu(true); });
  $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { closeMenu(false); }); });

  /* Language buttons */
  $$('.lang button').forEach(function (b) {
    b.addEventListener('click', function () { setLang(b.getAttribute('data-lang'), true); });
  });

  /* ---------------- Reveal on scroll ---------------- */
  function initReveal() {
    var items = $$('.reveal');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------------- Garden video ---------------- */
  function initVideo() {
    var video = $('#garden video');
    if (!video) return;
    if (reduceMotion) { video.removeAttribute('autoplay'); video.pause(); return; }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            var p = video.play();
            if (p && p.catch) p.catch(function () {});
          } else {
            video.pause();
          }
        });
      }, { threshold: 0.2 }).observe(video);
    }
  }

  /* ---------------- Site music (off until the visitor taps; then follows them down the page) ---------------- */
  function initMusic() {
    var audio = $('#siteMusic');
    var btns = $$('[data-music-toggle]');
    if (!audio || !btns.length) return;
    var TARGET = 0.5;
    var wanted = false;   // the visitor turned music on
    var held = false;     // paused while a reel plays
    var fadeId = 0;

    function fadeTo(to, ms, done) {
      var id = ++fadeId;
      var from = audio.volume;
      var start = performance.now();
      (function frame(now) {
        if (id !== fadeId) return;
        var t = Math.min(1, (now - start) / ms);
        audio.volume = Math.max(0, Math.min(1, from + (to - from) * t));
        if (t < 1) requestAnimationFrame(frame);
        else if (done) done();
      })(start);
    }

    function start() {
      audio.volume = 0;
      var p = audio.play();
      if (p && p.catch) p.catch(function () { wanted = false; sync(); });
      fadeTo(TARGET, 1200);
    }

    function stop() {
      fadeTo(0, 600, function () { audio.pause(); });
    }

    function sync() {
      btns.forEach(function (b) { b.setAttribute('aria-pressed', wanted ? 'true' : 'false'); });
    }

    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        wanted = !wanted;
        sync();
        if (wanted) {
          start();
          var video = $('#garden video');
          if (video && video.paused) { var v = video.play(); if (v && v.catch) v.catch(function () {}); }
        } else {
          stop();
        }
      });
    });

    document.addEventListener('visibilitychange', function () {
      if (!wanted || held) return;
      if (document.hidden) audio.pause();
      else start();
    });

    // reels have their own sound: step aside while one plays, come back after
    music.hold = function () { held = true; if (wanted) stop(); };
    music.release = function () { held = false; if (wanted) start(); };
  }
  var music = { hold: function () {}, release: function () {} };

  /* ---------------- Studio galleries ---------------- */
  var IMG = 'assets/img/';
  var GALLERIES = {
    inside: [
      'studio-sunflower-1.webp', 'studio-sunflower-2.webp', 'studio-blue-1.webp',
      'studio-honey-1.webp', 'studio-honey-2.webp', 'studio-terracotta-1.webp',
      'studio-terracotta-2.webp', 'bathroom.webp', 'balcony-mountains.webp', 'balcony-columns.webp'
    ]
  };

  var lb = $('#lightbox');
  var lbImg = $('#lbImg');
  var lbTitle = $('#lbTitle');
  var lbCount = $('#lbCount');
  var lbThumbs = $('#lbThumbs');
  var lbState = { key: null, index: 0, trigger: null };

  function studioName(key) {
    var title = $('[data-gallery-title="' + key + '"]');
    return title ? title.textContent : '';
  }

  function updateLightboxTitle() {
    if (lbState.key) lbTitle.textContent = studioName(lbState.key);
  }

  function renderLightbox() {
    var list = GALLERIES[lbState.key];
    var i = lbState.index;
    lbImg.src = IMG + list[i];
    lbImg.alt = studioName(lbState.key) + ' (' + (i + 1) + '/' + list.length + ')';
    lbCount.textContent = (i + 1) + ' / ' + list.length;
    $$('button', lbThumbs).forEach(function (b, n) {
      b.setAttribute('aria-current', n === i ? 'true' : 'false');
      if (n === i) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
    var nextSrc = IMG + list[(i + 1) % list.length];
    var pre = new Image(); pre.src = nextSrc;
  }

  function openLightbox(key, trigger, start) {
    if (!GALLERIES[key]) return;
    var first = Math.min(Math.max(parseInt(start, 10) || 0, 0), GALLERIES[key].length - 1);
    lbState = { key: key, index: first, trigger: trigger || null };
    lbThumbs.innerHTML = '';
    GALLERIES[key].forEach(function (file, n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', (n + 1) + ' / ' + GALLERIES[key].length);
      b.innerHTML = '<img src="' + IMG + file + '" alt="" loading="lazy">';
      b.addEventListener('click', function () { lbState.index = n; renderLightbox(); });
      lbThumbs.appendChild(b);
    });
    updateLightboxTitle();
    renderLightbox();
    lb.classList.add('is-open');
    lb.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-locked');
    $('#lbClose').focus();
  }

  function closeLightbox() {
    lb.classList.remove('is-open');
    lb.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-locked');
    if (lbState.trigger) lbState.trigger.focus();
    lbState.key = null;
  }

  function step(dir) {
    var len = GALLERIES[lbState.key].length;
    lbState.index = (lbState.index + dir + len) % len;
    renderLightbox();
  }

  function initGalleries() {
    $$('[data-count]').forEach(function (el) {
      var list = GALLERIES[el.getAttribute('data-count')];
      if (list) el.textContent = list.length;
    });
    $$('[data-gallery]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openLightbox(btn.getAttribute('data-gallery'), btn, btn.getAttribute('data-index'));
      });
    });
    $('#lbClose').addEventListener('click', closeLightbox);
    $('#lbPrev').addEventListener('click', function () { step(-1); });
    $('#lbNext').addEventListener('click', function () { step(1); });
    $('#lbStage').addEventListener('click', function (e) { if (e.target === e.currentTarget) closeLightbox(); });

    var startX = null;
    lbImg.addEventListener('pointerdown', function (e) { startX = e.clientX; });
    lbImg.addEventListener('pointerup', function (e) {
      if (startX === null) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
      startX = null;
    });
  }

  /* ---------------- Watch more: our own copies of the social videos (load only on tap) ---------------- */
  var reelModal = $('#reelModal');
  var reelFrame = $('#reelFrame');
  var reelTrigger = null;

  function openReel(btn) {
    var src = btn.getAttribute('data-reel');
    var img = $('img', btn);
    reelTrigger = btn;
    music.hold();
    var video = document.createElement('video');
    video.src = src;
    if (img) { video.poster = img.currentSrc || img.src; video.setAttribute('aria-label', img.alt); }
    video.controls = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.preload = 'auto';
    reelFrame.innerHTML = '';
    reelFrame.appendChild(video);
    var p = video.play();
    if (p && p.catch) p.catch(function () {});
    reelModal.classList.add('is-open');
    reelModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-locked');
    window.setTimeout(function () { $('#reelClose').focus(); }, 60);
  }

  function closeReel() {
    reelModal.classList.remove('is-open');
    reelModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-locked');
    var playing = $('video', reelFrame);
    if (playing) { playing.pause(); playing.removeAttribute('src'); playing.load(); }
    reelFrame.innerHTML = '';
    if (reelTrigger) reelTrigger.focus();
    reelTrigger = null;
    music.release();
  }

  function initReels() {
    if (!reelModal) return;
    $$('[data-reel]').forEach(function (btn) {
      btn.addEventListener('click', function () { openReel(btn); });
    });
    $('#reelClose').addEventListener('click', closeReel);
    reelModal.addEventListener('click', function (e) { if (e.target === reelModal) closeReel(); });
  }

  /* ---------------- Keyboard ---------------- */
  document.addEventListener('keydown', function (e) {
    if (reelModal && reelModal.classList.contains('is-open')) {
      if (e.key === 'Escape') closeReel();
      if (e.key === 'Tab') trapFocus(e, reelModal);
      return;
    }
    if (lb.classList.contains('is-open')) {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'Tab') trapFocus(e, lb);
      return;
    }
    if (menu.classList.contains('is-open')) {
      if (e.key === 'Escape') closeMenu(true);
      if (e.key === 'Tab') trapFocus(e, menu);
    }
  });

  function trapFocus(e, container) {
    var focusables = $$('a[href], button:not([disabled]), input, video, [tabindex]:not([tabindex="-1"])', container)
      .filter(function (el) { return el.offsetParent !== null; });
    if (!focusables.length) return;
    var first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------------- Studio picker ---------------- */
  var studioPick = $('#studioPick');

  function markPicked() {
    var key = studioPick ? studioPick.value : '';
    $$('.studio').forEach(function (card) {
      card.classList.toggle('is-picked', !!key && card.getAttribute('data-studio') === key);
    });
  }

  function pickedStudioLine() {
    if (!studioPick || !studioPick.value) return '';
    var name = $('.studio[data-studio="' + studioPick.value + '"] .h3');
    return '\n' + fmt(ui('studioLine'), { s: name ? name.textContent : studioPick.value });
  }

  if (studioPick) {
    studioPick.addEventListener('change', markPicked);
    $$('[data-pick]').forEach(function (link) {
      link.addEventListener('click', function () {
        studioPick.value = link.getAttribute('data-pick');
        markPicked();
      });
    });
  }

  /* ---------------- Booking form ---------------- */
  var arrival = $('#arrival');
  var departure = $('#departure');
  var counts = { adults: 2, children: 0 };
  var LIMITS = { adults: [1, 8], children: [0, 6] };
  var summary = $('#formSummary');
  var errorBox = $('#formError');
  var submitLabel = $('#submitLabel');

  function iso(d) {
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function parseISO(s) {
    if (!s) return null;
    var p = s.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function human(s) {
    var p = s.split('-');
    return p[2] + '.' + p[1] + '.' + p[0];
  }
  function nightsBetween(a, b) {
    return Math.round((parseISO(b) - parseISO(a)) / 86400000);
  }
  function nightWord(n) {
    var rule = 'other';
    try { rule = new Intl.PluralRules(lang).select(n); } catch (e) { rule = n === 1 ? 'one' : 'other'; }
    return rule === 'one' ? ui('nightOne') : ui('nightOther');
  }
  function channel() {
    var checked = $('input[name="channel"]:checked');
    return checked ? checked.value : 'viber';
  }

  function updateForm() {
    if (!bookForm) return;
    var app = channel() === 'whatsapp' ? 'WhatsApp' : 'Viber';
    submitLabel.textContent = fmt(ui('submit'), { app: app });

    $$('[data-step]').forEach(function (b) {
      var k = b.getAttribute('data-step');
      var dir = +b.getAttribute('data-dir');
      b.disabled = dir < 0 ? counts[k] <= LIMITS[k][0] : counts[k] >= LIMITS[k][1];
    });
    $('#adults').textContent = counts.adults;
    $('#children').textContent = counts.children;

    if (arrival.value && departure.value && nightsBetween(arrival.value, departure.value) > 0) {
      var n = nightsBetween(arrival.value, departure.value);
      summary.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>' +
        escapeHTML(n + ' ' + nightWord(n) + ' · ' + ui('adults') + ': ' + counts.adults + ' · ' + ui('children') + ': ' + counts.children);
    } else {
      summary.textContent = '';
    }
  }

  function initForm() {
    if (!bookForm) return;
    var today = new Date();
    arrival.min = iso(today);
    var tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
    departure.min = iso(tomorrow);

    arrival.addEventListener('change', function () {
      errorBox.textContent = '';
      arrival.removeAttribute('aria-invalid');
      if (!arrival.value) { updateForm(); return; }
      var a = parseISO(arrival.value);
      var minDep = new Date(a); minDep.setDate(a.getDate() + 1);
      departure.min = iso(minDep);
      if (!departure.value || parseISO(departure.value) <= a) {
        var dflt = new Date(a); dflt.setDate(a.getDate() + 5);
        departure.value = iso(dflt);
      }
      updateForm();
    });
    departure.addEventListener('change', function () {
      errorBox.textContent = '';
      departure.removeAttribute('aria-invalid');
      updateForm();
    });

    $$('[data-step]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-step');
        var next = counts[k] + (+b.getAttribute('data-dir'));
        counts[k] = Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], next));
        updateForm();
      });
    });
    $$('input[name="channel"]').forEach(function (r) { r.addEventListener('change', updateForm); });

    bookForm.addEventListener('submit', function (e) {
      e.preventDefault();
      errorBox.textContent = '';
      arrival.removeAttribute('aria-invalid');
      departure.removeAttribute('aria-invalid');

      if (!arrival.value || !departure.value) {
        errorBox.textContent = ui('errDates');
        (arrival.value ? departure : arrival).setAttribute('aria-invalid', 'true');
        (arrival.value ? departure : arrival).focus();
        return;
      }
      var n = nightsBetween(arrival.value, departure.value);
      if (n <= 0) {
        errorBox.textContent = ui('errOrder');
        departure.setAttribute('aria-invalid', 'true');
        departure.focus();
        return;
      }

      var text = fmt(ui('msg'), {
        arr: human(arrival.value),
        dep: human(departure.value),
        n: n,
        nights: nightWord(n),
        a: counts.adults,
        c: counts.children,
        s: pickedStudioLine()
      });
      var encoded = encodeURIComponent(text);

      if (channel() === 'whatsapp') {
        window.open(LINKS.whatsapp + '?text=' + encoded, '_blank', 'noopener');
        return;
      }

      var left = false;
      var onBlur = function () { left = true; };
      window.addEventListener('blur', onBlur, { once: true });
      document.addEventListener('visibilitychange', onBlur, { once: true });
      window.location.href = LINKS.viber + '&draft=' + encoded;
      window.setTimeout(function () {
        if (!left && document.visibilityState === 'visible') {
          errorBox.textContent = fmt(ui('viberHint'), { phone: CFG.phoneDisplay || '' });
        }
      }, 1800);
    });

    updateForm();
  }

  /* ---------------- Reviews ---------------- */
  function initReviews() {
    var list = CFG.reviews || [];
    var section = $('#reviews');
    if (!section || !list.length) return;
    var star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"/></svg>';
    $('#reviewList').innerHTML = list.map(function (r, i) {
      return '<figure class="review reveal" style="--d:' + (i * 90) + 'ms">' +
        '<div class="review__stars" aria-label="5/5">' + star + star + star + star + star + '</div>' +
        '<blockquote>“' + escapeHTML(r.text) + '”</blockquote>' +
        '<figcaption><b>' + escapeHTML(r.name || '') + '</b> ' + escapeHTML(r.country || '') +
        (r.date ? ' · ' + escapeHTML(r.date) : '') + '</figcaption></figure>';
    }).join('');
    section.hidden = false;
  }

  /* ---------------- Boot ---------------- */
  function boot() {
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
    var y = $('#year'); if (y) y.textContent = new Date().getFullYear();

    applyLinks();
    initReviews();
    captureEnglish();
    initGalleries();
    initForm();
    setLang(detectLang(), false);
    initReveal();
    initVideo();
    initMusic();
    initReels();
    onScroll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
