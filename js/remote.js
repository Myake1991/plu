(function () {
  'use strict';

  var MQTT_BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt'
  ];
  var TOPIC_PREFIX = 'myake1991/plu27/';
  var MIN_SEND_GAP_MS = 120;

  var FIREWORK_TYPES = [
    { id: 'peony', th: 'ดอกโบตั๋น', en: 'Peony', emoji: '🌸' },
    { id: 'chrysanthemum', th: 'เบญจมาศ', en: 'Chrysanthemum', emoji: '🌼' },
    { id: 'willow', th: 'หลิวทอง', en: 'Willow', emoji: '🌾' },
    { id: 'kamuro', th: 'คามูโระ', en: 'Kamuro Gold', emoji: '✨' },
    { id: 'brocade', th: 'มงกุฎทอง', en: 'Brocade Crown', emoji: '👑' },
    { id: 'dahlia', th: 'รักเร่ใหญ่', en: 'Dahlia', emoji: '🌺' },
    { id: 'palm', th: 'ต้นปาล์ม', en: 'Palm', emoji: '🌴' },
    { id: 'ring', th: 'วงแหวน', en: 'Ring', emoji: '⭕' },
    { id: 'doublering', th: 'วงแหวนซ้อน', en: 'Double Ring', emoji: '💫' },
    { id: 'saturn', th: 'ดาวเสาร์', en: 'Saturn', emoji: '🪐' },
    { id: 'crossette', th: 'แตกกระจาย', en: 'Crossette', emoji: '✴️' },
    { id: 'strobe', th: 'กระพริบระยับ', en: 'Strobe', emoji: '🌟' },
    { id: 'crackle', th: 'เม็ดแตกเปาะแปะ', en: 'Crackle', emoji: '⚡' },
    { id: 'horsetail', th: 'หางม้าทอง', en: 'Horsetail', emoji: '☄️' },
    { id: 'multibreak', th: 'ระเบิดซ้อน', en: 'Multi-break', emoji: '🎆' },
    { id: 'spiral', th: 'เกลียวหมุน', en: 'Spiral', emoji: '🌀' },
    { id: 'fish', th: 'ฝูงปลาไฟ', en: 'Fish', emoji: '🐟' },
    { id: 'timerain', th: 'ฝนดาวตก', en: 'Time Rain', emoji: '🌧️' },
    { id: 'niagara', th: 'น้ำตกไฟ', en: 'Niagara', emoji: '🌊' },
    { id: 'heart', th: 'หัวใจ', en: 'Heart', emoji: '❤️' },
    { id: 'star', th: 'ดาว', en: 'Star', emoji: '⭐' },
    { id: 'smiley', th: 'หน้ายิ้ม', en: 'Smiley', emoji: '😊' },
    { id: 'text2027', th: 'พลุ 2027', en: 'Text 2027', emoji: '🎉' },
    { id: 'mine', th: 'พลุน้ำพุพื้น', en: 'Ground Mine', emoji: '🌋' },
    { id: 'fan', th: 'แผงพลุพัด', en: 'Fan Sweep', emoji: '🎇' },
    { id: 'comet', th: 'ดาวหางพุ่ง', en: 'Comet', emoji: '🌠' }
  ];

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

  function vibrate(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) {}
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

  function init() {
    var query = parseQuery(window.location.search);
    var roomInput = document.getElementById('room-input');
    var roomForm = document.getElementById('room-form');
    var connPill = document.getElementById('conn-pill');
    var connText = document.getElementById('conn-text');
    var fpsChip = document.getElementById('tv-fps');
    var btnFinale = document.getElementById('btn-finale');
    var btnCountdown = document.getElementById('btn-countdown');
    var btnRandom = document.getElementById('btn-random');
    var btnAuto = document.getElementById('btn-auto');
    var autoLabel = document.getElementById('auto-label');
    var intButtons = document.querySelectorAll('.btn-int');
    var btnText2027 = document.getElementById('btn-text-2027');
    var btnTextHny = document.getElementById('btn-text-hny');
    var customTextForm = document.getElementById('custom-text-form');
    var customTextInput = document.getElementById('custom-text-input');
    var typesGrid = document.getElementById('types-grid');
    var btnMute = document.getElementById('btn-mute');
    var muteIcon = document.getElementById('mute-icon');
    var volumeSlider = document.getElementById('volume-slider');
    var volumeVal = document.getElementById('volume-val');
    var btnHud = document.getElementById('btn-hud');
    var btnClear = document.getElementById('btn-clear');
    var toastEl = document.getElementById('remote-toast');

    var state = {
      room: '',
      connected: false,
      auto: true,
      intensity: 2,
      muted: false,
      volume: 85,
      draggingVol: false,
      clockOffsetMs: 0
    };

    var msgSeq = 0;
    function serverNow() {
      return Date.now() + state.clockOffsetMs;
    }

    function syncClock() {
      httpHeadDate(window.location.href, function (err, dateHdr, t0, t1) {
        if (err || !dateHdr) return;
        var parsed = Date.parse(dateHdr);
        if (isNaN(parsed)) return;
        var rtt = Math.max(0, t1 - t0);
        state.clockOffsetMs = (parsed + rtt / 2) - t1;
      });
    }
    syncClock();

    // Toast feedback
    var toastTimer = null;
    function showToast(msg) {
      if (!toastEl) return;
      if (toastTimer) clearTimeout(toastTimer);
      toastEl.textContent = msg;
      toastEl.classList.remove('is-hidden');
      toastEl.classList.remove('is-fading');
      toastTimer = setTimeout(function () {
        toastEl.classList.add('is-fading');
        setTimeout(function () {
          toastEl.classList.add('is-hidden');
        }, 220);
      }, 1300);
    }

    function setConnectionStatus(mode, text) {
      connPill.classList.remove('is-online', 'is-waiting');
      if (mode === 'online') {
        connPill.classList.add('is-online');
        state.connected = true;
      } else if (mode === 'waiting') {
        connPill.classList.add('is-waiting');
        state.connected = false;
      } else {
        state.connected = false;
      }
      connText.textContent = text;
    }

    function renderAutoUI() {
      if (state.auto) {
        btnAuto.classList.add('is-on');
        btnAuto.setAttribute('aria-pressed', 'true');
        autoLabel.textContent = 'AUTO เปิดอยู่';
      } else {
        btnAuto.classList.remove('is-on');
        btnAuto.setAttribute('aria-pressed', 'false');
        autoLabel.textContent = 'AUTO ปิดอยู่';
      }
      for (var i = 0; i < intButtons.length; i++) {
        var lvl = parseInt(intButtons[i].getAttribute('data-i'), 10);
        if (lvl === state.intensity) intButtons[i].classList.add('is-active');
        else intButtons[i].classList.remove('is-active');
      }
    }

    function renderAudioUI() {
      if (state.muted) {
        btnMute.classList.add('is-muted');
        btnMute.setAttribute('aria-pressed', 'true');
        muteIcon.textContent = '🔇';
      } else {
        btnMute.classList.remove('is-muted');
        btnMute.setAttribute('aria-pressed', 'false');
        muteIcon.textContent = state.volume <= 0 ? '🔈' : '🔊';
      }
      if (!state.draggingVol) {
        volumeSlider.value = String(state.volume);
        volumeVal.textContent = state.volume + '%';
      }
    }

    // Build type tiles
    function buildTypeTiles(list) {
      typesGrid.innerHTML = '';
      for (var i = 0; i < list.length; i++) {
        (function (item) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'tile-btn';
          btn.setAttribute('data-type', item.id);

          var emoji = document.createElement('span');
          emoji.className = 'tile-emoji';
          emoji.setAttribute('aria-hidden', 'true');
          emoji.textContent = item.emoji;

          var copy = document.createElement('span');
          copy.className = 'tile-copy';

          var th = document.createElement('span');
          th.className = 'tile-th';
          th.textContent = item.th;

          var en = document.createElement('span');
          en.className = 'tile-en';
          en.textContent = item.en;

          copy.appendChild(th);
          copy.appendChild(en);
          btn.appendChild(emoji);
          btn.appendChild(copy);

          btn.addEventListener('click', function () {
            vibrate(16);
            btn.classList.add('is-fired');
            setTimeout(function () { btn.classList.remove('is-fired'); }, 180);
            sendCmd({ c: 'launch', t: item.id });
          });

          typesGrid.appendChild(btn);
        })(list[i]);
      }
    }

    buildTypeTiles(FIREWORK_TYPES);
    renderAutoUI();
    renderAudioUI();

    // MQTT client & throttled command queue (>=120ms apart)
    var mqttClient = null;
    var sendQueue = [];
    var sendTimer = null;
    var lastSendAt = 0;
    var cmdTopic = '';
    var stateTopic = '';

    function flushQueue() {
      if (sendTimer) {
        clearTimeout(sendTimer);
        sendTimer = null;
      }
      if (!sendQueue.length || !state.room || !cmdTopic || !mqttClient) return;
      var elapsed = Date.now() - lastSendAt;
      if (elapsed < MIN_SEND_GAP_MS) {
        sendTimer = setTimeout(flushQueue, MIN_SEND_GAP_MS - elapsed);
        return;
      }
      var payload = sendQueue.shift();
      lastSendAt = Date.now();
      msgSeq++;
      var envelope = {};
      var keys = Object.keys(payload);
      for (var k = 0; k < keys.length; k++) envelope[keys[k]] = payload[keys[k]];
      envelope.id = Date.now().toString(36) + '-' + msgSeq + '-' + Math.floor(Math.random() * 10000);
      envelope.ts = Math.round(serverNow());
      mqttClient.publish(cmdTopic, JSON.stringify(envelope));
      if (sendQueue.length) {
        sendTimer = setTimeout(flushQueue, MIN_SEND_GAP_MS);
      }
    }

    function sendCmd(payload) {
      if (!state.room) {
        showToast('กรุณากรอกรหัสห้องทีวีก่อน');
        if (roomInput) roomInput.focus();
        return;
      }
      // Coalesce repeated volume messages so slider drags stay snappy
      if (payload.c === 'volume') {
        for (var i = sendQueue.length - 1; i >= 0; i--) {
          if (sendQueue[i].c === 'volume') sendQueue.splice(i, 1);
        }
      }
      // Cap queue length to avoid backlog on slow links
      if (sendQueue.length > 10) sendQueue.shift();
      sendQueue.push(payload);
      flushQueue();
    }

    var seenStateIds = {};
    var seenStateQueue = [];
    function markStateSeen(id) {
      if (!id) return true;
      if (seenStateIds[id]) return false;
      seenStateIds[id] = true;
      seenStateQueue.push(id);
      if (seenStateQueue.length > 100) {
        delete seenStateIds[seenStateQueue.shift()];
      }
      return true;
    }

    function applyTvState(raw) {
      if (!raw) return;
      var msg;
      try {
        msg = JSON.parse(raw);
      } catch (e) {
        return;
      }
      if (!msg || msg.c !== 'state') return;
      if (msg.id && !markStateSeen(String(msg.id))) return;

      setConnectionStatus('online', 'เชื่อมต่อทีวีแล้ว');
      if (typeof msg.auto === 'boolean') state.auto = msg.auto;
      if (typeof msg.i === 'number' && msg.i >= 1 && msg.i <= 3) state.intensity = Math.round(msg.i);
      if (typeof msg.muted === 'boolean') state.muted = msg.muted;
      if (typeof msg.vol === 'number' && !state.draggingVol) {
        state.volume = Math.max(0, Math.min(100, Math.round(msg.vol * 100)));
      }
      if (typeof msg.fps === 'number' && msg.fps > 0 && fpsChip) {
        fpsChip.textContent = msg.fps + ' fps';
      }
      renderAutoUI();
      renderAudioUI();
    }

    function stopSub() {
      if (mqttClient) {
        mqttClient.close();
        mqttClient = null;
      }
      if (sendTimer) {
        clearTimeout(sendTimer);
        sendTimer = null;
      }
    }

    function connectToRoom(rawRoom) {
      var clean = sanitizeRoom(rawRoom);
      stopSub();
      sendQueue = [];
      seenStateIds = {};
      seenStateQueue = [];
      state.room = clean;
      cmdTopic = clean ? (TOPIC_PREFIX + clean + '/cmd') : '';
      stateTopic = clean ? (TOPIC_PREFIX + clean + '/state') : '';
      if (roomInput) roomInput.value = clean;
      if (fpsChip) fpsChip.textContent = '';

      if (!clean) {
        setConnectionStatus('offline', 'ยังไม่เชื่อมต่อ');
        return;
      }

      try { window.localStorage.setItem('plu_room', clean); } catch (e) {}
      setConnectionStatus('waiting', 'รอทีวีตอบกลับ...');

      if (window.PluMQTT && typeof window.PluMQTT.createClient === 'function') {
        var sentInitialPing = false;
        mqttClient = window.PluMQTT.createClient({
          brokers: MQTT_BROKERS,
          clientIdPrefix: 'ph' + clean,
          keepaliveSec: 25,
          pingIntervalMs: 20000,
          onConnect: function (url, activeCount) {
            if (state.room !== clean) return;
            // Send ping on first broker connect or when recovering from full drop
            if (!sentInitialPing || activeCount === 1) {
              sentInitialPing = true;
              sendCmd({ c: 'ping' });
            }
          },
          onDisconnect: function () {
            if (state.room === clean && state.connected) {
              setConnectionStatus('waiting', 'กำลังเชื่อมต่อใหม่...');
            }
          },
          onMessage: function (topic, payload) {
            if (topic === stateTopic) applyTvState(payload);
          }
        });
        mqttClient.subscribe(stateTopic);
        mqttClient.connect();
      }
    }

    // Bind room form
    roomForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var code = sanitizeRoom(roomInput.value);
      if (!code) {
        showToast('กรอกรหัสห้อง 4 หลักบนจอทีวี');
        return;
      }
      vibrate(20);
      roomInput.blur();
      connectToRoom(code);
      showToast('กำลังเชื่อมต่อห้อง ' + code);
    });

    // Main controls
    btnFinale.addEventListener('click', function () {
      vibrate([22, 32, 42]);
      sendCmd({ c: 'finale' });
      showToast('จุดฉลองใหญ่ FINALE');
    });

    btnCountdown.addEventListener('click', function () {
      vibrate([25, 40, 25]);
      sendCmd({ c: 'countdown' });
      showToast('เริ่มนับถอยหลัง 10 วิ');
    });

    btnRandom.addEventListener('click', function () {
      vibrate(18);
      sendCmd({ c: 'launch' });
    });

    btnAuto.addEventListener('click', function () {
      vibrate(18);
      state.auto = !state.auto;
      renderAutoUI();
      sendCmd({ c: 'auto', on: state.auto, i: state.intensity });
      showToast(state.auto ? ('เปิด AUTO ระดับ ' + state.intensity) : 'ปิด AUTO');
    });

    for (var j = 0; j < intButtons.length; j++) {
      intButtons[j].addEventListener('click', function () {
        vibrate(16);
        var lvl = parseInt(this.getAttribute('data-i'), 10);
        state.intensity = lvl;
        state.auto = true;
        renderAutoUI();
        sendCmd({ c: 'auto', on: true, i: lvl });
        showToast('ตั้ง AUTO ระดับ ' + lvl);
      });
    }

    btnText2027.addEventListener('click', function () {
      vibrate(20);
      sendCmd({ c: 'text', s: '2027' });
      showToast('ยิงข้อความ 2027');
    });

    btnTextHny.addEventListener('click', function () {
      vibrate(20);
      sendCmd({ c: 'text', s: 'HAPPY NEW YEAR' });
      showToast('ยิง HAPPY NEW YEAR');
    });

    customTextForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var txt = (customTextInput.value || '').trim().slice(0, 24);
      if (!txt) return;
      vibrate(20);
      customTextInput.blur();
      sendCmd({ c: 'text', s: txt });
      showToast('ยิงคำว่า ' + txt);
    });

    // Bottom dock
    btnMute.addEventListener('click', function () {
      vibrate(15);
      state.muted = !state.muted;
      renderAudioUI();
      sendCmd({ c: 'mute', on: state.muted });
      showToast(state.muted ? 'ปิดเสียงทีวี' : 'เปิดเสียงทีวี');
    });

    function onVolDragStart() { state.draggingVol = true; }
    function onVolDragEnd() { state.draggingVol = false; }
    volumeSlider.addEventListener('touchstart', onVolDragStart, { passive: true });
    volumeSlider.addEventListener('mousedown', onVolDragStart);
    volumeSlider.addEventListener('touchend', onVolDragEnd, { passive: true });
    volumeSlider.addEventListener('mouseup', onVolDragEnd);
    volumeSlider.addEventListener('change', onVolDragEnd);

    var volSendTimer = null;
    volumeSlider.addEventListener('input', function () {
      var v = parseInt(volumeSlider.value, 10);
      if (isNaN(v)) v = 0;
      state.volume = v;
      volumeVal.textContent = v + '%';
      if (v > 0 && state.muted) {
        state.muted = false;
        renderAudioUI();
      }
      if (volSendTimer) clearTimeout(volSendTimer);
      volSendTimer = setTimeout(function () {
        volSendTimer = null;
        sendCmd({ c: 'volume', v: Math.round(v) / 100 });
      }, 150);
    });

    btnHud.addEventListener('click', function () {
      vibrate(14);
      sendCmd({ c: 'hud' });
      showToast('สลับการแสดง QR บนทีวี');
    });

    btnClear.addEventListener('click', function () {
      vibrate(14);
      sendCmd({ c: 'clear' });
      showToast('ล้างหน้าจอทีวี');
    });

    // Re-ping on return from background
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.room) {
        syncClock();
        if (mqttClient) mqttClient.reconnectNow();
        sendCmd({ c: 'ping' });
      }
    });

    // Initial room: ?room= overrides localStorage
    var initialRoom = sanitizeRoom(query.room);
    if (!initialRoom) {
      try { initialRoom = sanitizeRoom(window.localStorage.getItem('plu_room')); } catch (e4) {}
    }
    if (initialRoom) {
      connectToRoom(initialRoom);
    } else {
      setConnectionStatus('offline', 'ยังไม่เชื่อมต่อ');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
