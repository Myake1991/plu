/*
 * mqtt-mini.js — Tiny zero-dependency MQTT 3.1.1 over WebSocket client (window.PluMQTT)
 * Connects to ALL configured brokers simultaneously for zero-downtime redundancy.
 * Target: Samsung Tizen TV browser (Chromium 63+) & mobile browsers.
 * Supports UTF-8 topics/payloads, QoS 0, PINGREQ keepalive (~20s), backoff 1s->10s, resubscribe.
 * ES2017 max, plain IIFE.
 */
(function () {
  'use strict';

  function encodeUtf8(str) {
    var s = String(str);
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code < 0x80) {
        out.push(code);
      } else if (code < 0x800) {
        out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
        var next = s.charCodeAt(++i);
        if (next >= 0xdc00 && next <= 0xdfff) {
          var cp = 0x10000 + (((code - 0xd800) << 10) | (next - 0xdc00));
          out.push(
            0xf0 | (cp >> 18),
            0x80 | ((cp >> 12) & 0x3f),
            0x80 | ((cp >> 6) & 0x3f),
            0x80 | (cp & 0x3f)
          );
        }
      } else {
        out.push(
          0xe0 | (code >> 12),
          0x80 | ((code >> 6) & 0x3f),
          0x80 | (code & 0x3f)
        );
      }
    }
    return out;
  }

  function decodeUtf8(bytes, offset, length) {
    var end = offset + length;
    var out = '';
    var i = offset;
    while (i < end) {
      var c = bytes[i++];
      if (c < 0x80) {
        out += String.fromCharCode(c);
      } else if (c >= 0xc0 && c < 0xe0 && i < end) {
        out += String.fromCharCode(((c & 0x1f) << 6) | (bytes[i++] & 0x3f));
      } else if (c >= 0xe0 && c < 0xf0 && i + 1 < end) {
        var c2 = bytes[i++];
        var c3 = bytes[i++];
        out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
      } else if (c >= 0xf0 && i + 2 < end) {
        var b2 = bytes[i++];
        var b3 = bytes[i++];
        var b4 = bytes[i++];
        var cp = ((c & 0x07) << 18) | ((b2 & 0x3f) << 12) | ((b3 & 0x3f) << 6) | (b4 & 0x3f);
        cp -= 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      }
    }
    return out;
  }

  function writeMqttString(arr, str) {
    var utf = encodeUtf8(str);
    var len = utf.length;
    arr.push((len >> 8) & 0xff, len & 0xff);
    for (var i = 0; i < len; i++) arr.push(utf[i]);
  }

  function encodeRemainingLength(len) {
    var bytes = [];
    var x = len;
    do {
      var digit = x % 128;
      x = Math.floor(x / 128);
      if (x > 0) digit = digit | 0x80;
      bytes.push(digit);
    } while (x > 0);
    return bytes;
  }

  function buildPacket(headerByte, body) {
    var rem = encodeRemainingLength(body.length);
    var buf = new Uint8Array(1 + rem.length + body.length);
    buf[0] = headerByte;
    var p = 1;
    for (var i = 0; i < rem.length; i++) buf[p++] = rem[i];
    for (var j = 0; j < body.length; j++) buf[p++] = body[j];
    return buf;
  }

  function concatBytes(a, b) {
    if (!a || a.length === 0) return b;
    var out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }

  function randomClientId(prefix) {
    var r = Math.floor(Math.random() * 0xffffff).toString(16);
    var t = Date.now().toString(36).slice(-5);
    return (prefix || 'plu') + '_' + t + '_' + r;
  }

  function createSingleBroker(url, opts, callbacks) {
    var clientId = randomClientId(opts.clientIdPrefix);
    var keepaliveSec = opts.keepaliveSec || 25;
    var pingIntervalMs = opts.pingIntervalMs || 20000;

    var ws = null;
    var connected = false;
    var closed = false;
    var pingTimer = null;
    var retryTimer = null;
    var connectTimer = null;
    var retryDelay = 1000;
    var packetId = 1;
    var rxBuf = new Uint8Array(0);

    function nextPacketId() {
      packetId = (packetId % 65000) + 1;
      return packetId;
    }

    function clearTimers() {
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
    }

    function sendRaw(u8) {
      if (!ws || ws.readyState !== 1) return false;
      try {
        ws.send(u8.buffer ? u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) : u8);
        return true;
      } catch (e) {
        return false;
      }
    }

    function sendConnect() {
      var body = [
        0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, // "MQTT"
        0x04,                               // protocol level 3.1.1
        0x02,                               // Clean session
        (keepaliveSec >> 8) & 0xff, keepaliveSec & 0xff
      ];
      writeMqttString(body, clientId);
      sendRaw(buildPacket(0x10, body));
    }

    function sendSubscribe(topic) {
      var id = nextPacketId();
      var body = [(id >> 8) & 0xff, id & 0xff];
      writeMqttString(body, topic);
      body.push(0x00); // QoS 0
      sendRaw(buildPacket(0x82, body));
    }

    function sendUnsubscribe(topic) {
      var id = nextPacketId();
      var body = [(id >> 8) & 0xff, id & 0xff];
      writeMqttString(body, topic);
      sendRaw(buildPacket(0xa2, body));
    }

    function sendPublish(topic, payloadStr) {
      var body = [];
      writeMqttString(body, topic);
      var payloadBytes = encodeUtf8(payloadStr);
      for (var i = 0; i < payloadBytes.length; i++) body.push(payloadBytes[i]);
      return sendRaw(buildPacket(0x30, body));
    }

    function sendPing() {
      sendRaw(new Uint8Array([0xc0, 0x00]));
    }

    function handleIncoming(chunk) {
      rxBuf = concatBytes(rxBuf, chunk);
      while (rxBuf.length >= 2) {
        var header = rxBuf[0];
        var pktType = (header >> 4) & 0x0f;

        var multiplier = 1;
        var remLen = 0;
        var pos = 1;
        var complete = false;
        while (pos < rxBuf.length) {
          var digit = rxBuf[pos++];
          remLen += (digit & 127) * multiplier;
          if ((digit & 128) === 0) {
            complete = true;
            break;
          }
          multiplier *= 128;
          if (multiplier > 128 * 128 * 128) {
            rxBuf = new Uint8Array(0);
            return;
          }
        }
        if (!complete || rxBuf.length < pos + remLen) {
          return;
        }

        var start = pos;
        var end = pos + remLen;

        if (pktType === 2) {
          if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
          if (remLen >= 2 && rxBuf[start + 1] === 0) {
            connected = true;
            retryDelay = 1000;
            var topics = callbacks.getTopics();
            for (var k = 0; k < topics.length; k++) {
              sendSubscribe(topics[k]);
            }
            if (pingTimer) clearInterval(pingTimer);
            pingTimer = setInterval(sendPing, pingIntervalMs);
            callbacks.onBrokerConnect(url);
          } else {
            forceReconnect();
            return;
          }
        } else if (pktType === 3) {
          if (remLen >= 2) {
            var topicLen = (rxBuf[start] << 8) | rxBuf[start + 1];
            var topicStart = start + 2;
            var payloadStart = topicStart + topicLen;
            var qos = (header >> 1) & 0x03;
            if (qos > 0) payloadStart += 2;
            if (payloadStart <= end) {
              var topic = decodeUtf8(rxBuf, topicStart, topicLen);
              var payload = decodeUtf8(rxBuf, payloadStart, end - payloadStart);
              callbacks.onMessage(topic, payload, url);
            }
          }
        }

        rxBuf = rxBuf.subarray(end);
      }
    }

    function scheduleReconnect() {
      if (closed || retryTimer) return;
      var wait = retryDelay;
      retryDelay = Math.min(10000, Math.round(retryDelay * 1.6));
      retryTimer = setTimeout(function () {
        retryTimer = null;
        openSocket();
      }, wait);
    }

    function forceReconnect() {
      var wasConnected = connected;
      connected = false;
      clearTimers();
      rxBuf = new Uint8Array(0);
      if (ws) {
        var old = ws;
        ws = null;
        try {
          old.onopen = null;
          old.onmessage = null;
          old.onerror = null;
          old.onclose = null;
          old.close();
        } catch (e) {}
      }
      if (wasConnected) {
        callbacks.onBrokerDisconnect(url);
      }
      scheduleReconnect();
    }

    function openSocket() {
      if (closed || typeof window.WebSocket !== 'function') return;
      if (ws) forceReconnect();
      rxBuf = new Uint8Array(0);
      var socket;
      try {
        socket = new window.WebSocket(url, ['mqtt']);
        socket.binaryType = 'arraybuffer';
      } catch (e) {
        scheduleReconnect();
        return;
      }
      ws = socket;

      connectTimer = setTimeout(function () {
        connectTimer = null;
        if (!connected && ws === socket) forceReconnect();
      }, 6500);

      socket.onopen = function () {
        if (ws !== socket) return;
        sendConnect();
      };
      socket.onmessage = function (ev) {
        if (ws !== socket || !ev || !ev.data) return;
        if (ev.data instanceof ArrayBuffer) {
          handleIncoming(new Uint8Array(ev.data));
        }
      };
      socket.onerror = function () {
        if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
        if (ws === socket) forceReconnect();
      };
      socket.onclose = function () {
        if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
        if (ws === socket) forceReconnect();
      };
    }

    return {
      url: url,
      connect: function () {
        closed = false;
        if (!ws && !retryTimer) openSocket();
      },
      subscribe: function (topic) {
        if (connected) sendSubscribe(topic);
      },
      unsubscribe: function (topic) {
        if (connected) sendUnsubscribe(topic);
      },
      publish: function (topic, payloadStr) {
        if (!connected) return false;
        return sendPublish(topic, payloadStr);
      },
      isConnected: function () {
        return connected;
      },
      reconnectNow: function () {
        if (!connected && !closed) {
          retryDelay = 1000;
          forceReconnect();
        }
      },
      close: function () {
        closed = true;
        connected = false;
        clearTimers();
        if (ws) {
          var old = ws;
          ws = null;
          try {
            old.onopen = null;
            old.onmessage = null;
            old.onerror = null;
            old.onclose = null;
            old.close();
          } catch (e) {}
        }
      }
    };
  }

  function createClient(opts) {
    var brokers = (opts && opts.brokers && opts.brokers.length)
      ? opts.brokers.slice()
      : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
    var onConnect = (opts && opts.onConnect) || function () {};
    var onDisconnect = (opts && opts.onDisconnect) || function () {};
    var onMessage = (opts && opts.onMessage) || function () {};

    var subscriptions = {};
    var pendingPub = [];
    var clients = [];
    var activeCount = 0;

    function countConnected() {
      var n = 0;
      for (var i = 0; i < clients.length; i++) {
        if (clients[i].isConnected()) n++;
      }
      return n;
    }

    var callbacks = {
      getTopics: function () {
        return Object.keys(subscriptions);
      },
      onBrokerConnect: function (url) {
        var prev = activeCount;
        activeCount = countConnected();
        // Flush any buffered messages when the first broker comes up
        if (prev === 0 && pendingPub.length > 0) {
          var batch = pendingPub.slice();
          pendingPub = [];
          for (var i = 0; i < batch.length; i++) {
            publishToAll(batch[i].topic, batch[i].payload);
          }
        }
        try { onConnect(url, activeCount); } catch (e) {}
      },
      onBrokerDisconnect: function () {
        activeCount = countConnected();
        if (activeCount === 0) {
          try { onDisconnect(); } catch (e) {}
        }
      },
      onMessage: function (topic, payload, url) {
        try { onMessage(topic, payload, url); } catch (e) {}
      }
    };

    function publishToAll(topic, payloadStr) {
      var sent = 0;
      for (var i = 0; i < clients.length; i++) {
        if (clients[i].publish(topic, payloadStr)) sent++;
      }
      return sent > 0;
    }

    for (var b = 0; b < brokers.length; b++) {
      clients.push(createSingleBroker(brokers[b], opts || {}, callbacks));
    }

    return {
      connect: function () {
        for (var i = 0; i < clients.length; i++) clients[i].connect();
      },
      subscribe: function (topic) {
        subscriptions[topic] = true;
        for (var i = 0; i < clients.length; i++) clients[i].subscribe(topic);
      },
      unsubscribe: function (topic) {
        if (subscriptions[topic]) delete subscriptions[topic];
        for (var i = 0; i < clients.length; i++) clients[i].unsubscribe(topic);
      },
      publish: function (topic, payloadStr) {
        if (publishToAll(topic, payloadStr)) return true;
        if (pendingPub.length > 8) pendingPub.shift();
        pendingPub.push({ topic: topic, payload: payloadStr });
        return false;
      },
      isConnected: function () {
        return countConnected() > 0;
      },
      connectedBrokers: function () {
        var list = [];
        for (var i = 0; i < clients.length; i++) {
          if (clients[i].isConnected()) list.push(clients[i].url);
        }
        return list;
      },
      reconnectNow: function () {
        for (var i = 0; i < clients.length; i++) clients[i].reconnectNow();
      },
      close: function () {
        for (var i = 0; i < clients.length; i++) clients[i].close();
        activeCount = 0;
      }
    };
  }

  window.PluMQTT = {
    createClient: createClient
  };
})();
