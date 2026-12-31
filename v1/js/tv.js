(function () {
  'use strict';

  var MQTT_BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt'
  ];
  var TOPIC_PREFIX = 'myake1991/plu27/';
  var TARGET_2027_MS = Date.parse('2027-01-01T00:00:00+07:00');
  var DEFAULT_TYPES = [
    'peony', 'chrysanthemum', 'willow', 'kamuro', 'brocade', 'dahlia',
    'palm', 'ring', 'doublering', 'saturn', 'crossette', 'strobe',
    'crackle', 'horsetail', 'multibreak', 'spiral', 'fish', 'timerain',
    'niagara', 'heart', 'star', 'smiley', 'text2027', 'mine', 'fan', 'comet'
  ];

  // Safe inline stubs so the shell never crashes if engine/audio hasn't loaded
  function makeStubFW() {
    var autoOn = false;
    var listeners = {};
    return {
      TYPES: DEFAULT_TYPES.slice(),
      init: function () {},
      launch: function () {},
      text: function () {},
      finale: function () {},
      setAuto: function (on) { autoOn = !!on; },
      isAuto: function () { return autoOn; },
      clear: function () {},
      stats: function () { return { fps: 0, particles: 0, scale: 1, w: 0, h: 0 }; },
      on: function (evt, fn) {
        if (!listeners[evt]) listeners[evt] = [];
        listeners[evt].push(fn);
      }
    };
  }

  function makeStubSND() {
    var muted = false;
    return {
      unlock: function () { return Promise.resolve(); },
      attach: function () {},
      setVolume: function () {},
      mute: function (b) { muted = !!b; },
      isMuted: function () { return muted; },
      countdownTick: function () {},
      midnight: function () {}
    };
  }

  function parseQuery(search) {
    var out = {};
    var s = (search || '').replace(/^\?/, '');
    if (!s) return out;
    var parts = s.split('&');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split('=');
      if (!kv[0]) continue;
      var k = decodeURIComponent(kv[0].replace(/\+/g, ' '));
      var v = kv.length > 1 ? decodeURIComponent(kv.slice(1).join('=').replace(/\+/g, ' ')) : '';
      out[k] = v;
    }
    return out;
  }

  function sanitizeRoom(val) {
    if (!val) return '';
    return String(val).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 8);
  }

  function getOrCreateRoom(query) {
    var fromUrl = sanitizeRoom(query.room);
    if (fromUrl) return fromUrl;
    try {
      var saved = sanitizeRoom(window.localStorage.getItem('plu_room'));
      if (saved) return saved;
    } catch (e) {}
    var code = String(Math.floor(1000 + Math.random() * 9000));
    try {
      window.localStorage.setItem('plu_room', code);
    } catch (e2) {}
    return code;
  }

  function clamp(num, lo, hi) {
    if (isNaN(num)) return lo;
    if (num < lo) return lo;
    if (num > hi) return hi;
    return num;
  }

  function httpHeadDate(url, cb) {
    var t0 = Date.now();
    try {
      if (typeof window.fetch === 'function') {
        window.fetch(url, { method: 'HEAD', cache: 'no-store' })
          .then(function (res) {
            var d = res.headers ? res.headers.get('Date') : null;
            cb(null, d, t0, Date.now());
          })
          .catch(function (err) { cb(err || new Error('net'), null, t0, Date.now()); });
        return;
      }
    } catch (e) {}
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('HEAD', url, true);
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var d = null;
        try { d = xhr.getResponseHeader('Date'); } catch (e3) {}
        cb(xhr.status >= 200 && xhr.status < 400 ? null : new Error('http'), d, t0, Date.now());
      };
      xhr.onerror = function () { cb(new Error('net'), null, t0, Date.now()); };
      xhr.send();
    } catch (e2) {
      cb(e2, null, t0, Date.now());
    }
  }

  function buildRemoteUrl(room) {
    var href = window.location.href.split('#')[0].split('?')[0];
    if (href.slice(-10) === 'index.html') {
      href = href.slice(0, -10);
    }
    if (href.slice(-1) !== '/') {
      href += '/';
    }
    return {
      full: href + 'r/?room=' + encodeURIComponent(room),
      shortText: (window.location.host + window.location.pathname).replace(/index\.html$/, '').replace(/\/+$/, '') + '/r'
    };
  }

  function init() {
    var query = parseQuery(window.location.search);
    var room = getOrCreateRoom(query);
    var quality = (query.q || 'auto').toLowerCase();
    if (quality !== '4k' && quality !== '1080' && quality !== '720') {
      quality = 'auto';
    }

    var FW = window.FW || makeStubFW();
    var SND = window.SND || makeStubSND();

    var canvas = document.getElementById('sky');
    var startOverlay = document.getElementById('start-overlay');
    var hudEl = document.getElementById('hud');
    var qrBox = document.getElementById('qr-box');
    var roomCodeEl = document.getElementById('room-code');
    var remoteUrlEl = document.getElementById('remote-url');
    var hudConnDot = document.getElementById('hud-conn-dot');
    var toastEl = document.getElementById('toast');
    var countdownLayer = document.getElementById('countdown-layer');
    var countdownClock = document.getElementById('countdown-clock');
    var countdownClockValue = document.getElementById('countdown-clock-value');
    var countdownDigit = document.getElementById('countdown-digit');
    var midnightBanner = document.getElementById('midnight-banner');

    var state = {
      room: room,
      started: false,
      connected: false,
      hudVisible: true,
      auto: false,
      intensity: 2,
      volume: 0.85,
      muted: false,
      typeIndex: 0,
      clockOffsetMs: 0,
      lastCmd: null,
      targetMs: TARGET_2027_MS,
      countdownArmed: true,
      lastTickSec: -1,
      inMidnightBoost: false
    };

    var pluPublic = {
      lastCmd: null,
      room: room,
      connected: false,
      started: false,
      hudVisible: true,
      clockOffsetMs: 0
    };
    window.__plu = pluPublic;

    function syncPublic() {
      pluPublic.lastCmd = state.lastCmd;
      pluPublic.room = state.room;
      pluPublic.connected = state.connected;
      pluPublic.started = state.started;
      pluPublic.hudVisible = state.hudVisible;
      pluPublic.clockOffsetMs = state.clockOffsetMs;
    }

    function serverNow() {
      return Date.now() + state.clockOffsetMs;
    }

    // Initialize fireworks engine and attach audio
    try {
      FW.init(canvas, { quality: quality });
    } catch (e) {}
    try {
      SND.attach(FW);
    } catch (e2) {}

    function getTypes() {
      if (FW && FW.TYPES && FW.TYPES.length > 0) {
        return FW.TYPES;
      }
      return DEFAULT_TYPES;
    }

    // Render QR code + HUD text
    var urls = buildRemoteUrl(room);
    if (roomCodeEl) roomCodeEl.textContent = room;
    if (remoteUrlEl) remoteUrlEl.textContent = urls.shortText;
    if (qrBox && typeof window.qrcode === 'function') {
      try {
        var qr = window.qrcode(0, 'M');
        qr.addData(urls.full);
        qr.make();
        qrBox.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
      } catch (e3) {
        qrBox.textContent = room;
      }
    }

    // Toast feedback helper
    var toastTimer = null;
    function showToast(msg) {
      if (!toastEl) return;
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      toastEl.textContent = msg;
      toastEl.classList.remove('is-hidden');
      toastEl.classList.remove('is-fading');
      toastTimer = setTimeout(function () {
        toastEl.classList.add('is-fading');
        setTimeout(function () {
          toastEl.classList.add('is-hidden');
        }, 240);
      }, 1600);
    }

    // HUD visibility & auto-hide timer
    var hudHideTimer = null;
    var hudDisplayTimer = null;
    function clearHudTimers() {
      if (hudHideTimer) { clearTimeout(hudHideTimer); hudHideTimer = null; }
      if (hudDisplayTimer) { clearTimeout(hudDisplayTimer); hudDisplayTimer = null; }
    }

    function setHudVisible(show) {
      state.hudVisible = !!show;
      syncPublic();
      if (!hudEl) return;
      if (hudDisplayTimer) {
        clearTimeout(hudDisplayTimer);
        hudDisplayTimer = null;
      }
      if (show) {
        hudEl.classList.remove('is-hidden');
        // Force reflow so opacity transition runs
        void hudEl.offsetWidth;
        hudEl.classList.remove('is-hidden-fade');
      } else {
        hudEl.classList.add('is-hidden-fade');
        hudDisplayTimer = setTimeout(function () {
          if (!state.hudVisible) {
            hudEl.classList.add('is-hidden');
          }
        }, 360);
      }
    }

    function scheduleHudAutoHide() {
      if (hudHideTimer) clearTimeout(hudHideTimer);
      hudHideTimer = setTimeout(function () {
        setHudVisible(false);
      }, 30000);
    }

    // WakeLock + fullscreen helpers (gracefully ignore failures)
    var wakeLockRef = null;
    function requestWakeLock() {
      try {
        if (navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
          navigator.wakeLock.request('screen').then(function (lock) {
            wakeLockRef = lock;
          }).catch(function () {});
        }
      } catch (e) {}
    }

    function tryFullscreen() {
      try {
        var el = document.documentElement;
        if (document.fullscreenElement || document.webkitFullscreenElement) return;
        if (el.requestFullscreen) {
          var p = el.requestFullscreen();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      } catch (e) {}
    }

    // State publishing to MQTT myake1991/plu27/ROOM/state
    var cmdTopic = TOPIC_PREFIX + room + '/cmd';
    var stateTopic = TOPIC_PREFIX + room + '/state';
    var mqttClient = null;
    var stateTimer = null;
    var lastStateSentAt = 0;

    var stateSeq = 0;
    function buildStateJson() {
      stateSeq++;
      var fps = 0;
      try {
        var st = FW.stats();
        if (st && typeof st.fps === 'number') fps = Math.round(st.fps);
      } catch (e) {}
      var isMuted = state.muted;
      try {
        if (SND && typeof SND.isMuted === 'function') isMuted = !!SND.isMuted();
      } catch (e2) {}
      var isAuto = state.auto;
      try {
        if (FW && typeof FW.isAuto === 'function') isAuto = !!FW.isAuto();
      } catch (e3) {}
      return JSON.stringify({
        c: 'state',
        id: Date.now().toString(36) + '-' + stateSeq,
        auto: isAuto,
        i: state.intensity,
        muted: isMuted,
        vol: Math.round(state.volume * 100) / 100,
        fps: fps,
        t: Math.round(serverNow())
      });
    }

    function sendStateNow() {
      lastStateSentAt = Date.now();
      if (mqttClient) {
        mqttClient.publish(stateTopic, buildStateJson());
      }
    }

    function publishState(immediate) {
      var now = Date.now();
      if (stateTimer) {
        clearTimeout(stateTimer);
        stateTimer = null;
      }
      if (immediate && now - lastStateSentAt >= 120) {
        sendStateNow();
        return;
      }
      var delay = immediate ? 120 : 180;
      stateTimer = setTimeout(function () {
        stateTimer = null;
        sendStateNow();
      }, delay);
    }

    // Post-midnight boost timer
    var postMidnightTimer = null;
    function cancelPostMidnightTimer() {
      if (postMidnightTimer) {
        clearTimeout(postMidnightTimer);
        postMidnightTimer = null;
      }
      state.inMidnightBoost = false;
    }

    function setAutoMode(on, intensity, fromUser) {
      if (fromUser) cancelPostMidnightTimer();
      var lvl = clamp(parseInt(intensity, 10), 1, 3);
      if (typeof intensity === 'undefined' || isNaN(parseInt(intensity, 10))) {
        lvl = state.intensity;
      }
      state.auto = !!on;
      state.intensity = lvl;
      try {
        FW.setAuto(state.auto, state.intensity);
      } catch (e) {}
      publishState(false);
    }

    // Start overlay handler
    function startShow() {
      if (state.started) return;
      state.started = true;
      syncPublic();

      try {
        var unlockRes = SND.unlock();
        if (unlockRes && typeof unlockRes.catch === 'function') {
          unlockRes.catch(function () {});
        }
      } catch (e) {}
      try {
        SND.setVolume(state.volume);
      } catch (e2) {}

      tryFullscreen();
      requestWakeLock();

      if (startOverlay) {
        startOverlay.classList.add('is-leaving');
        setTimeout(function () {
          startOverlay.classList.add('is-hidden');
        }, 360);
      }

      setAutoMode(true, 2, false);
      if (!state.connected) {
        scheduleHudAutoHide();
      }
    }

    if (startOverlay) {
      startOverlay.addEventListener('click', function () { startShow(); });
      startOverlay.addEventListener('touchstart', function () { startShow(); }, { passive: true });
    }

    // Also unlock audio on any later gesture if browser suspended it
    document.addEventListener('click', function () {
      if (state.started) {
        try {
          var p = SND.unlock();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } catch (e) {}
      }
    });

    // Countdown & clock sync
    var testSecRaw = parseFloat(query.test);
    var isTestCountdown = !isNaN(testSecRaw) && testSecRaw > 0;
    if (isTestCountdown) {
      state.targetMs = serverNow() + Math.round(testSecRaw * 1000);
      state.countdownArmed = true;
    } else {
      state.targetMs = TARGET_2027_MS;
      state.countdownArmed = state.targetMs > serverNow();
    }

    function syncClock() {
      httpHeadDate(window.location.href, function (err, dateHdr, t0, t1) {
        if (err || !dateHdr) return;
        var parsed = Date.parse(dateHdr);
        if (isNaN(parsed)) return;
        var prevOffset = state.clockOffsetMs;
        var rtt = Math.max(0, t1 - t0);
        var serverEstimate = parsed + rtt / 2;
        var newOffset = serverEstimate - t1;
        state.clockOffsetMs = newOffset;
        syncPublic();

        // Keep relative countdowns (test or manual 10s) from jumping on initial sync
        if (isTestCountdown || state.manualCountdown) {
          state.targetMs += (newOffset - prevOffset);
        } else if (!state.countdownArmed && state.targetMs > serverNow()) {
          state.countdownArmed = true;
        }
      });
    }

    syncClock();
    setInterval(syncClock, 300000);

    var bannerHideTimer = null;
    var bannerFadeTimer = null;
    function showMidnightBanner() {
      if (!midnightBanner || !countdownLayer) return;
      if (bannerHideTimer) clearTimeout(bannerHideTimer);
      if (bannerFadeTimer) clearTimeout(bannerFadeTimer);
      countdownLayer.classList.remove('is-hidden');
      countdownClock.classList.add('is-hidden');
      countdownDigit.classList.add('is-hidden');
      midnightBanner.classList.remove('is-hidden');
      midnightBanner.classList.remove('is-fading');
      bannerFadeTimer = setTimeout(function () {
        midnightBanner.classList.add('is-fading');
      }, 6000);
      bannerHideTimer = setTimeout(function () {
        midnightBanner.classList.add('is-hidden');
        if (!state.countdownArmed) {
          countdownLayer.classList.add('is-hidden');
        }
      }, 6900);
    }

    function triggerMidnight() {
      state.countdownArmed = false;
      state.manualCountdown = false;
      state.lastTickSec = -1;
      showMidnightBanner();

      try { SND.midnight(); } catch (e) {}
      try { FW.text('2027'); } catch (e2) {}
      try { FW.finale(); } catch (e3) {}
      setTimeout(function () {
        try { FW.text('HAPPY NEW YEAR'); } catch (e4) {}
      }, 1800);

      cancelPostMidnightTimer();
      state.inMidnightBoost = true;
      setAutoMode(true, 3, false);
      postMidnightTimer = setTimeout(function () {
        postMidnightTimer = null;
        if (state.inMidnightBoost) {
          state.inMidnightBoost = false;
          setAutoMode(true, 2, false);
        }
      }, 180000);
    }

    function startManualCountdown() {
      state.manualCountdown = true;
      state.targetMs = serverNow() + 10000;
      state.countdownArmed = true;
      state.lastTickSec = -1;
      showToast('เริ่มนับถอยหลัง 10 วินาที');
    }

    function formatMMSS(totalSec) {
      var s = Math.max(0, totalSec);
      var mins = Math.floor(s / 60);
      var secs = s % 60;
      return (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
    }

    function updateCountdown() {
      if (!state.countdownArmed) return;
      var rem = state.targetMs - serverNow();

      if (rem <= 0) {
        triggerMidnight();
        return;
      }

      if (rem <= 60000 && rem > 10000) {
        var secClock = Math.ceil(rem / 1000);
        countdownLayer.classList.remove('is-hidden');
        midnightBanner.classList.add('is-hidden');
        countdownDigit.classList.add('is-hidden');
        countdownClock.classList.remove('is-hidden');
        if (countdownClockValue) {
          countdownClockValue.textContent = formatMMSS(secClock);
        }
        return;
      }

      if (rem <= 10000) {
        var n = Math.ceil(rem / 1000);
        if (n < 1) n = 1;
        countdownLayer.classList.remove('is-hidden');
        midnightBanner.classList.add('is-hidden');
        countdownClock.classList.add('is-hidden');
        countdownDigit.classList.remove('is-hidden');

        if (n !== state.lastTickSec) {
          state.lastTickSec = n;
          countdownDigit.textContent = String(n);
          countdownDigit.classList.remove('is-pop');
          if (n <= 3) {
            countdownDigit.classList.add('is-urgent');
          } else {
            countdownDigit.classList.remove('is-urgent');
          }
          // Force reflow to restart pop animation cleanly
          void countdownDigit.offsetWidth;
          countdownDigit.classList.add('is-pop');
          try { SND.countdownTick(n); } catch (e) {}
        }
        return;
      }

      // More than 60s remaining
      countdownClock.classList.add('is-hidden');
      countdownDigit.classList.add('is-hidden');
      if (midnightBanner.classList.contains('is-hidden')) {
        countdownLayer.classList.add('is-hidden');
      }
    }

    setInterval(updateCountdown, 100);
    updateCountdown();

    // Launch helper
    function launchByIndex(idx) {
      var types = getTypes();
      if (!types.length) return;
      var wrapped = ((idx % types.length) + types.length) % types.length;
      state.typeIndex = wrapped;
      var t = types[wrapped];
      try { FW.launch(t); } catch (e) {}
    }

    // Remote command handler
    function handleCommand(cmd) {
      if (!cmd || typeof cmd !== 'object' || !cmd.c) return;
      state.lastCmd = cmd;
      syncPublic();

      // First command/ping from phone marks connected, hides HUD, and confirms state
      var newlyConnected = false;
      if (!state.connected) {
        state.connected = true;
        newlyConnected = true;
        syncPublic();
        if (hudConnDot) hudConnDot.classList.add('is-online');
        clearHudTimers();
        setHudVisible(false);
        publishState(true);
      }

      var c = String(cmd.c);
      if (c === 'launch') {
        var opts = {};
        var hasOpts = false;
        if (typeof cmd.x === 'number' && !isNaN(cmd.x)) { opts.x = cmd.x; hasOpts = true; }
        if (typeof cmd.hue === 'number' && !isNaN(cmd.hue)) { opts.hue = cmd.hue; hasOpts = true; }
        if (typeof cmd.size === 'number' && !isNaN(cmd.size)) { opts.size = cmd.size; hasOpts = true; }
        try {
          if (hasOpts) FW.launch(cmd.t, opts);
          else FW.launch(cmd.t);
        } catch (e) {}
      } else if (c === 'auto') {
        var nextOn = typeof cmd.on === 'boolean' ? cmd.on : !state.auto;
        var nextInt = typeof cmd.i === 'number' ? cmd.i : state.intensity;
        setAutoMode(nextOn, nextInt, true);
        showToast(nextOn ? ('เปิด AUTO ระดับ ' + state.intensity) : 'ปิดโหมด AUTO');
      } else if (c === 'finale') {
        try { FW.finale(); } catch (e2) {}
        showToast('จุดฉลองใหญ่ FINALE');
      } else if (c === 'text') {
        var txt = String(typeof cmd.s === 'string' && cmd.s ? cmd.s : '2027').slice(0, 32);
        try { FW.text(txt); } catch (e3) {}
      } else if (c === 'countdown') {
        startManualCountdown();
      } else if (c === 'volume') {
        var vol = clamp(parseFloat(cmd.v), 0, 1);
        state.volume = vol;
        try { SND.setVolume(vol); } catch (e4) {}
        publishState(false);
      } else if (c === 'mute') {
        var muteOn = typeof cmd.on === 'boolean' ? cmd.on : !state.muted;
        state.muted = muteOn;
        try { SND.mute(muteOn); } catch (e5) {}
        showToast(muteOn ? 'ปิดเสียง' : 'เปิดเสียง');
        publishState(true);
      } else if (c === 'clear') {
        try { FW.clear(); } catch (e6) {}
      } else if (c === 'hud') {
        clearHudTimers();
        var nextHud = typeof cmd.show === 'boolean' ? cmd.show : !state.hudVisible;
        setHudVisible(nextHud);
      } else if (c === 'ping') {
        if (!newlyConnected) publishState(true);
      }
    }

    // MQTT over WSS subscription (zero CORS issues, auto-failover + reconnect)
    var seenMap = {};
    var seenQueue = [];

    function markSeen(id) {
      if (!id) return true;
      if (seenMap[id]) return false;
      seenMap[id] = true;
      seenQueue.push(id);
      if (seenQueue.length > 250) {
        var old = seenQueue.shift();
        delete seenMap[old];
      }
      return true;
    }

    function processCommandJson(raw) {
      if (!raw) return;
      var payload;
      try {
        payload = JSON.parse(raw);
      } catch (e) {
        return;
      }
      if (!payload || typeof payload !== 'object' || !payload.c) return;
      if (payload.id) {
        if (!markSeen(String(payload.id))) return;
      }
      // Ignore messages older than 15s (using server-synced time)
      if (typeof payload.ts === 'number' && !isNaN(payload.ts)) {
        var ageMs = serverNow() - payload.ts;
        if (ageMs > 15000) return;
      }
      handleCommand(payload);
    }

    if (window.PluMQTT && typeof window.PluMQTT.createClient === 'function') {
      mqttClient = window.PluMQTT.createClient({
        brokers: MQTT_BROKERS,
        clientIdPrefix: 'tv' + room,
        keepaliveSec: 25,
        onConnect: function () {
          // If phone was already connected, re-announce fresh state
          if (state.connected) publishState(true);
        },
        onMessage: function (topic, payload) {
          if (topic === cmdTopic) processCommandJson(payload);
        }
      });
      mqttClient.subscribe(cmdTopic);
      mqttClient.connect();
    }

    // TV remote & keyboard controls
    document.addEventListener('keydown', function (ev) {
      var code = ev.keyCode || ev.which || 0;
      var key = ev.key || '';

      // Ignore pure modifier keys while waiting to start
      if (!state.started) {
        if (code === 16 || code === 17 || code === 18 || code === 91 || code === 92) return;
        ev.preventDefault();
        startShow();
        return;
      }

      if (code === 13 || key === 'Enter' || code === 32 || key === ' ') {
        ev.preventDefault();
        try { FW.launch(); } catch (e) {}
      } else if (code === 37 || key === 'ArrowLeft') {
        ev.preventDefault();
        launchByIndex(state.typeIndex - 1);
      } else if (code === 39 || key === 'ArrowRight') {
        ev.preventDefault();
        launchByIndex(state.typeIndex + 1);
      } else if (code === 38 || key === 'ArrowUp') {
        ev.preventDefault();
        try { FW.text('2027'); } catch (e2) {}
      } else if (code === 40 || key === 'ArrowDown' || code === 403 || key === 'ColorF0Red') {
        ev.preventDefault();
        var nextAuto = !state.auto;
        setAutoMode(nextAuto, state.intensity, true);
        showToast(nextAuto ? ('เปิด AUTO ระดับ ' + state.intensity) : 'ปิดโหมด AUTO');
      } else if (code === 404 || key === 'ColorF1Green' || code === 70) {
        ev.preventDefault();
        try { FW.finale(); } catch (e3) {}
        showToast('จุดฉลองใหญ่ FINALE');
      } else if (code === 405 || key === 'ColorF2Yellow') {
        ev.preventDefault();
        try { FW.text('2027'); } catch (e4) {}
      } else if (code === 406 || key === 'ColorF3Blue' || code === 72 || code === 73 || code === 457) {
        ev.preventDefault();
        clearHudTimers();
        setHudVisible(!state.hudVisible);
      } else if (code === 77) {
        ev.preventDefault();
        state.muted = !state.muted;
        try { SND.mute(state.muted); } catch (e5) {}
        showToast(state.muted ? 'ปิดเสียง' : 'เปิดเสียง');
        publishState(true);
      } else if (code === 67) {
        ev.preventDefault();
        try { FW.clear(); } catch (e6) {}
      } else if (code >= 48 && code <= 57) {
        ev.preventDefault();
        launchByIndex(code - 48);
      } else if (code >= 96 && code <= 105) {
        ev.preventDefault();
        launchByIndex(code - 96);
      }
    });

    // Re-acquire wakeLock & verify clock/connection on tab restore
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        if (state.started && !wakeLockRef) requestWakeLock();
        syncClock();
        if (mqttClient) mqttClient.reconnectNow();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
