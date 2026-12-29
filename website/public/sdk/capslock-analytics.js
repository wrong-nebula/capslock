/* CAPSLOCK Privacy-First Product Analytics Beacon (mirrors clay.now/analytics session engine)
 * - Zero cookies, zero PII, respects DNT / Sec-GPC / iframes / automated browsers
 * - Tracks active visible seconds, source attribution (incl. AI referrers), areas used, errors, and product events
 */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__capslockAnalyticsInit) return;
  window.__capslockAnalyticsInit = true;

  var pathname = location.pathname || '/';
  if (/^\/analytics(\/|$)/.test(pathname)) return;
  if (window.self !== window.top) return;
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true) return;
  if (!window.crypto || !crypto.randomUUID) return;

  var BOT_RE = /headless|phantomjs|playwright|puppeteer|lighthouse|bot|crawler|spider|facebookexternalhit|preview|curl\/|wget\/|python-|go-http-client|postmanruntime|node-fetch|^node$/i;
  if (BOT_RE.test(navigator.userAgent || '')) return;

  var AREAS = [
    'Home',
    'Games',
    'GamePage',
    'Search',
    'ClayTaste',
    'EarlyAccess',
    'Download',
    'Publish',
    'CategoryHub',
    'PortalLaunch',
  ];

  var SESSION_STORAGE_KEY = 'capslock.metrics.session.v1';
  var VISITOR_STORAGE_KEY = 'capslock.metrics.browser.v1';
  var DAY_MS = 86400000;
  var IDLE_MS = 30 * 60000;

  var scriptEl = document.currentScript;
  var initialArea = (scriptEl && scriptEl.getAttribute('data-area')) || inferArea(pathname);
  var gameSlug = (scriptEl && scriptEl.getAttribute('data-game-slug')) || '';
  var gamePlatform = (scriptEl && scriptEl.getAttribute('data-game-platform')) || '';

  function inferArea(p) {
    if (p === '/' || p === '') return 'Home';
    if (p === '/games' || p === '/games/') return 'Games';
    if (p.indexOf('/games/') === 0) return 'CategoryHub';
    if (p.indexOf('/play/') === 0) return 'GamePage';
    return 'Home';
  }

  function areaBit(name) {
    var idx = AREAS.indexOf(name);
    return idx >= 0 ? 1 << idx : 0;
  }

  function getBrowserKey(now) {
    try {
      var raw = localStorage.getItem(VISITOR_STORAGE_KEY);
      if (raw) {
        var parts = raw.split(':');
        if (parts[1] && Number(parts[0]) > now) return parts[1];
      }
      var id = crypto.randomUUID();
      localStorage.setItem(VISITOR_STORAGE_KEY, String(now + 30 * DAY_MS) + ':' + id);
      return id;
    } catch {
      return crypto.randomUUID();
    }
  }

  function classifySource(href, referrer) {
    try {
      var u = new URL(href);
      if (u.searchParams.has('invite') || u.pathname.indexOf('/i/') === 0) return 'Friend invite';
      var utm = (u.searchParams.get('utm_source') || u.searchParams.get('ref') || '').toLowerCase();
      if (utm) {
        if (utm.indexOf('chatgpt') >= 0 || utm === 'openai') return 'ChatGPT';
        if (utm.indexOf('perplexity') >= 0) return 'Perplexity';
        if (utm.indexOf('claude') >= 0) return 'Claude';
        if (utm.indexOf('gemini') >= 0) return 'Gemini';
        if (utm.indexOf('copilot') >= 0) return 'Copilot';
        if (utm === 'x' || utm === 'twitter') return 'X';
        if (utm === 'github' || utm === 'gh') return 'GitHub';
        if (utm === 'reddit') return 'Reddit';
        if (utm === 'hn' || utm === 'hackernews') return 'Hacker News';
        if (utm === 'youtube' || utm === 'yt') return 'YouTube';
        if (utm === 'discord') return 'Discord';
        if (utm === 'instagram' || utm === 'ig') return 'Instagram';
        if (utm === 'clay') return 'Clay';
        if (utm === 'google') return 'Google';
      }
    } catch {}

    if (!referrer) return 'Direct';
    try {
      var ref = new URL(referrer);
      var host = ref.hostname.toLowerCase().replace(/^www\./, '');
      if (host === location.hostname.toLowerCase().replace(/^www\./, '')) return 'Direct';
      if (host === 'clay.now' || host === 'clay.wrong.systems') return 'Clay';
      if (host.indexOf('chatgpt.com') >= 0 || host.indexOf('chat.openai.com') >= 0) return 'ChatGPT';
      if (host.indexOf('perplexity.ai') >= 0) return 'Perplexity';
      if (host.indexOf('claude.ai') >= 0) return 'Claude';
      if (host.indexOf('gemini.google.com') >= 0) return 'Gemini';
      if (host.indexOf('copilot.microsoft.com') >= 0) return 'Copilot';
      if (host === 't.co' || host === 'x.com' || host.indexOf('twitter.com') >= 0) return 'X';
      if (host === 'github.com' || host.endsWith('.github.io')) return 'GitHub';
      if (host.indexOf('google.') >= 0) return 'Google';
      if (host.indexOf('reddit.com') >= 0 || host === 'redd.it') return 'Reddit';
      if (host === 'news.ycombinator.com') return 'Hacker News';
      if (host.indexOf('youtube.com') >= 0 || host === 'youtu.be') return 'YouTube';
      if (host.indexOf('discord.com') >= 0 || host === 'discord.gg') return 'Discord';
      if (host.indexOf('instagram.com') >= 0) return 'Instagram';
      return 'Other';
    } catch {
      return 'Other';
    }
  }

  var current = null;
  var visibleFrom = null;
  var lastSentBody = '';
  var lastSentAt = 0;
  var flushTimer = 0;
  var unloading = false;

  function loadOrInitSession(now) {
    if (!current) {
      try {
        var saved = JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY) || 'null');
        if (saved && typeof saved.session === 'string' && typeof saved.visitor === 'string') {
          current = saved;
        }
      } catch {}
    }
    var isNew = !current || now - current.last >= IDLE_MS || now - current.start >= DAY_MS;
    if (isNew) {
      current = {
        session: crypto.randomUUID(),
        visitor: getBrowserKey(now),
        source: classifySource(location.href, document.referrer),
        start: now,
        last: now,
        ms: 0,
        pageviews: 1,
        features: areaBit(initialArea),
        error: false,
        crash: false,
        converted: false,
      };
    } else {
      current.pageviews = (current.pageviews || 1) + 1;
      current.features = (current.features || 0) | areaBit(initialArea);
    }
  }

  function flush() {
    if (!current) return;
    var now = Date.now();
    if (visibleFrom !== null) {
      current.ms += Math.max(0, Math.min(now, current.last + 30000) - visibleFrom);
      visibleFrom = now;
    }
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(current));
    } catch {}
    var payload = JSON.stringify({
      session: current.session,
      visitor: current.visitor,
      source: current.source,
      seconds: Math.min(86400, Math.floor((current.ms || 0) / 1000)),
      pageviews: Math.min(500, current.pageviews || 1),
      features: current.features || 0,
      error: !!current.error,
      crash: !!current.crash,
      converted: !!current.converted,
    });
    if (payload === lastSentBody) return;
    lastSentBody = payload;
    lastSentAt = now;
    fetch('/api/v1/analytics/session', {
      method: 'POST',
      credentials: 'omit',
      keepalive: true,
      referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json' },
      body: payload,
    }).catch(function () {});
  }

  function resume() {
    if (document.hidden || visibleFrom !== null) return;
    var now = Date.now();
    if (!current) loadOrInitSession(now);
    else if (now - current.last >= IDLE_MS || now - current.start >= DAY_MS) {
      current = null;
      loadOrInitSession(now);
    }
    current.last = now;
    visibleFrom = now;
    flush();
  }

  function pause() {
    window.clearTimeout(flushTimer);
    flush();
    visibleFrom = null;
  }

  function onInteract(ev) {
    if (!ev.isTrusted || document.hidden) return;
    var now = Date.now();
    if (current && (now - current.last >= IDLE_MS || now - current.start >= DAY_MS)) pause();
    if (visibleFrom === null) resume();
    if (!current) return;
    if (now - current.last > 30000) flush();
    current.last = now;
    current.features |= areaBit(initialArea);
    var target = ev.target instanceof Element ? ev.target : null;
    if (target) {
      if (target.closest('#game-search')) current.features |= areaBit('Search');
      else if (target.closest('#clay-account-btn, #clay-auth-modal, #taste-shelf')) current.features |= areaBit('ClayTaste');
      else if (target.closest('#toggle-submit, #submit-panel')) current.features |= areaBit('Publish');
      else if (target.closest('a[href^="capslock://"]')) current.features |= areaBit('PortalLaunch');
      else if (target.closest('a[href^="/downloads/"], a[href="/install.sh"], a[href="/install.ps1"]')) {
        current.features |= areaBit('Download');
        current.converted = true;
      }
    }
    if (now - lastSentAt >= 60000) flush();
    window.clearTimeout(flushTimer);
    flushTimer = window.setTimeout(flush, 30000);
  }

  function recordError(isCrash) {
    if (unloading || !current) return;
    if (isCrash ? current.crash : current.error) return;
    current.error = true;
    if (isCrash) current.crash = true;
    flush();
  }

  function trackEvent(kind, target, meta, value) {
    if (!kind || !target) return;
    var now = Date.now();
    if (!current) loadOrInitSession(now);
    if (kind === 'search') current.features |= areaBit('Search');
    if (kind === 'portal_launch') current.features |= areaBit('PortalLaunch');
    if (kind === 'clay_signin') {
      current.features |= areaBit('ClayTaste');
      current.converted = true;
    }
    if (kind === 'early_access_unlock' || kind === 'download') {
      current.features |= areaBit(kind === 'download' ? 'Download' : 'EarlyAccess');
      current.converted = true;
    }
    if (kind === 'game_publish') current.features |= areaBit('Publish');
    fetch('/api/v1/analytics/event', {
      method: 'POST',
      credentials: 'omit',
      keepalive: true,
      referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        kind: String(kind).slice(0, 40),
        target: String(target).slice(0, 80),
        meta: meta ? String(meta).slice(0, 80) : '',
        visitor: current ? current.visitor : getBrowserKey(now),
        value: typeof value === 'number' ? value : undefined,
      }),
    }).catch(function () {});
  }

  window.__capslockTrack = trackEvent;
  window.__capslockVisitor = function () {
    if (!current) loadOrInitSession(Date.now());
    return current.visitor;
  };

  // Tells the server which downloads came from the same browser. The link goes back to normal right after the click.
  document.addEventListener('click', function (ev) {
    var link = ev.target instanceof Element ? ev.target.closest('a[href^="/downloads/"]') : null;
    if (!link) return;
    var href = link.getAttribute('href');
    if (href.indexOf('?') >= 0) return;
    link.setAttribute('href', href + '?v=' + encodeURIComponent(window.__capslockVisitor()));
    window.setTimeout(function () { link.setAttribute('href', href); }, 0);
  }, true);
  window.__capslockMarkArea = function (areaName) {
    if (!current) loadOrInitSession(Date.now());
    current.features |= areaBit(areaName);
    flush();
  };

  document.addEventListener('click', function (ev) {
    var el = ev.target instanceof Element ? ev.target.closest('[data-cl-track]') : null;
    if (!el) return;
    var kind = el.getAttribute('data-cl-track');
    var target = el.getAttribute('data-cl-target');
    var meta = el.getAttribute('data-cl-meta') || '';
    if (kind && target) trackEvent(kind, target, meta);
  }, { capture: true, passive: true });

  window.addEventListener('error', function () { recordError(false); });
  window.addEventListener('unhandledrejection', function () { recordError(false); });
  window.addEventListener('pagehide', function () { unloading = true; pause(); });
  window.addEventListener('pageshow', function () { unloading = false; resume(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pause();
    else resume();
  });

  ['pointerdown', 'keydown', 'wheel'].forEach(function (evName) {
    document.addEventListener(evName, onInteract, { capture: true, passive: true });
  });

  resume();

  if (gameSlug) {
    trackEvent('game_view', gameSlug, gamePlatform);
  }
})();
