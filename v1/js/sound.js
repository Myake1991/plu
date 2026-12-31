(function (global) {
    'use strict';

    /* ------------------------------------------------------------------
     * window.SND — Procedural Web Audio API fireworks synthesizer
     * Target: Samsung Tizen TV browser (Chromium 63+) & mobile browsers
     * ES2017 max, zero external assets, zero dependencies.
     * ------------------------------------------------------------------ */

    var MAX_VOICES = 24;
    var SAMPLE_RATE_FALLBACK = 44100;

    var state = {
        ctx: null,
        unlocked: false,
        unlocking: false,
        muted: false,
        volume: 0.85,
        attachedFW: null,
        attachedHandlers: null,

        /* Pre-generated shared buffers */
        noiseWhite: null,
        noisePink: null,
        noiseBrown: null,
        reverbIR: null,

        /* Permanent master bus nodes */
        dryBus: null,
        reverbSend: null,
        reverbNode: null,
        reverbLP: null,
        reverbWet: null,
        echoSend: null,
        echoDelay: null,
        echoLP: null,
        echoFeedback: null,
        echoWet: null,
        sumBus: null,
        lowShelf: null,
        softClip: null,
        compressor: null,
        limiter: null,
        masterGain: null,

        /* Active voice tracking */
        voices: [],
        nextVoiceId: 1,
        droppedVoices: 0,
        stolenVoices: 0,
        totalEvents: 0,
        lastSplitMs: 0,
        hasStereoPanner: false,
        hasPanner: false,
        midnightTimers: []
    };

    /* ---------------------- Utility helpers --------------------------- */

    function clamp(v, lo, hi) {
        if (typeof v !== 'number' || isNaN(v)) {
            return lo;
        }
        return v < lo ? lo : (v > hi ? hi : v);
    }

    function rand(lo, hi) {
        return lo + Math.random() * (hi - lo);
    }

    function safeDisconnect(node) {
        if (!node) {
            return;
        }
        try {
            if (typeof node.onended !== 'undefined') {
                node.onended = null;
            }
        } catch (e) {}
        try {
            node.disconnect();
        } catch (e) {}
    }

    function safeStop(node, when) {
        if (!node || typeof node.stop !== 'function') {
            return;
        }
        try {
            if (typeof when === 'number') {
                node.stop(when);
            } else {
                node.stop(0);
            }
        } catch (e) {}
    }

    function randomOffset(buffer, clipDur) {
        if (!buffer || typeof buffer.duration !== 'number') {
            return 0;
        }
        var avail = buffer.duration - (clipDur || 0.2);
        if (avail <= 0.01) {
            return 0;
        }
        return Math.random() * avail;
    }

    function getAudioCtxCtor() {
        return global.AudioContext || global.webkitAudioContext || null;
    }

    function isReady() {
        return !!(state.ctx && state.unlocked && state.ctx.state !== 'closed');
    }

    function applyMasterGain(immediate) {
        if (!state.masterGain || !state.ctx) {
            return;
        }
        var target = state.muted ? 0 : state.volume;
        var now = state.ctx.currentTime;
        var param = state.masterGain.gain;
        try {
            param.cancelScheduledValues(now);
            if (immediate) {
                param.setValueAtTime(target, now);
            } else {
                param.setTargetAtTime(target, now, 0.015);
            }
        } catch (e) {
            try {
                param.value = target;
            } catch (e2) {}
        }
    }

    /* ---------------------- Buffer generation ------------------------- */

    function createWhiteNoiseBuffer(ctx, seconds) {
        var sr = ctx.sampleRate || SAMPLE_RATE_FALLBACK;
        var len = Math.floor(sr * seconds);
        var buf = ctx.createBuffer(1, len, sr);
        var data = buf.getChannelData(0);
        for (var i = 0; i < len; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        return buf;
    }

    function createPinkNoiseBuffer(ctx, seconds) {
        var sr = ctx.sampleRate || SAMPLE_RATE_FALLBACK;
        var len = Math.floor(sr * seconds);
        var buf = ctx.createBuffer(1, len, sr);
        var data = buf.getChannelData(0);
        var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        var maxAbs = 0.001;
        var i;
        for (i = 0; i < len; i++) {
            var white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            var s = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
            b6 = white * 0.115926;
            data[i] = s;
            var a = s < 0 ? -s : s;
            if (a > maxAbs) {
                maxAbs = a;
            }
        }
        var norm = 0.95 / maxAbs;
        for (i = 0; i < len; i++) {
            data[i] *= norm;
        }
        return buf;
    }

    function createBrownNoiseBuffer(ctx, seconds) {
        var sr = ctx.sampleRate || SAMPLE_RATE_FALLBACK;
        var len = Math.floor(sr * seconds);
        var buf = ctx.createBuffer(1, len, sr);
        var data = buf.getChannelData(0);
        var last = 0;
        var maxAbs = 0.001;
        var i;
        for (i = 0; i < len; i++) {
            var white = Math.random() * 2 - 1;
            last = (last + 0.045 * white) / 1.045;
            data[i] = last;
            var a = last < 0 ? -last : last;
            if (a > maxAbs) {
                maxAbs = a;
            }
        }
        var norm = 0.95 / maxAbs;
        for (i = 0; i < len; i++) {
            data[i] *= norm;
        }
        return buf;
    }

    /* Synthetic outdoor city/harbour impulse response:
     * sparse early reflections (buildings / water) + darkened diffuse air tail. */
    function createOutdoorImpulse(ctx, seconds) {
        var sr = ctx.sampleRate || SAMPLE_RATE_FALLBACK;
        var len = Math.floor(sr * seconds);
        var buf = ctx.createBuffer(2, len, sr);
        var ch, i;

        /* Early discrete skyline/harbour reflections (~120ms, 260ms, 450ms) */
        var early = [
            [0.072, 0.24],
            [0.120, 0.36],
            [0.185, 0.22],
            [0.260, 0.30],
            [0.355, 0.16],
            [0.450, 0.22],
            [0.575, 0.10]
        ];

        for (ch = 0; ch < 2; ch++) {
            var data = buf.getChannelData(ch);
            var lp = 0;
            var lp2 = 0;
            var maxAbs = 0.001;

            /* Diffuse outdoor decay with progressive low-pass darkening */
            for (i = 0; i < len; i++) {
                var t = i / sr;
                var env = Math.pow(1 - t / seconds, 2.35) * Math.exp(-t * 1.45);
                var w = Math.random() * 2 - 1;
                /* Soft open-air lowpass that darkens as t increases */
                var alpha = 0.26 - 0.18 * (t / seconds);
                if (alpha < 0.05) {
                    alpha = 0.05;
                }
                lp += alpha * (w - lp);
                lp2 += alpha * 1.15 * (lp - lp2);
                /* Gentle fade-in over first 18ms so direct sound stays crisp */
                var rise = t < 0.018 ? (t / 0.018) : 1;
                var sample = lp2 * env * rise * 0.65;
                data[i] = sample;
            }

            /* Stamp early discrete building/water echoes with slight L/R offset */
            for (var e = 0; e < early.length; e++) {
                var jitter = ch === 0 ? (e % 2 === 0 ? 0 : 0.014) : (e % 2 === 0 ? 0.019 : 0.004);
                var startIdx = Math.floor((early[e][0] + jitter) * sr);
                var amp = early[e][1] * (ch === 0 ? 1.0 : 0.94);
                var tapLen = Math.floor(0.032 * sr);
                var tapLP = 0;
                for (var k = 0; k < tapLen; k++) {
                    var idx = startIdx + k;
                    if (idx >= len) {
                        break;
                    }
                    var tk = k / tapLen;
                    var wTap = Math.random() * 2 - 1;
                    tapLP += 0.18 * (wTap - tapLP);
                    var tapEnv = Math.sin(tk * Math.PI);
                    data[idx] += tapLP * amp * tapEnv;
                }
            }

            for (i = 0; i < len; i++) {
                var a = data[i] < 0 ? -data[i] : data[i];
                if (a > maxAbs) {
                    maxAbs = a;
                }
            }
            var norm = 0.85 / maxAbs;
            for (i = 0; i < len; i++) {
                data[i] *= norm;
            }
        }
        return buf;
    }

    function createSoftClipCurve(drive) {
        var samples = 2048;
        var curve = new Float32Array(samples);
        var k = typeof drive === 'number' ? drive : 1.4;
        for (var i = 0; i < samples; i++) {
            var x = (i * 2) / (samples - 1) - 1;
            curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
        }
        return curve;
    }

    /* ---------------------- Master bus & panning ---------------------- */

    function buildMasterGraph(ctx) {
        state.dryBus = ctx.createGain();
        state.dryBus.gain.value = 1.0;

        state.sumBus = ctx.createGain();
        state.sumBus.gain.value = 0.95;

        state.reverbSend = ctx.createGain();
        state.reverbSend.gain.value = 0.85;

        state.echoSend = ctx.createGain();
        state.echoSend.gain.value = 0.7;

        /* Reverb branch */
        if (typeof ctx.createConvolver === 'function') {
            state.reverbNode = ctx.createConvolver();
            state.reverbNode.buffer = state.reverbIR;
            state.reverbLP = ctx.createBiquadFilter();
            state.reverbLP.type = 'lowpass';
            state.reverbLP.frequency.value = 1900;
            state.reverbLP.Q.value = 0.6;
            state.reverbWet = ctx.createGain();
            state.reverbWet.gain.value = 0.58;

            state.reverbSend.connect(state.reverbNode);
            state.reverbNode.connect(state.reverbLP);
            state.reverbLP.connect(state.reverbWet);
            state.reverbWet.connect(state.sumBus);
        }

        /* Distant skyline slap-echo branch */
        if (typeof ctx.createDelay === 'function') {
            state.echoDelay = ctx.createDelay(1.0);
            state.echoDelay.delayTime.value = 0.29;
            state.echoLP = ctx.createBiquadFilter();
            state.echoLP.type = 'lowpass';
            state.echoLP.frequency.value = 620;
            state.echoLP.Q.value = 0.5;
            state.echoFeedback = ctx.createGain();
            state.echoFeedback.gain.value = 0.22;
            state.echoWet = ctx.createGain();
            state.echoWet.gain.value = 0.26;

            state.echoSend.connect(state.echoDelay);
            state.echoDelay.connect(state.echoLP);
            state.echoLP.connect(state.echoFeedback);
            state.echoFeedback.connect(state.echoDelay);
            state.echoLP.connect(state.echoWet);
            state.echoWet.connect(state.sumBus);
        }

        state.dryBus.connect(state.sumBus);

        var chainTail = state.sumBus;

        /* Gentle low-shelf warmth for TV speakers */
        if (typeof ctx.createBiquadFilter === 'function') {
            state.lowShelf = ctx.createBiquadFilter();
            state.lowShelf.type = 'lowshelf';
            state.lowShelf.frequency.value = 120;
            state.lowShelf.gain.value = 2.5;
            chainTail.connect(state.lowShelf);
            chainTail = state.lowShelf;
        }

        /* Gentle soft-clipper to tame dense finale transients warmly */
        if (typeof ctx.createWaveShaper === 'function') {
            try {
                state.softClip = ctx.createWaveShaper();
                state.softClip.curve = createSoftClipCurve(1.4);
                state.softClip.oversample = 'none';
                chainTail.connect(state.softClip);
                chainTail = state.softClip;
            } catch (e) {}
        }

        /* Glue compressor + brickwall limiter so finale never clips */
        if (typeof ctx.createDynamicsCompressor === 'function') {
            state.compressor = ctx.createDynamicsCompressor();
            state.compressor.threshold.value = -16;
            state.compressor.knee.value = 14;
            state.compressor.ratio.value = 6;
            state.compressor.attack.value = 0.004;
            state.compressor.release.value = 0.18;
            chainTail.connect(state.compressor);
            chainTail = state.compressor;

            state.limiter = ctx.createDynamicsCompressor();
            state.limiter.threshold.value = -2.5;
            state.limiter.knee.value = 0;
            state.limiter.ratio.value = 20;
            state.limiter.attack.value = 0.002;
            state.limiter.release.value = 0.08;
            chainTail.connect(state.limiter);
            chainTail = state.limiter;
        }

        state.masterGain = ctx.createGain();
        state.masterGain.gain.value = state.muted ? 0 : state.volume;
        chainTail.connect(state.masterGain);
        state.masterGain.connect(ctx.destination);

        state.hasStereoPanner = typeof ctx.createStereoPanner === 'function';
        state.hasPanner = typeof ctx.createPanner === 'function';
    }

    function createPanNode(ctx, normX) {
        var pan = clamp((normX - 0.5) * 1.4, -0.8, 0.8);
        if (state.hasStereoPanner) {
            try {
                var sp = ctx.createStereoPanner();
                if (typeof sp.pan.setValueAtTime === 'function') {
                    sp.pan.setValueAtTime(pan, ctx.currentTime);
                } else {
                    sp.pan.value = pan;
                }
                return sp;
            } catch (e) {
                state.hasStereoPanner = false;
            }
        }
        if (state.hasPanner) {
            try {
                var p = ctx.createPanner();
                p.panningModel = 'equalpower';
                var z = Math.sqrt(Math.max(0.01, 1 - pan * pan));
                if (typeof p.setPosition === 'function') {
                    p.setPosition(pan, 0, z);
                } else if (p.positionX && typeof p.positionX.setValueAtTime === 'function') {
                    p.positionX.setValueAtTime(pan, ctx.currentTime);
                    p.positionZ.setValueAtTime(z, ctx.currentTime);
                }
                return p;
            } catch (e2) {
                state.hasPanner = false;
            }
        }
        return ctx.createGain();
    }

    function connectVoiceOutput(ctx, voice, outNode, dryAmt, revAmt, echoAmt) {
        var panNode = createPanNode(ctx, voice.x);
        voice.nodes.push(panNode);
        outNode.connect(panNode);

        if (dryAmt > 0 && state.dryBus) {
            var dg = ctx.createGain();
            dg.gain.value = dryAmt;
            voice.nodes.push(dg);
            panNode.connect(dg);
            dg.connect(state.dryBus);
        }
        if (revAmt > 0 && state.reverbSend && state.reverbNode) {
            var rg = ctx.createGain();
            rg.gain.value = revAmt;
            voice.nodes.push(rg);
            panNode.connect(rg);
            rg.connect(state.reverbSend);
        }
        if (echoAmt > 0 && state.echoSend && state.echoDelay) {
            var eg = ctx.createGain();
            eg.gain.value = echoAmt;
            voice.nodes.push(eg);
            panNode.connect(eg);
            eg.connect(state.echoSend);
        }
        return panNode;
    }

    /* ---------------------- Voice limiter / cleanup ------------------- */

    function cleanupVoice(voice) {
        if (!voice || voice.cleaned) {
            return;
        }
        voice.cleaned = true;

        if (voice.timer) {
            clearTimeout(voice.timer);
            voice.timer = null;
        }

        var idx = state.voices.indexOf(voice);
        if (idx !== -1) {
            state.voices.splice(idx, 1);
        }

        var i;
        for (i = 0; i < voice.stops.length; i++) {
            safeStop(voice.stops[i]);
        }
        voice.stops.length = 0;

        for (i = 0; i < voice.nodes.length; i++) {
            safeDisconnect(voice.nodes[i]);
        }
        voice.nodes.length = 0;
    }

    function reapExpiredVoices(now) {
        var i = state.voices.length - 1;
        var wallNow = Date.now();
        while (i >= 0) {
            var v = state.voices[i];
            if (v.cleaned || v.endTime <= now || (wallNow - v.wallStart > 14000)) {
                cleanupVoice(v);
            }
            i--;
        }
    }

    function allocateVoice(ctx, priority, normX, durationSec) {
        var now = ctx.currentTime;
        reapExpiredVoices(now);

        if (state.voices.length >= MAX_VOICES) {
            var victimIdx = -1;
            var victimPri = priority;
            var victimEnd = Infinity;

            for (var i = 0; i < state.voices.length; i++) {
                var cand = state.voices[i];
                if (cand.priority < victimPri || (cand.priority === victimPri && priority >= 3 && cand.endTime < victimEnd)) {
                    victimPri = cand.priority;
                    victimEnd = cand.endTime;
                    victimIdx = i;
                } else if (cand.priority < priority && cand.priority === victimPri && cand.endTime < victimEnd) {
                    victimEnd = cand.endTime;
                    victimIdx = i;
                }
            }

            if (victimIdx === -1) {
                state.droppedVoices++;
                return null;
            }
            state.stolenVoices++;
            cleanupVoice(state.voices[victimIdx]);
        }

        var voice = {
            id: state.nextVoiceId++,
            priority: priority,
            x: clamp(typeof normX === 'number' ? normX : 0.5, 0, 1),
            endTime: now + Math.max(0.1, durationSec) + 0.08,
            wallStart: Date.now(),
            nodes: [],
            stops: [],
            timer: null,
            cleaned: false
        };

        state.voices.push(voice);

        /* Backup timer guarantees zero node leaks even if onended never fires */
        var backupMs = Math.ceil((durationSec + 1.5) * 1000);
        voice.timer = setTimeout(function () {
            cleanupVoice(voice);
        }, backupMs);

        return voice;
    }

    function attachEndTrigger(voice, srcNode) {
        if (!voice || !srcNode) {
            return;
        }
        srcNode.onended = function () {
            cleanupVoice(voice);
        };
    }

    function attachSubSourceCleanup(srcNode) {
        if (!srcNode) {
            return;
        }
        srcNode.onended = function () {
            safeDisconnect(srcNode);
        };
    }

    /* ---------------------- Type profiles ----------------------------- */

    function normalizeType(type) {
        if (typeof type !== 'string') {
            return 'peony';
        }
        return type.toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    function getBurstProfile(typeKey) {
        switch (typeKey) {
            case 'salute':
            case 'flash':
            case 'thunder':
            case 'titanium':
                return {
                    subF0: 78, subF1: 26, subGain: 1.0, subDur: 0.36,
                    noise: 'white', lp0: 3200, lp1: 360, blastGain: 0.90, blastDur: 1.25,
                    crackGain: 1.0, crackFreq: 3400, crackType: 'highpass', crackQ: 0.7, crackDur: 0.018,
                    sizzle: 0, rev: 0.82, echo: 0.50, delayBase: 0.03
                };
            case 'kamuro':
            case 'willow':
            case 'brocade':
            case 'brocadecrown':
            case 'horsetail':
                return {
                    subF0: 55, subF1: 24, subGain: 0.94, subDur: 0.72,
                    noise: 'brown', lp0: 1150, lp1: 155, blastGain: 0.92, blastDur: 3.10,
                    crackGain: 0.38, crackFreq: 850, crackType: 'bandpass', crackQ: 0.8, crackDur: 0.045,
                    sizzle: 0.14, sizzleFreq: 3400, sizzleDur: 1.95,
                    rev: 0.74, echo: 0.42, delayBase: 0.05
                };
            case 'strobe':
            case 'glitter':
            case 'timerain':
                return {
                    subF0: 60, subF1: 29, subGain: 0.72, subDur: 0.44,
                    noise: 'pink', lp0: 1450, lp1: 230, blastGain: 0.72, blastDur: 2.0,
                    crackGain: 0.48, crackFreq: 1050, crackType: 'bandpass', crackQ: 0.9, crackDur: 0.04,
                    sizzle: 0.36, sizzleFreq: 4600, sizzleDur: 1.85, strobeMod: true,
                    rev: 0.74, echo: 0.32, delayBase: 0.04
                };
            case 'crackle':
            case 'crackling':
            case 'dragoneggs':
                return {
                    subF0: 64, subF1: 30, subGain: 0.72, subDur: 0.38,
                    noise: 'white', lp0: 1850, lp1: 270, blastGain: 0.68, blastDur: 1.55,
                    crackGain: 0.62, crackFreq: 1600, crackType: 'bandpass', crackQ: 1.0, crackDur: 0.04,
                    sizzle: 0.16, sizzleFreq: 4400, sizzleDur: 0.75,
                    rev: 0.66, echo: 0.28, delayBase: 0.04
                };
            case 'mine':
            case 'fan':
            case 'fountain':
            case 'niagara':
            case 'waterfall':
                return {
                    subF0: 70, subF1: 34, subGain: 0.58, subDur: 0.26,
                    noise: 'pink', lp0: 2100, lp1: 420, blastGain: 0.56, blastDur: 1.15,
                    crackGain: 0.36, crackFreq: 1350, crackType: 'bandpass', crackQ: 0.75, crackDur: 0.055,
                    sizzle: 0.28, sizzleFreq: 3800, sizzleDur: 1.05,
                    rev: 0.46, echo: 0.18, delayBase: 0.015, isGround: true
                };
            case 'comet':
                return {
                    subF0: 68, subF1: 34, subGain: 0.44, subDur: 0.22,
                    noise: 'white', lp0: 2400, lp1: 520, blastGain: 0.46, blastDur: 0.90,
                    crackGain: 0.26, crackFreq: 2100, crackType: 'bandpass', crackQ: 1.1, crackDur: 0.035,
                    sizzle: 0.24, sizzleFreq: 2800, sizzleDur: 0.85,
                    rev: 0.42, echo: 0.18, delayBase: 0.02, isGround: true
                };
            case 'crossette':
            case 'multibreak':
                return {
                    subF0: 66, subF1: 29, subGain: 0.78, subDur: 0.38,
                    noise: 'white', lp0: 2150, lp1: 260, blastGain: 0.76, blastDur: 1.60,
                    crackGain: 0.72, crackFreq: 1650, crackType: 'bandpass', crackQ: 0.85, crackDur: 0.04,
                    sizzle: 0.06, sizzleFreq: 3400, sizzleDur: 0.8,
                    rev: 0.70, echo: 0.34, delayBase: 0.04
                };
            case 'crossettesplit':
            case 'split':
                return {
                    subF0: 0, subF1: 0, subGain: 0, subDur: 0,
                    noise: 'white', lp0: 2600, lp1: 680, blastGain: 0.44, blastDur: 0.28,
                    crackGain: 0.72, crackFreq: 1850, crackType: 'bandpass', crackQ: 1.0, crackDur: 0.024,
                    sizzle: 0, rev: 0.40, echo: 0.14, delayBase: 0.02,
                    isGround: true, shortCrack: true, priority: 0, throttleMs: 90
                };
            case 'palm':
                return {
                    subF0: 62, subF1: 26, subGain: 0.88, subDur: 0.56,
                    noise: 'brown', lp0: 1400, lp1: 200, blastGain: 0.84, blastDur: 2.30,
                    crackGain: 0.54, crackFreq: 860, crackType: 'bandpass', crackQ: 0.75, crackDur: 0.05,
                    sizzle: 0.12, sizzleFreq: 2900, sizzleDur: 1.25,
                    rev: 0.72, echo: 0.36, delayBase: 0.04
                };
            case 'chrysanthemum':
            case 'dahlia':
                return {
                    subF0: 59, subF1: 27, subGain: 0.84, subDur: 0.52,
                    noise: 'pink', lp0: 1650, lp1: 220, blastGain: 0.82, blastDur: 2.25,
                    crackGain: 0.52, crackFreq: 1050, crackType: 'bandpass', crackQ: 0.85, crackDur: 0.045,
                    sizzle: 0.12, sizzleFreq: 3200, sizzleDur: 1.3,
                    rev: 0.74, echo: 0.36, delayBase: 0.04
                };
            case 'text':
            case 'text2027':
                return {
                    subF0: 64, subF1: 28, subGain: 0.82, subDur: 0.48,
                    noise: 'white', lp0: 2100, lp1: 260, blastGain: 0.78, blastDur: 2.0,
                    crackGain: 0.58, crackFreq: 1450, crackType: 'bandpass', crackQ: 0.85, crackDur: 0.045,
                    sizzle: 0.28, sizzleFreq: 4600, sizzleDur: 1.55, strobeMod: true,
                    rev: 0.76, echo: 0.38, delayBase: 0.04
                };
            default:
                /* peony, ring, doublering, saturn, heart, star, smiley, spiral, etc. */
                return {
                    subF0: 60, subF1: 29, subGain: 0.80, subDur: 0.48,
                    noise: 'white', lp0: 1600, lp1: 230, blastGain: 0.78, blastDur: 1.95,
                    crackGain: 0.50, crackFreq: 1120, crackType: 'bandpass', crackQ: 0.85, crackDur: 0.045,
                    sizzle: 0, rev: 0.70, echo: 0.30, delayBase: 0.04
                };
        }
    }

    function pickNoiseBuffer(name) {
        if (name === 'brown' && state.noiseBrown) {
            return state.noiseBrown;
        }
        if (name === 'pink' && state.noisePink) {
            return state.noisePink;
        }
        return state.noiseWhite;
    }

    /* ---------------------- Sound generators -------------------------- */

    function playLaunch(ev) {
        if (!isReady() || state.muted) {
            return;
        }
        state.totalEvents++;
        var ctx = state.ctx;
        var x = ev && typeof ev.x === 'number' ? clamp(ev.x, 0, 1) : 0.5;
        var typeKey = normalizeType(ev && ev.type);
        var isHeavy = (typeKey === 'kamuro' || typeKey === 'willow' || typeKey === 'brocade' ||
                       typeKey === 'brocadecrown' || typeKey === 'multibreak' || typeKey === 'saturn' ||
                       typeKey === 'salute');
        var isGround = (typeKey === 'mine' || typeKey === 'fan' || typeKey === 'comet' || typeKey === 'fountain');
        var isComet = (typeKey === 'comet');

        var whooshDur = isGround ? rand(0.24, 0.38) : (isHeavy ? rand(0.36, 0.52) : rand(0.28, 0.45));
        var voice = allocateVoice(ctx, 1, x, whooshDur + 0.14);
        if (!voice) {
            return;
        }

        var t0 = ctx.currentTime + 0.005;
        var pitchMul = rand(0.90, 1.12);

        var out = ctx.createGain();
        out.gain.value = 1.0;
        voice.nodes.push(out);
        connectVoiceOutput(ctx, voice, out, 0.85, 0.24, 0.08);

        /* Muffled mortar lift thump (~90->45Hz), kept centered for solid punch */
        var thumpOsc = ctx.createOscillator();
        var thumpGain = ctx.createGain();
        thumpOsc.type = 'sine';
        var fStart = (isHeavy ? 86 : 94) * pitchMul;
        var fEnd = (isHeavy ? 36 : 45) * pitchMul;
        thumpOsc.frequency.setValueAtTime(fStart, t0);
        thumpOsc.frequency.exponentialRampToValueAtTime(fEnd, t0 + 0.13);

        thumpGain.gain.setValueAtTime(0.0001, t0);
        thumpGain.gain.linearRampToValueAtTime(isHeavy ? 0.32 : 0.24, t0 + 0.007);
        thumpGain.gain.exponentialRampToValueAtTime(0.0001, t0 + (isHeavy ? 0.20 : 0.15));

        thumpOsc.connect(thumpGain);
        thumpGain.connect(state.dryBus || out);
        voice.nodes.push(thumpOsc, thumpGain);
        voice.stops.push(thumpOsc);
        thumpOsc.start(t0);
        thumpOsc.stop(t0 + 0.24);

        /* Rising air whoosh (300->900Hz BP; comet hiss 1.5-4kHz) */
        var wSrc = ctx.createBufferSource();
        wSrc.buffer = isComet ? state.noiseWhite : (state.noisePink || state.noiseWhite);
        var wFilter = ctx.createBiquadFilter();
        wFilter.type = 'bandpass';
        wFilter.Q.value = isComet ? 1.1 : rand(1.6, 2.4);
        wFilter.frequency.setValueAtTime((isComet ? rand(1500, 1900) : rand(280, 360)) * pitchMul, t0);
        wFilter.frequency.exponentialRampToValueAtTime((isComet ? rand(3200, 4100) : rand(820, 1120)) * pitchMul, t0 + whooshDur * 0.88);

        var wGain = ctx.createGain();
        var peakW = isGround ? 0.20 : 0.16;
        wGain.gain.setValueAtTime(0.0001, t0);
        wGain.gain.linearRampToValueAtTime(peakW, t0 + 0.05);
        wGain.gain.setValueAtTime(peakW * 0.85, t0 + whooshDur * 0.55);
        wGain.gain.exponentialRampToValueAtTime(0.0001, t0 + whooshDur);

        wSrc.connect(wFilter);
        wFilter.connect(wGain);
        wGain.connect(out);
        voice.nodes.push(wSrc, wFilter, wGain);
        voice.stops.push(wSrc);
        attachEndTrigger(voice, wSrc);

        var off = randomOffset(wSrc.buffer, whooshDur);
        wSrc.start(t0, off, whooshDur + 0.03);
    }

    function playWhistle(ev) {
        if (!isReady() || state.muted) {
            return;
        }
        state.totalEvents++;
        var ctx = state.ctx;
        var x = ev && typeof ev.x === 'number' ? clamp(ev.x, 0, 1) : 0.5;
        var dur = ev && typeof ev.duration === 'number' ? clamp(ev.duration, 0.2, 2.5) : 0.9;

        var voice = allocateVoice(ctx, 2, x, dur + 0.12);
        if (!voice) {
            return;
        }

        var t0 = ctx.currentTime + 0.005;
        var out = ctx.createGain();
        out.gain.value = 1.0;
        voice.nodes.push(out);
        connectVoiceOutput(ctx, voice, out, 0.72, 0.34, 0.10);

        /* Sweeping whistling body with manic flutter vibrato */
        var osc = ctx.createOscillator();
        osc.type = 'sine';
        var baseF = rand(1520, 1920);
        var peakF = clamp(baseF * rand(1.65, 1.98), 2850, 3550);
        var endF = peakF * rand(0.80, 0.92);
        osc.frequency.setValueAtTime(baseF, t0);
        osc.frequency.exponentialRampToValueAtTime(peakF, t0 + dur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(endF, t0 + dur);

        var lfo = ctx.createOscillator();
        var lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(rand(16, 28), t0);
        lfoGain.gain.value = rand(58, 92);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        var oscGain = ctx.createGain();
        oscGain.gain.setValueAtTime(0.0001, t0);
        oscGain.gain.linearRampToValueAtTime(0.11, t0 + 0.04);
        oscGain.gain.setValueAtTime(0.095, t0 + dur * 0.72);
        oscGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(oscGain);
        oscGain.connect(out);

        /* Breathy turbulent hiss accompanying whistle */
        var hSrc = ctx.createBufferSource();
        hSrc.buffer = state.noiseWhite;
        var hFilt = ctx.createBiquadFilter();
        hFilt.type = 'bandpass';
        hFilt.Q.value = 5.5;
        hFilt.frequency.setValueAtTime(baseF * 1.15, t0);
        hFilt.frequency.exponentialRampToValueAtTime(peakF * 1.05, t0 + dur * 0.45);
        hFilt.frequency.exponentialRampToValueAtTime(endF, t0 + dur);

        var hGain = ctx.createGain();
        hGain.gain.setValueAtTime(0.0001, t0);
        hGain.gain.linearRampToValueAtTime(0.05, t0 + 0.03);
        hGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        hSrc.connect(hFilt);
        hFilt.connect(hGain);
        hGain.connect(out);

        voice.nodes.push(osc, lfo, lfoGain, oscGain, hSrc, hFilt, hGain);
        voice.stops.push(osc, lfo, hSrc);
        attachEndTrigger(voice, osc);

        osc.start(t0);
        lfo.start(t0);
        hSrc.start(t0, randomOffset(hSrc.buffer, dur), dur + 0.03);
        osc.stop(t0 + dur + 0.03);
        lfo.stop(t0 + dur + 0.03);
    }

    function playBurstInternal(ev, forcedPriority, extraDelay) {
        if (!isReady() || state.muted) {
            return;
        }
        state.totalEvents++;
        var ctx = state.ctx;
        var x = ev && typeof ev.x === 'number' ? clamp(ev.x, 0, 1) : 0.5;
        var y = ev && typeof ev.y === 'number' ? clamp(ev.y, 0, 1) : 0.35;
        var size = ev && typeof ev.size === 'number' ? clamp(ev.size, 0.5, 2.0) : 1.0;
        var typeKey = normalizeType(ev && ev.type);
        var p = getBurstProfile(typeKey);

        /* Throttle rapid secondary split cracks so they never spam the voice pool */
        if (p.throttleMs > 0) {
            var nowMs = Date.now();
            if (nowMs - state.lastSplitMs < p.throttleMs) {
                state.droppedVoices++;
                return;
            }
            state.lastSplitMs = nowMs;
        }

        /* Distance delay <= 0.30s per TV sync rule (ground effects stay tighter) */
        var distDelay = p.isGround
            ? clamp(p.delayBase + rand(0, 0.04), 0.015, 0.08)
            : clamp(0.04 + (1 - y) * 0.14 + (1 - size / 2) * 0.08 + rand(0, 0.02), 0.04, 0.30);
        if (typeof extraDelay === 'number' && extraDelay > 0) {
            distDelay += extraDelay;
        }

        /* Size-scaled boom character: small 0.5-0.8, medium 0.9-1.3, large 1.4-2.0 */
        var isSmall = (size <= 0.8);
        var isLarge = (size >= 1.4);
        var sizeGain = 0.52 + 0.42 * size;
        var airDarken = 0.78 + 0.28 * y; /* Higher/farther shells lose a bit of treble */
        var pitchMul = rand(0.90, 1.12);
        var filtMul = rand(0.86, 1.16) * airDarken;

        var targetBlastDur;
        if (p.shortCrack || p.isGround || typeKey === 'salute' || typeKey === 'flash' || typeKey === 'thunder' || typeKey === 'titanium') {
            targetBlastDur = p.blastDur * rand(0.88, 1.14);
        } else if (isSmall) {
            targetBlastDur = rand(1.0, 1.5);
        } else if (isLarge) {
            targetBlastDur = Math.max(p.blastDur * 0.95, rand(2.5, 3.45));
        } else {
            targetBlastDur = clamp(p.blastDur * (0.86 + 0.18 * size) * rand(0.90, 1.12), 1.5, 2.55);
        }
        var blastDur = clamp(targetBlastDur, p.shortCrack ? 0.18 : 0.65, 3.5);
        var sizzleDur = p.sizzle > 0 ? clamp(p.sizzleDur * rand(0.88, 1.14), 0.4, 2.8) : 0;
        var totalDur = distDelay + Math.max(blastDur, sizzleDur) + 0.06;

        /* Higher wet mix on smaller / higher shells for distant city sky feel */
        var revAmt = clamp(p.rev + (1 - y) * 0.10 + (isSmall ? 0.08 : (isLarge ? -0.05 : 0)), 0.30, 0.92);

        var priority = typeof forcedPriority === 'number'
            ? forcedPriority
            : (typeof p.priority === 'number'
                ? p.priority
                : (size >= 1.35 || typeKey === 'salute' ? 3 : (size < 0.78 ? 1 : 2)));

        var voice = allocateVoice(ctx, priority, x, totalDur);
        if (!voice) {
            return;
        }

        var t0 = ctx.currentTime + distDelay;
        var out = ctx.createGain();
        out.gain.value = 1.0;
        voice.nodes.push(out);
        connectVoiceOutput(ctx, voice, out, 0.88, revAmt, p.echo);

        /* 1. Deep sub thump (<100Hz kept CENTERED for tight TV/soundbar punch) */
        if (p.subGain > 0) {
            var subOsc = ctx.createOscillator();
            var subGain = ctx.createGain();
            var subDur = clamp(p.subDur * (isSmall ? 0.76 : (isLarge ? 1.16 : 0.96)), 0.18, 0.95);
            var f0 = clamp((isSmall ? 66 : (isLarge ? 55 : p.subF0)) * pitchMul, 38, 108);
            var f1 = clamp((isSmall ? 35 : (isLarge ? 25 : p.subF1)) * pitchMul, 20, 48);
            var subAtk = isLarge ? 0.012 : 0.006;

            subOsc.type = 'sine';
            subOsc.frequency.setValueAtTime(f0, t0);
            subOsc.frequency.exponentialRampToValueAtTime(f1, t0 + subDur * 0.72);

            subGain.gain.setValueAtTime(0.0001, t0);
            subGain.gain.linearRampToValueAtTime(p.subGain * sizeGain * 0.82, t0 + subAtk);
            subGain.gain.exponentialRampToValueAtTime(0.0001, t0 + subDur);

            subOsc.connect(subGain);
            subGain.connect(state.dryBus || out);
            voice.nodes.push(subOsc, subGain);
            voice.stops.push(subOsc);
            subOsc.start(t0);
            subOsc.stop(t0 + subDur + 0.04);
        }

        /* 2. Low-passed noise blast with size-scaled cutoff & long rolling decay */
        var bBuf = pickNoiseBuffer(p.noise);
        var bSrc = ctx.createBufferSource();
        bSrc.buffer = bBuf;
        var needLoop = blastDur > (bBuf.duration - 0.06);
        if (needLoop) {
            bSrc.loop = true;
        }
        var bFilt = ctx.createBiquadFilter();
        bFilt.type = 'lowpass';
        bFilt.Q.value = rand(0.6, 1.05);
        var lpStart;
        if (typeKey === 'salute' || typeKey === 'flash' || typeKey === 'thunder' || typeKey === 'titanium' || p.isGround) {
            lpStart = clamp(p.lp0 * filtMul, 900, 5200);
        } else if (isSmall) {
            lpStart = clamp(rand(1400, 2200) * airDarken, 950, 2800);
        } else if (isLarge) {
            lpStart = clamp(rand(480, 820) * (0.9 + 0.15 * y), 400, 950);
        } else {
            lpStart = clamp(rand(780, 1220) * filtMul, 580, 1600);
        }
        var lpEnd = clamp(p.lp1 * filtMul, 110, 560);
        bFilt.frequency.setValueAtTime(lpStart, t0);
        bFilt.frequency.exponentialRampToValueAtTime(lpEnd, t0 + Math.min(blastDur * 0.65, 1.35));

        var bGain = ctx.createGain();
        var peakB = p.blastGain * sizeGain * 0.68;
        bGain.gain.setValueAtTime(0.0001, t0);
        bGain.gain.linearRampToValueAtTime(peakB, t0 + (isLarge ? 0.016 : 0.010));
        bGain.gain.exponentialRampToValueAtTime(peakB * 0.34, t0 + blastDur * 0.25);
        bGain.gain.exponentialRampToValueAtTime(0.0001, t0 + blastDur);

        bSrc.connect(bFilt);
        bFilt.connect(bGain);
        bGain.connect(out);
        voice.nodes.push(bSrc, bFilt, bGain);
        voice.stops.push(bSrc);

        if (blastDur >= sizzleDur) {
            attachEndTrigger(voice, bSrc);
        }

        var bOff = needLoop ? randomOffset(bBuf, 0.2) : randomOffset(bBuf, blastDur + 0.05);
        bSrc.start(t0, bOff, blastDur + 0.04);

        /* 3. Initial shockwave pressure crack / snap (salutes get sharp 2-6kHz flash-powder crack) */
        if (p.crackGain > 0 && (state.voices.length < MAX_VOICES || priority >= 3)) {
            var cDur = p.crackDur * rand(0.85, 1.25);
            var cSrc = ctx.createBufferSource();
            cSrc.buffer = state.noiseWhite;
            var cFilt = ctx.createBiquadFilter();
            cFilt.type = p.crackType || 'bandpass';
            cFilt.frequency.setValueAtTime(clamp(p.crackFreq * filtMul, 450, 4800), t0);
            cFilt.Q.value = p.crackQ;

            var cGain = ctx.createGain();
            cGain.gain.setValueAtTime(0.0001, t0);
            cGain.gain.linearRampToValueAtTime(p.crackGain * sizeGain * 0.56, t0 + 0.002);
            cGain.gain.exponentialRampToValueAtTime(0.0001, t0 + cDur);

            cSrc.connect(cFilt);
            cFilt.connect(cGain);
            cGain.connect(out);
            voice.nodes.push(cSrc, cFilt, cGain);
            voice.stops.push(cSrc);
            attachSubSourceCleanup(cSrc);
            cSrc.start(t0, randomOffset(state.noiseWhite, cDur + 0.03), cDur + 0.02);
        }

        /* 4. Optional strobe / glitter / ember sizzle layer (5-12Hz AM per #8) */
        if (p.sizzle > 0) {
            var sSrc = ctx.createBufferSource();
            sSrc.buffer = state.noiseWhite;
            var sFilt = ctx.createBiquadFilter();
            sFilt.type = p.strobeMod ? 'bandpass' : 'highpass';
            sFilt.frequency.setValueAtTime(clamp((p.sizzleFreq || 3800) * rand(0.88, 1.14), 2200, 7200), t0);
            sFilt.Q.value = p.strobeMod ? 1.8 : 0.7;

            var sGain = ctx.createGain();
            var sPeak = p.sizzle * sizeGain * 0.42;
            sGain.gain.setValueAtTime(0.0001, t0);
            sGain.gain.setValueAtTime(0.0001, t0 + 0.06);

            if (p.strobeMod) {
                /* Zero-extra-node fluttering strobe pulses (~5-12Hz) */
                var pulseT = t0 + 0.08;
                var pulseEnd = t0 + sizzleDur;
                var idx = 0;
                while (pulseT < pulseEnd && idx < 45) {
                    var prog = (pulseT - t0) / sizzleDur;
                    var env = Math.pow(1 - prog, 1.4);
                    var step = rand(0.08, 0.17);
                    var amp = Math.max(0.0002, sPeak * env * rand(0.60, 1.0));
                    sGain.gain.setValueAtTime(amp, pulseT);
                    sGain.gain.setValueAtTime(Math.max(0.0002, amp * 0.18), pulseT + step * 0.45);
                    pulseT += step;
                    idx++;
                }
                sGain.gain.exponentialRampToValueAtTime(0.0001, t0 + sizzleDur);
            } else {
                sGain.gain.linearRampToValueAtTime(sPeak, t0 + 0.14);
                sGain.gain.exponentialRampToValueAtTime(0.0001, t0 + sizzleDur);
            }

            sSrc.connect(sFilt);
            sFilt.connect(sGain);
            sGain.connect(out);
            voice.nodes.push(sSrc, sFilt, sGain);
            voice.stops.push(sSrc);
            if (sizzleDur > blastDur) {
                attachEndTrigger(voice, sSrc);
            }
            sSrc.start(t0, randomOffset(state.noiseWhite, sizzleDur + 0.04), sizzleDur + 0.03);
        }
    }

    function playBurst(ev) {
        playBurstInternal(ev, null, 0);
    }

    function playCrackleInternal(ev, forcedPriority, extraDelay) {
        if (!isReady() || state.muted) {
            return;
        }
        state.totalEvents++;
        var ctx = state.ctx;
        var x = ev && typeof ev.x === 'number' ? clamp(ev.x, 0, 1) : 0.5;
        var typeKey = normalizeType(ev && ev.type);
        var isDragon = (typeKey === 'dragoneggs' || typeKey === 'dragon');
        var rawCount = ev && typeof ev.count === 'number' ? Math.round(ev.count) : (isDragon ? 8 : 12);
        if (ev && typeof ev.count === 'number' && rawCount <= 0) {
            return;
        }
        var loadCap = state.voices.length >= 16 ? 8 : (state.voices.length >= 10 ? 12 : 18);
        var count = clamp(rawCount, 3, loadCap);
        var spreadDur = isDragon ? rand(0.95, 1.35) : rand(0.82, 1.48);
        var startDelay = (typeof extraDelay === 'number' && extraDelay > 0) ? extraDelay : rand(0.02, 0.08);

        var voice = allocateVoice(ctx, forcedPriority || 1, x, startDelay + spreadDur + 0.18);
        if (!voice) {
            return;
        }

        var t0 = ctx.currentTime + startDelay;
        var out = ctx.createGain();
        out.gain.value = 1.0;
        voice.nodes.push(out);
        connectVoiceOutput(ctx, voice, out, 0.85, 0.44, 0.22);

        /* Shared filter + gain for the whole cluster keeps node count minimal */
        var filt = ctx.createBiquadFilter();
        filt.type = isDragon ? 'bandpass' : 'highpass';
        filt.Q.value = isDragon ? 1.1 : 0.7;
        filt.frequency.setValueAtTime(isDragon ? 2000 : 3200, t0);

        var gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t0);
        filt.connect(gain);
        gain.connect(out);
        voice.nodes.push(filt, gain);

        /* Irregular click timings with natural tapering density */
        var times = [];
        var i;
        for (i = 0; i < count; i++) {
            var u = Math.random();
            /* Power > 1 concentrates bursts earlier and tapers naturally toward the end */
            var t = t0 + Math.pow(u, 1.25) * spreadDur;
            times.push(t);
        }
        times.sort(function (a, b) { return a - b; });
        for (i = 1; i < times.length; i++) {
            if (times[i] - times[i - 1] < 0.026) {
                times[i] = times[i - 1] + 0.026;
            }
        }

        var lastSrc = null;
        for (i = 0; i < times.length; i++) {
            var ct = times[i];
            var rawPopDur = isDragon ? rand(0.018, 0.036) : rand(0.008, 0.020);
            var maxGap = (i < times.length - 1) ? (times[i + 1] - ct - 0.003) : rawPopDur;
            var popDur = Math.max(0.006, Math.min(rawPopDur, maxGap));
            var popFreq = isDragon ? rand(900, 3400) : rand(2200, 6800);
            var popAmp = isDragon ? rand(0.38, 0.68) : rand(0.24, 0.56);

            filt.frequency.setValueAtTime(popFreq, ct);
            gain.gain.setValueAtTime(popAmp, ct);
            gain.gain.exponentialRampToValueAtTime(0.0008, ct + popDur);

            var cSrc = ctx.createBufferSource();
            cSrc.buffer = state.noiseWhite;
            cSrc.connect(filt);
            voice.nodes.push(cSrc);
            voice.stops.push(cSrc);

            if (i === times.length - 1) {
                lastSrc = cSrc;
                voice.endTime = Math.max(voice.endTime, ct + popDur + 0.08);
            } else {
                attachSubSourceCleanup(cSrc);
            }
            cSrc.start(ct, randomOffset(state.noiseWhite, popDur + 0.02), popDur + 0.010);
        }

        if (lastSrc) {
            attachEndTrigger(voice, lastSrc);
        } else {
            cleanupVoice(voice);
        }
    }

    function playCrackle(ev) {
        playCrackleInternal(ev, 1, 0);
    }

    function playCountdownTick(n) {
        if (!isReady() || state.muted) {
            return;
        }
        state.totalEvents++;
        var num = Math.round(typeof n === 'number' ? n : 10);
        if (num <= 0) {
            return;
        }

        var ctx = state.ctx;
        var isFinal3 = (num >= 1 && num <= 3);
        var dur = isFinal3 ? (num === 1 ? 0.95 : 0.72) : 0.32;
        var voice = allocateVoice(ctx, 4, 0.5, dur + 0.15);
        if (!voice) {
            return;
        }

        var t0 = ctx.currentTime + 0.004;
        var out = ctx.createGain();
        out.gain.value = 1.0;
        voice.nodes.push(out);
        connectVoiceOutput(ctx, voice, out, 0.92, isFinal3 ? 0.42 : 0.22, isFinal3 ? 0.14 : 0);

        /* Clean crisp tick transient (wood/broadcast click) */
        var tickOsc = ctx.createOscillator();
        var tickGain = ctx.createGain();
        var baseFreq = isFinal3 ? (num === 1 ? 1046.5 : (num === 2 ? 987.77 : 880)) : 784;
        tickOsc.type = 'sine';
        tickOsc.frequency.setValueAtTime(baseFreq, t0);

        var tickAmp = isFinal3 ? (num === 1 ? 0.42 : 0.34) : 0.22;
        tickGain.gain.setValueAtTime(0.0001, t0);
        tickGain.gain.linearRampToValueAtTime(tickAmp, t0 + 0.004);
        tickGain.gain.exponentialRampToValueAtTime(0.0001, t0 + (isFinal3 ? 0.52 : 0.18));

        tickOsc.connect(tickGain);
        tickGain.connect(out);
        voice.nodes.push(tickOsc, tickGain);
        voice.stops.push(tickOsc);
        tickOsc.start(t0);
        tickOsc.stop(t0 + (isFinal3 ? 0.56 : 0.22));

        /* Crisp high click edge */
        var clickSrc = ctx.createBufferSource();
        clickSrc.buffer = state.noiseWhite;
        var clickFilt = ctx.createBiquadFilter();
        clickFilt.type = 'bandpass';
        clickFilt.frequency.setValueAtTime(isFinal3 ? 2800 : 2400, t0);
        clickFilt.Q.value = 2.4;
        var clickGain = ctx.createGain();
        clickGain.gain.setValueAtTime(0.0001, t0);
        clickGain.gain.linearRampToValueAtTime(isFinal3 ? 0.26 : 0.16, t0 + 0.002);
        clickGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.025);
        clickSrc.connect(clickFilt);
        clickFilt.connect(clickGain);
        clickGain.connect(out);
        voice.nodes.push(clickSrc, clickFilt, clickGain);
        voice.stops.push(clickSrc);
        attachSubSourceCleanup(clickSrc);
        clickSrc.start(t0, randomOffset(state.noiseWhite, 0.04), 0.04);

        if (isFinal3) {
            /* Richer lower octave harmonic + dramatic sub pulse for 3, 2, 1 */
            var lowOsc = ctx.createOscillator();
            var lowGain = ctx.createGain();
            lowOsc.type = 'triangle';
            lowOsc.frequency.setValueAtTime(baseFreq * 0.5, t0);
            lowGain.gain.setValueAtTime(0.0001, t0);
            lowGain.gain.linearRampToValueAtTime(num === 1 ? 0.28 : 0.20, t0 + 0.008);
            lowGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.85);
            lowOsc.connect(lowGain);
            lowGain.connect(out);

            var subOsc = ctx.createOscillator();
            var subGain = ctx.createGain();
            subOsc.type = 'sine';
            subOsc.frequency.setValueAtTime(num === 1 ? 92 : 78, t0);
            subOsc.frequency.exponentialRampToValueAtTime(num === 1 ? 38 : 42, t0 + 0.28);
            subGain.gain.setValueAtTime(0.0001, t0);
            subGain.gain.linearRampToValueAtTime(num === 1 ? 0.54 : (num === 2 ? 0.42 : 0.34), t0 + 0.008);
            subGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
            subOsc.connect(subGain);
            subGain.connect(out);

            voice.nodes.push(lowOsc, lowGain, subOsc, subGain);
            voice.stops.push(lowOsc, subOsc);
            attachEndTrigger(voice, lowOsc);

            lowOsc.start(t0);
            subOsc.start(t0);
            lowOsc.stop(t0 + dur);
            subOsc.stop(t0 + 0.36);
        } else {
            attachEndTrigger(voice, tickOsc);
        }
    }

    function clearMidnightTimers() {
        for (var i = 0; i < state.midnightTimers.length; i++) {
            clearTimeout(state.midnightTimers[i]);
        }
        state.midnightTimers.length = 0;
    }

    function scheduleMidnightStep(delayMs, fn) {
        var id = setTimeout(function () {
            var idx = state.midnightTimers.indexOf(id);
            if (idx !== -1) {
                state.midnightTimers.splice(idx, 1);
            }
            if (isReady() && !state.muted) {
                fn();
            }
        }, delayMs);
        state.midnightTimers.push(id);
    }

    function playMidnight() {
        if (!isReady() || state.muted) {
            return;
        }
        clearMidnightTimers();

        /* Immediate massive center titanium salute + giant golden kamuro core */
        playBurstInternal({ x: 0.50, y: 0.30, type: 'salute', size: 2.0 }, 5, 0);
        playBurstInternal({ x: 0.50, y: 0.25, type: 'kamuro', size: 2.0 }, 5, 0.06);

        /* Symmetric wide salute barrage across the horizon */
        scheduleMidnightStep(130, function () {
            playBurstInternal({ x: 0.24, y: 0.34, type: 'salute', size: 1.75 }, 5, 0);
        });
        scheduleMidnightStep(210, function () {
            playBurstInternal({ x: 0.76, y: 0.34, type: 'salute', size: 1.75 }, 5, 0);
        });
        scheduleMidnightStep(460, function () {
            playBurstInternal({ x: 0.14, y: 0.40, type: 'brocade', size: 1.6 }, 5, 0);
            playBurstInternal({ x: 0.86, y: 0.40, type: 'brocade', size: 1.6 }, 5, 0.05);
        });
        scheduleMidnightStep(860, function () {
            playBurstInternal({ x: 0.50, y: 0.22, type: 'kamuro', size: 2.0 }, 5, 0);
            playBurstInternal({ x: 0.38, y: 0.32, type: 'strobe', size: 1.5 }, 4, 0.04);
            playBurstInternal({ x: 0.62, y: 0.32, type: 'strobe', size: 1.5 }, 4, 0.09);
        });

        /* Shimmering cascading crackle curtain */
        scheduleMidnightStep(1180, function () {
            playCrackleInternal({ x: 0.25, count: 16 }, 3, 0);
            playCrackleInternal({ x: 0.75, count: 16 }, 3, 0.08);
        });
        scheduleMidnightStep(1650, function () {
            playBurstInternal({ x: 0.50, y: 0.28, type: 'salute', size: 1.9 }, 5, 0);
            playCrackleInternal({ x: 0.50, count: 18 }, 3, 0.18);
        });
        scheduleMidnightStep(2250, function () {
            playCrackleInternal({ x: 0.18, count: 12 }, 2, 0);
            playCrackleInternal({ x: 0.82, count: 12 }, 2, 0.12);
        });
    }

    /* ---------------------- Unlock & FW binding ----------------------- */

    function playSilentKick(ctx) {
        try {
            var buf = ctx.createBuffer(1, 1, ctx.sampleRate || SAMPLE_RATE_FALLBACK);
            var src = ctx.createBufferSource();
            src.buffer = buf;
            src.connect(ctx.destination);
            src.onended = function () {
                safeDisconnect(src);
            };
            src.start(0);
        } catch (e) {}
    }

    function unlock() {
        if (typeof Promise === 'undefined') {
            return {
                then: function (cb) {
                    var ok = unlockSync();
                    if (typeof cb === 'function') {
                        cb(ok);
                    }
                    return this;
                }
            };
        }

        var AudioCtx = getAudioCtxCtor();
        if (!AudioCtx) {
            return Promise.resolve(false);
        }

        try {
            if (!state.ctx || state.ctx.state === 'closed') {
                var ctx = new AudioCtx();
                state.ctx = ctx;
                state.noiseWhite = createWhiteNoiseBuffer(ctx, 3.0);
                state.noisePink = createPinkNoiseBuffer(ctx, 3.0);
                state.noiseBrown = createBrownNoiseBuffer(ctx, 3.0);
                state.reverbIR = createOutdoorImpulse(ctx, 2.8);
                buildMasterGraph(ctx);
            }

            if (state.ctx.state === 'running') {
                if (!state.unlocked) {
                    playSilentKick(state.ctx);
                }
                applyMasterGain(true);
                state.unlocked = true;
                return Promise.resolve(true);
            }

            playSilentKick(state.ctx);
            applyMasterGain(true);

            if (typeof state.ctx.resume === 'function') {
                var res = state.ctx.resume();
                if (res && typeof res.then === 'function') {
                    return res.then(function () {
                        state.unlocked = (state.ctx.state === 'running' || state.ctx.state !== 'closed');
                        applyMasterGain(true);
                        return state.unlocked;
                    }, function () {
                        return false;
                    });
                }
            }

            state.unlocked = true;
            return Promise.resolve(true);
        } catch (e) {
            return Promise.resolve(false);
        }
    }

    function unlockSync() {
        var AudioCtx = getAudioCtxCtor();
        if (!AudioCtx) {
            return false;
        }
        try {
            if (!state.ctx || state.ctx.state === 'closed') {
                var ctx = new AudioCtx();
                state.ctx = ctx;
                state.noiseWhite = createWhiteNoiseBuffer(ctx, 3.0);
                state.noisePink = createPinkNoiseBuffer(ctx, 3.0);
                state.noiseBrown = createBrownNoiseBuffer(ctx, 3.0);
                state.reverbIR = createOutdoorImpulse(ctx, 2.8);
                buildMasterGraph(ctx);
            }
            playSilentKick(state.ctx);
            if (typeof state.ctx.resume === 'function') {
                state.ctx.resume();
            }
            state.unlocked = true;
            applyMasterGain(true);
            return true;
        } catch (e) {
            return false;
        }
    }

    function attach(fw) {
        if (!fw || typeof fw.on !== 'function') {
            return;
        }
        if (state.attachedFW === fw) {
            return;
        }
        if (state.attachedFW && typeof state.attachedFW.off === 'function' && state.attachedHandlers) {
            try {
                state.attachedFW.off('launch', state.attachedHandlers.launch);
                state.attachedFW.off('whistle', state.attachedHandlers.whistle);
                state.attachedFW.off('burst', state.attachedHandlers.burst);
                state.attachedFW.off('crackle', state.attachedHandlers.crackle);
            } catch (e) {}
        }

        var handlers = {
            launch: function (ev) { playLaunch(ev); },
            whistle: function (ev) { playWhistle(ev); },
            burst: function (ev) { playBurst(ev); },
            crackle: function (ev) { playCrackle(ev); }
        };

        try {
            fw.on('launch', handlers.launch);
            fw.on('whistle', handlers.whistle);
            fw.on('burst', handlers.burst);
            fw.on('crackle', handlers.crackle);
            state.attachedFW = fw;
            state.attachedHandlers = handlers;
        } catch (e) {}
    }

    function setVolume(v) {
        state.volume = clamp(v, 0, 1);
        applyMasterGain(false);
    }

    function mute(flag) {
        state.muted = !!flag;
        if (state.muted) {
            clearMidnightTimers();
        }
        applyMasterGain(false);
    }

    function isMuted() {
        return state.muted;
    }

    function stats() {
        if (state.ctx && state.ctx.state !== 'closed') {
            reapExpiredVoices(state.ctx.currentTime);
        }
        return {
            unlocked: state.unlocked,
            state: state.ctx ? state.ctx.state : 'uninitialized',
            muted: state.muted,
            volume: state.volume,
            activeVoices: state.voices.length,
            maxVoices: MAX_VOICES,
            droppedVoices: state.droppedVoices,
            stolenVoices: state.stolenVoices,
            totalEvents: state.totalEvents
        };
    }

    var SND = {
        unlock: unlock,
        attach: attach,
        setVolume: setVolume,
        mute: mute,
        isMuted: isMuted,
        countdownTick: playCountdownTick,
        midnight: playMidnight,
        stats: stats
    };

    global.SND = SND;

})(typeof window !== 'undefined' ? window : this);
