/*
 * fireworks.js — Professional fireworks rendering engine (window.FW)
 * Grounded in real 3"-12" display physics, metal-salt spectra, and a 12-min
 * pro-show choreography (Sydney / Nagaoka / Omagari / ICONSIAM / Macy's).
 * Target: Samsung Tizen TV browser (Chromium 63+) & mobile browsers.
 * Plain IIFE, ES2017 max, zero runtime deps, preallocated typed-array pools.
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Constants & Bitflags
  // ---------------------------------------------------------------------------
  var VH = 1000; // virtual height; VW = VH * aspect
  var MAX_PARTICLES = 6000;
  var MAX_ROCKETS = 64;
  var MAX_FLASHES = 36;
  var MAX_SMOKE = 28;
  var MAX_DELAYED = 512;
  var MAX_SPARK_EVENTS = 64;
  var MAX_NIAGARA = 6;

  // Particle flags (Uint16Array)
  var F_SLOW_STROBE = 1;    // 1.5-3.0 Hz distinct pulse (~40% duty)
  var F_GLITTER = 2;        // 6-14 Hz fast shimmer/glitter
  var F_CRACKLE = 4;        // std crackle pops near death
  var F_DRAGON_EGG = 8;     // heavier/louder delayed dragon-egg pops
  var F_CROSSETTE = 16;     // splits into 4 +/-90 deg sub-stars mid-flight
  var F_SPARK = 32;         // drops subtle charcoal/gold glitter sparks
  var F_HOLD = 64;          // gentle wind + hold shape legibility
  var F_GLOW_BIG = 128;     // thick bright star head (dahlia/palm/comet/salute)
  var F_COLOR_CHG = 256;    // changes hue -> hue2 mid-flight
  var F_EMBER_KEEP = 512;   // stays glowing warm charcoal ember longer
  var F_FISH = 1024;        // farfalle erratic wiggle steering force
  var F_TIMERAIN = 2048;    // sizzles downward shedding micro-sparks

  // Hue indices (TV-legible metal-salt & brocade palette from research #7)
  var H_WHITE = 0;       // Ti/Mg salute white
  var H_KAMURO = 1;      // Kamuro champagne gold
  var H_BROCADE = 2;     // Brocade warm gold
  var H_AMBER = 3;       // Charcoal gold
  var H_SILVER = 4;      // Brocade silver
  var H_RED = 5;         // Strontium red (#FF2400)
  var H_RUBY = 6;        // Deep ruby
  var H_CORAL = 7;       // Peach / coral (#FFB085)
  var H_GREEN = 8;       // Barium green (#00FF66)
  var H_LIME = 9;        // Chartreuse / lime
  var H_AQUA = 10;       // Cu+Ba aqua
  var H_BLUE = 11;       // Lifted copper blue (#2979FF / #38A1FF)
  var H_CYAN = 12;       // Electric cyan (#00E5FF)
  var H_INDIGO = 13;     // Royal indigo
  var H_VIOLET = 14;     // Sr+Cu purple (#B040FF)
  var H_MAGENTA = 15;    // Magenta (#FF33AA)
  var H_PINK = 16;       // Sakura pink
  var H_YELLOW = 17;     // Sodium yellow (#FFD700)
  var H_ORANGE = 18;     // Na+Sr orange (#FF7A00)
  var H_ROSEGOLD = 19;   // Rose gold
  var H_ICE = 20;        // Ice blue
  var H_EMBER = 21;      // Cooling charcoal ember (#FF6A00 -> #6E2A00)
  var H_CRIMSON_PK = 22; // Heart / crimson pink
  var H_CHAMPAGNE = 23;  // Warm champagne white-gold

  // [coreHex, midHex, r, g, b]
  var PALETTE = [
    ['#fffdf5', '#d8e6ff', 238, 244, 255], // 0 white (Ti/Mg salute)
    ['#fff3d1', '#ffe0a3', 240, 178, 82],  // 1 kamuro gold
    ['#fff2cc', '#ffd27d', 238, 178, 86],  // 2 brocade gold
    ['#ffdf9e', '#ffb84d', 235, 130, 32],  // 3 charcoal amber
    ['#ffffff', '#e8eef5', 200, 216, 238], // 4 brocade silver
    ['#ffb3a8', '#ff4d38', 255, 48, 22],   // 5 strontium red
    ['#ffadc4', '#ff2d64', 228, 24, 78],   // 6 deep ruby
    ['#fff0e6', '#ffb085', 255, 134, 88],  // 7 peach/coral
    ['#d9ffe6', '#2eff7a', 24, 238, 108],  // 8 barium emerald green
    ['#f2ffd1', '#baff4d', 142, 232, 34],  // 9 lime
    ['#d9fff5', '#4dffcb', 26, 224, 186],  // 10 mint/aqua
    ['#d9ebff', '#38a1ff', 41, 121, 255],  // 11 lifted copper blue
    ['#d9fbff', '#3aeaff', 0, 218, 255],   // 12 electric cyan
    ['#e6e3ff', '#7d75ff', 76, 68, 245],   // 13 royal indigo
    ['#f3d9ff', '#b040ff', 176, 64, 255],  // 14 Sr+Cu purple
    ['#ffd6ee', '#ff33aa', 255, 51, 170],  // 15 magenta
    ['#ffe6f3', '#ff87c2', 240, 86, 162],  // 16 sakura pink
    ['#fff9cc', '#ffd700', 255, 206, 24],  // 17 sodium yellow
    ['#ffe8cc', '#ff7a00', 255, 122, 0],   // 18 Na+Sr orange
    ['#ffede6', '#ffc2b0', 230, 146, 122], // 19 rose gold
    ['#e8f8ff', '#a8e8ff', 120, 208, 255], // 20 ice blue
    ['#ffc980', '#ff6a00', 180, 68, 14],   // 21 cooling ember
    ['#ffdce6', '#ff5484', 240, 48, 98],   // 22 crimson pink
    ['#fffaf0', '#ffebd1', 232, 202, 138]  // 23 champagne
  ];
  var NUM_HUES = PALETTE.length;

  var TYPES = [
    'peony',
    'chrysanthemum',
    'willow',
    'kamuro',
    'brocade',
    'dahlia',
    'palm',
    'ring',
    'doublering',
    'saturn',
    'crossette',
    'strobe',
    'crackle',
    'horsetail',
    'multibreak',
    'spiral',
    'fish',
    'timerain',
    'niagara',
    'heart',
    'star',
    'smiley',
    'text2027',
    'mine',
    'fan',
    'comet'
  ];

  // Gravity & drag conversion helper: drag60 -> continuous exp decay rate
  // Math.pow(drag60, dt*60) === Math.exp(-k * dt) where k = -60 * Math.log(drag60)
  function dragK(drag60) {
    return -60 * Math.log(drag60);
  }

  var GRAVITY = 180; // 0.18 * VH / s^2 (research #7: 0.14-0.22 * H/s^2)
  var WIND_BASE = 7;

  // Precomputed continuous drag rates from research #7 drag60 values
  var K_SHAPE = dragK(0.915);     // 5.33 - holds shapes & text crisply
  var K_TIMERAIN = dragK(0.935);  // 4.03
  var K_KAMURO = dragK(0.942);    // 3.59
  var K_PEONY = dragK(0.945);     // 3.40
  var K_STROBE = dragK(0.946);    // 3.33
  var K_BROCADE = dragK(0.948);   // 3.20 (brocade / crackle / multibreak)
  var K_CHRYS = dragK(0.950);     // 3.08 (chrysanthemum / saturn)
  var K_WILLOW = dragK(0.952);    // 2.95 (willow / ring / doublering / spiral)
  var K_MINE = dragK(0.955);      // 2.76
  var K_PALM = dragK(0.958);      // 2.57
  var K_CROSSETTE = dragK(0.960); // 2.45
  var K_HORSETAIL = dragK(0.965); // 2.14
  var K_DAHLIA = dragK(0.968);    // 1.95
  var K_NIAGARA = dragK(0.970);   // 1.83
  var K_FISH = dragK(0.975);      // 1.52

  // High-contrast pistil color pairing table (research #7)
  function pickPistilHue(outerHue) {
    if (outerHue === H_BLUE || outerHue === H_INDIGO) return Math.random() < 0.5 ? H_BROCADE : H_WHITE;
    if (outerHue === H_RED || outerHue === H_RUBY) return Math.random() < 0.5 ? H_SILVER : H_BROCADE;
    if (outerHue === H_VIOLET || outerHue === H_MAGENTA) return Math.random() < 0.5 ? H_CYAN : H_YELLOW;
    if (outerHue === H_KAMURO || outerHue === H_BROCADE || outerHue === H_CHAMPAGNE) {
      return Math.random() < 0.55 ? H_BLUE : (Math.random() < 0.5 ? H_RED : H_CYAN);
    }
    if (outerHue === H_GREEN || outerHue === H_LIME) return H_BROCADE;
    return Math.random() < 0.5 ? H_WHITE : H_BROCADE;
  }

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  var canvas = null;
  var ctx = null;
  var qualityMode = 'auto';
  var cssW = 1280;
  var cssH = 720;
  var backingW = 1280;
  var backingH = 720;
  var vw = 1777.78;
  var toPx = 0.72;
  var adaptiveScale = 1.0;
  var budgetRatio = 1.0;
  var fastGlowMode = false; // auto-engaged when CPU/Canvas2D struggles with per-particle drawImage
  var probeFrames = 0;
  var probeTime = 0;
  var probeSlow = 0;
  var probeDone = false;
  var initialized = false;
  var rafId = 0;
  var lastTime = 0;
  var simTime = 0;
  var wind = 5;
  var windTarget = 5;
  var windTimer = 4;
  var isHidden = false;
  var resizeBound = false;
  var visBound = false;

  // FPS rolling measurement
  var fpsAccumTime = 0;
  var fpsAccumFrames = 0;
  var fpsSmoothed = 60;
  var goodWindows = 0;

  // Pre-rendered sprites
  var glowSprites = null;
  var coreSprite = null;
  var smokeSprite = null;
  var flashSprites = null;
  var strokeStyles = [];
  var glyphCanvas = null;
  var glyphCtx = null;

  // Event listeners
  var listeners = {
    launch: [],
    whistle: [],
    burst: [],
    crackle: []
  };

  // Auto show (12-minute = 720s timeline) & finale state
  var autoOn = false;
  var autoIntensity = 2;
  var autoTimer = 0.3;
  var showClock = 0;       // 0..720s looping show position
  var showStep = 0;
  var lastActId = -1;
  var lastTypeLaunched = '';
  var finaleActive = false;
  var finaleEndTime = 0;

  // Ground flash intensity
  var horizonGlowX = 0.5;
  var horizonGlowHue = H_AMBER;
  var horizonGlowAlpha = 0;

  // ---------------------------------------------------------------------------
  // Preallocated SoA Particle Pool
  // ---------------------------------------------------------------------------
  var pCount = 0;
  var pX = new Float32Array(MAX_PARTICLES);
  var pY = new Float32Array(MAX_PARTICLES);
  var pTX = new Float32Array(MAX_PARTICLES);
  var pTY = new Float32Array(MAX_PARTICLES);
  var pVX = new Float32Array(MAX_PARTICLES);
  var pVY = new Float32Array(MAX_PARTICLES);
  var pAge = new Float32Array(MAX_PARTICLES);
  var pLife = new Float32Array(MAX_PARTICLES);
  var pDrag = new Float32Array(MAX_PARTICLES);
  var pGrav = new Float32Array(MAX_PARTICLES);
  var pSize = new Float32Array(MAX_PARTICLES);
  var pTail = new Float32Array(MAX_PARTICLES);
  var pPhase = new Float32Array(MAX_PARTICLES);
  var pHue = new Uint8Array(MAX_PARTICLES);
  var pHue2 = new Uint8Array(MAX_PARTICLES);
  var pFlags = new Uint16Array(MAX_PARTICLES);

  // Per-hue stroke & fast-glow batch indices (reused every frame, zero alloc)
  var HUE_MAX_BATCH = 1200;
  var hueBatch = [];
  var hueBatchLen = new Int16Array(NUM_HUES);
  var brightBatch = [];
  var brightBatchLen = new Int16Array(NUM_HUES);
  var dimBatch = [];
  var dimBatchLen = new Int16Array(NUM_HUES);
  var coreIdx = new Int16Array(MAX_PARTICLES);
  var coreLen = 0;
  // Per-frame cached screen coords/radii for zero-recompute fast-glow batching
  var scrX = new Float32Array(MAX_PARTICLES);
  var scrY = new Float32Array(MAX_PARTICLES);
  var scrR = new Float32Array(MAX_PARTICLES);
  var fillStyles = [];
  var coreHex = '#ffffff';

  // ---------------------------------------------------------------------------
  // Preallocated Rocket Pool
  // ---------------------------------------------------------------------------
  var rCount = 0;
  var rX = new Float32Array(MAX_ROCKETS);
  var rY = new Float32Array(MAX_ROCKETS);
  var rVX = new Float32Array(MAX_ROCKETS);
  var rVY = new Float32Array(MAX_ROCKETS);
  var rAge = new Float32Array(MAX_ROCKETS);
  var rFuse = new Float32Array(MAX_ROCKETS);
  var rTargetY = new Float32Array(MAX_ROCKETS);
  var rSize = new Float32Array(MAX_ROCKETS);
  var rWobble = new Float32Array(MAX_ROCKETS);
  var rPhase = new Float32Array(MAX_ROCKETS);
  var rSparkAcc = new Float32Array(MAX_ROCKETS);
  var rHue = new Uint8Array(MAX_ROCKETS);
  var rHue2 = new Uint8Array(MAX_ROCKETS);
  var rKind = new Uint8Array(MAX_ROCKETS); // 0=shell, 1=comet, 2=text
  var rType = new Array(MAX_ROCKETS);
  var rText = new Array(MAX_ROCKETS);

  // ---------------------------------------------------------------------------
  // Preallocated Flash, Smoke, Niagara Set-Piece & Delayed Queues
  // ---------------------------------------------------------------------------
  var fCount = 0;
  var fX = new Float32Array(MAX_FLASHES);
  var fY = new Float32Array(MAX_FLASHES);
  var fRadius = new Float32Array(MAX_FLASHES);
  var fAge = new Float32Array(MAX_FLASHES);
  var fLife = new Float32Array(MAX_FLASHES);
  var fAlpha = new Float32Array(MAX_FLASHES);
  var fHue = new Uint8Array(MAX_FLASHES);

  var sCount = 0;
  var sX = new Float32Array(MAX_SMOKE);
  var sY = new Float32Array(MAX_SMOKE);
  var sVX = new Float32Array(MAX_SMOKE);
  var sVY = new Float32Array(MAX_SMOKE);
  var sRadius = new Float32Array(MAX_SMOKE);
  var sAge = new Float32Array(MAX_SMOKE);
  var sLife = new Float32Array(MAX_SMOKE);
  var sAlpha = new Float32Array(MAX_SMOKE);

  var nCount = 0;
  var nYNorm = new Float32Array(MAX_NIAGARA);
  var nX0 = new Float32Array(MAX_NIAGARA);
  var nX1 = new Float32Array(MAX_NIAGARA);
  var nAge = new Float32Array(MAX_NIAGARA);
  var nLife = new Float32Array(MAX_NIAGARA);
  var nAcc = new Float32Array(MAX_NIAGARA);
  var nHue = new Uint8Array(MAX_NIAGARA);

  var dActive = new Uint8Array(MAX_DELAYED);
  var dTime = new Float32Array(MAX_DELAYED);
  var dKind = new Uint8Array(MAX_DELAYED); // 1=launch, 2=burst, 4=finaleEnd, 5=mine
  var dX = new Float32Array(MAX_DELAYED);
  var dY = new Float32Array(MAX_DELAYED);
  var dSize = new Float32Array(MAX_DELAYED);
  var dHue = new Uint8Array(MAX_DELAYED);
  var dHue2 = new Uint8Array(MAX_DELAYED);
  var dFlags = new Uint16Array(MAX_DELAYED);
  var dType = new Array(MAX_DELAYED);
  var dTag = new Uint8Array(MAX_DELAYED); // 1=finale

  var crkCount = 0;
  var crkX = new Float32Array(MAX_SPARK_EVENTS);
  var crkN = new Uint16Array(MAX_SPARK_EVENTS);
  var nextCrackleEmit = 0; // rate-limit crackle audio events so ambient mines don't spam audio
  var nextCrossetteSplitEmit = 0; // emit at most 1 burst event per crossette shell split wave

  // ---------------------------------------------------------------------------
  // Utility Helpers
  // ---------------------------------------------------------------------------
  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function randInt(a, b) {
    return Math.floor(a + Math.random() * (b - a + 1));
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function pickDiff(arr, exclude) {
    if (arr.length <= 1) return arr[0];
    var v = exclude;
    var tries = 0;
    while (v === exclude && tries < 6) {
      v = arr[Math.floor(Math.random() * arr.length)];
      tries++;
    }
    return v;
  }

  function currentBudget() {
    var floor = fastGlowMode ? 1100 : 1200;
    var base = Math.floor(MAX_PARTICLES * budgetRatio);
    return base < floor ? floor : base;
  }

  function resolveHue(hueInput) {
    if (typeof hueInput === 'number' && !isNaN(hueInput)) {
      if (hueInput >= 0 && hueInput < NUM_HUES && Math.floor(hueInput) === hueInput) {
        return hueInput;
      }
      var deg = ((hueInput % 360) + 360) % 360;
      if (deg < 18) return H_RED;
      if (deg < 36) return H_ORANGE;
      if (deg < 52) return H_BROCADE;
      if (deg < 70) return H_YELLOW;
      if (deg < 96) return H_LIME;
      if (deg < 145) return H_GREEN;
      if (deg < 175) return H_AQUA;
      if (deg < 205) return H_CYAN;
      if (deg < 245) return H_BLUE;
      if (deg < 275) return H_INDIGO;
      if (deg < 305) return H_VIOLET;
      if (deg < 332) return H_MAGENTA;
      return H_RUBY;
    }
    // Default rich pro palette rotation (no dim colors)
    return pick([H_KAMURO, H_BROCADE, H_RED, H_BLUE, H_CYAN, H_GREEN, H_MAGENTA, H_VIOLET, H_ROSEGOLD, H_YELLOW, H_CHAMPAGNE]);
  }

  function resolveType(typeInput) {
    if (typeof typeInput !== 'string' || !typeInput) {
      return pickRandomShowType();
    }
    var t = typeInput.toLowerCase();
    if (t === 'glitter') return 'strobe';
    if (t === 'dragon_eggs' || t === 'crackling') return 'crackle';
    if (t === 'crown') return 'brocade';
    if (t === 'waterfall') return 'niagara';
    if (t === 'salute') return 'salute';
    if (t === 'farfalle') return 'fish';
    for (var i = 0; i < TYPES.length; i++) {
      if (TYPES[i] === t) return t;
    }
    return pickRandomShowType();
  }

  function pickRandomShowType() {
    var pool = [
      'peony', 'chrysanthemum', 'willow', 'kamuro', 'brocade', 'dahlia',
      'palm', 'ring', 'doublering', 'saturn', 'crossette', 'strobe',
      'crackle', 'horsetail', 'multibreak', 'spiral', 'fish', 'timerain',
      'heart', 'star', 'smiley', 'mine', 'comet'
    ];
    var choice = pickDiff(pool, lastTypeLaunched);
    lastTypeLaunched = choice;
    return choice;
  }

  function emit(evt, payload) {
    var list = listeners[evt];
    if (!list || list.length === 0) return;
    for (var i = 0; i < list.length; i++) {
      try {
        list[i](payload);
      } catch (e) {
        // Isolate subscriber errors
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Pre-render Glow Sprites & Stroke Batches
  // ---------------------------------------------------------------------------
  function buildSprites() {
    glowSprites = new Array(NUM_HUES);
    flashSprites = new Array(NUM_HUES);
    strokeStyles = new Array(NUM_HUES);

    for (var i = 0; i < NUM_HUES; i++) {
      var p = PALETTE[i];
      var c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      var g = c.getContext('2d');
      var grad = g.createRadialGradient(32, 32, 0.5, 32, 32, 31);
      grad.addColorStop(0.0, '#ffffff');
      grad.addColorStop(0.15, p[0]);
      grad.addColorStop(0.32, p[1]);
      grad.addColorStop(0.58, 'rgba(' + p[2] + ',' + p[3] + ',' + p[4] + ',0.42)');
      grad.addColorStop(0.84, 'rgba(' + p[2] + ',' + p[3] + ',' + p[4] + ',0.11)');
      grad.addColorStop(1.0, 'rgba(' + p[2] + ',' + p[3] + ',' + p[4] + ',0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      glowSprites[i] = c;

      var fc = document.createElement('canvas');
      fc.width = 128;
      fc.height = 128;
      var fg = fc.getContext('2d');
      var fgrad = fg.createRadialGradient(64, 64, 2, 64, 64, 63);
      fgrad.addColorStop(0.0, 'rgba(255,255,255,0.88)');
      fgrad.addColorStop(0.22, 'rgba(' + p[2] + ',' + p[3] + ',' + p[4] + ',0.46)');
      fgrad.addColorStop(0.55, 'rgba(' + p[2] + ',' + p[3] + ',' + p[4] + ',0.15)');
      fgrad.addColorStop(1.0, 'rgba(' + p[2] + ',' + p[3] + ',' + p[4] + ',0)');
      fg.fillStyle = fgrad;
      fg.fillRect(0, 0, 128, 128);
      flashSprites[i] = fc;

      strokeStyles[i] = 'rgba(' + p[2] + ',' + p[3] + ',' + p[4] + ',0.60)';
      fillStyles[i] = p[1];
      hueBatch[i] = new Int16Array(HUE_MAX_BATCH);
      brightBatch[i] = new Int16Array(HUE_MAX_BATCH);
      dimBatch[i] = new Int16Array(HUE_MAX_BATCH);
    }

    coreSprite = document.createElement('canvas');
    coreSprite.width = 32;
    coreSprite.height = 32;
    var cg = coreSprite.getContext('2d');
    var cgrad = cg.createRadialGradient(16, 16, 0.5, 16, 16, 15);
    cgrad.addColorStop(0.0, 'rgba(255,255,255,1)');
    cgrad.addColorStop(0.35, 'rgba(255,250,235,0.82)');
    cgrad.addColorStop(0.7, 'rgba(255,245,220,0.22)');
    cgrad.addColorStop(1.0, 'rgba(255,245,220,0)');
    cg.fillStyle = cgrad;
    cg.fillRect(0, 0, 32, 32);

    smokeSprite = document.createElement('canvas');
    smokeSprite.width = 128;
    smokeSprite.height = 128;
    var sg = smokeSprite.getContext('2d');
    var sgrad = sg.createRadialGradient(64, 64, 4, 64, 64, 62);
    sgrad.addColorStop(0.0, 'rgba(130,136,155,0.24)');
    sgrad.addColorStop(0.45, 'rgba(85,90,108,0.12)');
    sgrad.addColorStop(1.0, 'rgba(40,42,56,0)');
    sg.fillStyle = sgrad;
    sg.fillRect(0, 0, 128, 128);

    glyphCanvas = document.createElement('canvas');
    glyphCanvas.width = 640;
    glyphCanvas.height = 220;
    glyphCtx = glyphCanvas.getContext('2d');
  }

  // ---------------------------------------------------------------------------
  // Canvas Sizing & Adaptive Scale
  // ---------------------------------------------------------------------------
  function applyCanvasSize(preserveBuffer) {
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
    cssW = (rect && rect.width > 10) ? rect.width : (root.innerWidth || 1280);
    cssH = (rect && rect.height > 10) ? rect.height : (root.innerHeight || 720);

    var targetW;
    var targetH;
    if (qualityMode === '4k') {
      targetW = 3840;
      targetH = 2160;
      adaptiveScale = 1.0;
    } else if (qualityMode === '1080') {
      targetW = 1920;
      targetH = 1080;
      adaptiveScale = 1.0;
    } else if (qualityMode === '720') {
      targetW = 1280;
      targetH = 720;
      adaptiveScale = 1.0;
    } else {
      var dpr = Math.min(root.devicePixelRatio || 1, 2);
      targetW = Math.round(cssW * dpr * adaptiveScale);
      targetH = Math.round(cssH * dpr * adaptiveScale);
      if (targetW > 3840 || targetH > 2160) {
        var down = Math.min(3840 / targetW, 2160 / targetH);
        targetW = Math.round(targetW * down);
        targetH = Math.round(targetH * down);
      }
      if (targetW < 320) targetW = 320;
      if (targetH < 180) targetH = 180;
    }

    var changed = (targetW !== backingW || targetH !== backingH || canvas.width !== targetW || canvas.height !== targetH);
    if (changed) {
      backingW = targetW;
      backingH = targetH;
      canvas.width = backingW;
      canvas.height = backingH;
      if (ctx) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, backingW, backingH);
      }
    } else if (!preserveBuffer && ctx) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, backingW, backingH);
    }

    var aspect = backingW / (backingH || 1);
    vw = VH * aspect;
    toPx = backingH / VH;
  }

  function handleResize() {
    applyCanvasSize(true);
  }

  function handleVisibility() {
    isHidden = !!(typeof document !== 'undefined' && document.hidden);
    lastTime = 0;
    fpsAccumTime = 0;
    fpsAccumFrames = 0;
  }

  // ---------------------------------------------------------------------------
  // Low-level Pool Mutators (zero allocations)
  // ---------------------------------------------------------------------------
  function spawnParticle(x, y, vx, vy, life, drag, grav, size, tail, hue, hue2, flags, phase) {
    var budget = currentBudget();
    var hardMax = MAX_PARTICLES - rCount;
    var allowCap = (flags & (F_SPARK | F_CRACKLE | F_DRAGON_EGG)) ? hardMax : Math.min(budget, hardMax);
    if (pCount >= allowCap) return -1;

    var i = pCount++;
    pX[i] = x;
    pY[i] = y;
    pTX[i] = x;
    pTY[i] = y;
    pVX[i] = vx;
    pVY[i] = vy;
    pAge[i] = 0;
    pLife[i] = life;
    pDrag[i] = drag;
    pGrav[i] = grav;
    pSize[i] = size;
    pTail[i] = tail;
    pHue[i] = hue;
    pHue2[i] = hue2;
    pFlags[i] = flags;
    pPhase[i] = phase !== undefined ? phase : Math.random() * 6.28318;
    return i;
  }

  function spawnFlash(x, y, radius, life, alpha, hue) {
    var maxF = fastGlowMode ? 10 : MAX_FLASHES;
    if (fCount >= maxF) return;
    var i = fCount++;
    fX[i] = x;
    fY[i] = y;
    fRadius[i] = radius;
    fAge[i] = 0;
    fLife[i] = life;
    fAlpha[i] = alpha;
    fHue[i] = hue;
  }

  function spawnSmoke(x, y, radius, life, alpha) {
    if (fastGlowMode || sCount >= MAX_SMOKE) return;
    var i = sCount++;
    sX[i] = x;
    sY[i] = y;
    sVX[i] = wind * 0.45 + rand(-4, 4);
    sVY[i] = rand(-9, -3);
    sRadius[i] = radius;
    sAge[i] = 0;
    sLife[i] = life;
    sAlpha[i] = alpha;
  }

  function scheduleAction(delay, kind, x, y, type, size, hue, hue2, flags, tag) {
    for (var i = 0; i < MAX_DELAYED; i++) {
      if (dActive[i] === 0) {
        dActive[i] = 1;
        dTime[i] = simTime + (delay > 0 ? delay : 0);
        dKind[i] = kind;
        dX[i] = x;
        dY[i] = y;
        dType[i] = type || '';
        dSize[i] = size || 1;
        dHue[i] = hue !== undefined ? hue : 255;
        dHue2[i] = hue2 !== undefined ? hue2 : 255;
        dFlags[i] = flags || 0;
        dTag[i] = tag || 0;
        return;
      }
    }
  }

  function addCrackleEvent(xNorm, count) {
    if (simTime < nextCrackleEmit) return;
    for (var i = 0; i < crkCount; i++) {
      if (Math.abs(crkX[i] - xNorm) < 0.14) {
        crkN[i] += count;
        return;
      }
    }
    if (crkCount < MAX_SPARK_EVENTS) {
      crkX[crkCount] = clamp(xNorm, 0, 1);
      crkN[crkCount] = count;
      crkCount++;
    }
  }

  var rotBuf = [0, 0, 0];
  function rotate3D(x, y, z, yaw, pitch, roll, out) {
    var cr = Math.cos(roll), sr = Math.sin(roll);
    var x1 = x * cr - y * sr;
    var y1 = x * sr + y * cr;
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var y2 = y1 * cp - z * sp;
    var z2 = y1 * sp + z * cp;
    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    out[0] = x1 * cy + z2 * sy;
    out[1] = y2;
    out[2] = -x1 * sy + z2 * cy;
  }

  function densityScale() {
    var budget = currentBudget();
    var avail = budget - pCount;
    if (avail < 260) return 0.35;
    if (avail < 750) return 0.56;
    if (avail < 1500) return 0.78;
    return 1.0 * (0.65 + 0.35 * budgetRatio);
  }

  // ---------------------------------------------------------------------------
  // Niagara Waterfall Set-Piece (Sydney Harbour Bridge / Nagaoka 650m)
  // ---------------------------------------------------------------------------
  function startNiagara(x0, x1, yNorm, duration, hue) {
    if (nCount >= MAX_NIAGARA) return;
    var i = nCount++;
    nX0[i] = clamp(x0 !== undefined ? x0 : 0.14, 0.05, 0.85);
    nX1[i] = clamp(x1 !== undefined ? x1 : 0.86, 0.15, 0.95);
    nYNorm[i] = clamp(yNorm !== undefined ? yNorm : 0.46, 0.30, 0.62);
    nAge[i] = 0;
    nLife[i] = duration || 4.8;
    nAcc[i] = 0;
    nHue[i] = (hue !== undefined && hue !== 255) ? resolveHue(hue) : H_CHAMPAGNE;
    emit('burst', { x: (nX0[i] + nX1[i]) * 0.5, y: nYNorm[i], type: 'niagara', size: 1.25 });
  }

  function stepNiagara(dt) {
    var i = 0;
    var dens = densityScale();
    while (i < nCount) {
      nAge[i] += dt;
      if (nAge[i] >= nLife[i]) {
        var last = --nCount;
        if (i < last) {
          nX0[i] = nX0[last]; nX1[i] = nX1[last]; nYNorm[i] = nYNorm[last];
          nAge[i] = nAge[last]; nLife[i] = nLife[last]; nAcc[i] = nAcc[last]; nHue[i] = nHue[last];
        }
        continue;
      }

      nAcc[i] += dt;
      var step = 0.036;
      while (nAcc[i] >= step) {
        nAcc[i] -= step;
        var span = nX1[i] - nX0[i];
        var pts = Math.max(5, Math.round(13 * dens));
        var yBase = nYNorm[i] * VH;
        for (var k = 0; k < pts; k++) {
          var fx = nX0[i] + ((k + Math.random()) / pts) * span;
          var h = Math.random() < 0.40 ? H_WHITE : nHue[i];
          spawnParticle(
            fx * vw,
            yBase + rand(-5, 5),
            rand(-18, 18),
            rand(4, 92),
            rand(2.1, 4.9),
            K_NIAGARA,
            0.78,
            rand(4.2, 6.8),
            0.92,
            h,
            H_AMBER,
            F_GLITTER | F_EMBER_KEEP
          );
        }
      }
      i++;
    }
  }

  // ---------------------------------------------------------------------------
  // Shell Burst Generators (calibrated to research #7 v0 = R * dragK!)
  // ---------------------------------------------------------------------------
  function triggerBurst(type, x, y, size, hue, hue2, isSub) {
    size = clamp(size || 1.0, 0.5, 2.0);
    var dens = densityScale();
    var xNorm = clamp(x / vw, 0, 1);
    var yNorm = clamp(y / VH, 0, 1);
    var primary = (hue !== undefined && hue < NUM_HUES) ? hue : resolveHue(hue);
    var secondary = (hue2 !== undefined && hue2 < NUM_HUES && hue2 !== primary) ? hue2 : pickPistilHue(primary);

    // Emit sound at exact explosion instant (incl. multibreak tiers & salutes!)
    if (!isSub || type === 'salute' || type === 'multibreak' || type === 'crackle' || type === 'peony' || type === 'ring' || type === 'chrysanthemum') {
      emit('burst', { x: xNorm, y: yNorm, type: type, size: size });
    }

    if (!isSub) {
      var flashHue = (type === 'willow' || type === 'kamuro' || type === 'brocade') ? H_KAMURO :
                     (type === 'salute' ? H_WHITE : primary);
      spawnFlash(x, y, 160 * size, type === 'salute' ? 0.30 : 0.22, type === 'salute' ? 0.72 : 0.30, flashHue);
      spawnSmoke(x, y, 115 * size, rand(3.5, 6.0), type === 'salute' ? 0.16 : 0.10);
    }

    var n, i, a, sp, vx, vy, fl, R, k, v0;

    if (type === 'peony') {
      // Crisp round ball, fast explosive snap, minimal tail, optional pistil
      var hasPistil = Math.random() < 0.62;
      var colorChg = Math.random() < 0.32;
      R = rand(145, 210) * size;
      k = K_PEONY;
      v0 = R * k;
      n = Math.max(40, Math.round(112 * size * dens));
      for (i = 0; i < n; i++) {
        var u = Math.random(), v = Math.random();
        var th = 6.28318 * u;
        var cp = 2 * v - 1;
        var sn = Math.sqrt(Math.max(0, 1 - cp * cp));
        sp = v0 * rand(0.90, 1.07);
        fl = colorChg ? F_COLOR_CHG : 0;
        spawnParticle(x, y, Math.cos(th) * sn * sp, Math.sin(th) * sn * sp, rand(1.6, 2.35) * Math.pow(size, 0.35), k, 0.55, rand(5.2, 7.2) * Math.pow(size, 0.5), 0.22, primary, secondary, fl);
      }
      if (hasPistil) {
        var pHue = pickPistilHue(primary);
        var pn = Math.round(36 * size * dens);
        for (i = 0; i < pn; i++) {
          a = (i / pn) * 6.28318 + rand(-0.07, 0.07);
          sp = v0 * 0.45 * rand(0.88, 1.06);
          spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.4, 2.0) * Math.pow(size, 0.35), k, 0.52, rand(4.5, 6.2) * Math.pow(size, 0.5), 0.14, pHue, 255, Math.random() < 0.5 ? F_GLITTER : 0);
        }
      }

    } else if (type === 'chrysanthemum') {
      // Classic Japanese warimono symmetry with long glowing trailing streaks
      var hasCore = Math.random() < 0.65;
      var cchg = Math.random() < 0.42;
      R = rand(170, 238) * size;
      k = K_CHRYS;
      v0 = R * k;
      n = Math.max(46, Math.round(126 * size * dens));
      for (i = 0; i < n; i++) {
        a = (i / n) * 6.28318 + rand(-0.035, 0.035);
        sp = v0 * (0.78 + Math.pow(Math.random(), 0.45) * 0.28);
        fl = (cchg ? F_COLOR_CHG : 0) | (Math.random() < 0.25 ? F_EMBER_KEEP : 0);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(2.2, 3.15) * Math.pow(size, 0.35), k, 0.65, rand(4.8, 6.8) * Math.pow(size, 0.5), 0.80, primary, secondary, fl);
      }
      if (hasCore) {
        var cpN = Math.round(36 * size * dens);
        for (i = 0; i < cpN; i++) {
          a = rand(0, 6.28318);
          sp = v0 * 0.45 * rand(0.65, 1.05);
          spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.65, 2.3), k, 0.58, rand(4.2, 5.6) * Math.pow(size, 0.5), 0.52, secondary, H_WHITE, 0);
        }
      }

    } else if (type === 'willow') {
      // Long weeping gold/silver drooping arcs hanging toward horizon
      var wHue = Math.random() < 0.80 ? H_KAMURO : H_SILVER;
      R = rand(175, 232) * size;
      k = K_WILLOW;
      v0 = R * k;
      n = Math.max(40, Math.round(96 * size * dens));
      for (i = 0; i < n; i++) {
        a = (i / n) * 6.28318 + rand(-0.05, 0.05);
        sp = v0 * (0.48 + Math.pow(Math.random(), 0.38) * 0.58);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp * 0.90 - 30, rand(3.9, 5.2) * Math.pow(size, 0.3), k, 0.95, rand(4.6, 6.5) * Math.pow(size, 0.45), 0.94, wHue, H_EMBER, F_SPARK | F_EMBER_KEEP);
      }

    } else if (type === 'kamuro') {
      // #1 luxury finale shell: ultra-dense thick gold/silver canopy curtain
      var kHue = Math.random() < 0.85 ? H_KAMURO : H_CHAMPAGNE;
      R = rand(205, 285) * size;
      k = K_KAMURO;
      v0 = R * k;
      n = Math.max(55, Math.round(145 * size * dens));
      for (i = 0; i < n; i++) {
        a = rand(0, 6.28318);
        sp = v0 * (0.28 + Math.sqrt(Math.random()) * 0.78);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp * 0.92 - 22, rand(4.4, 5.9) * Math.pow(size, 0.3), k, 0.85, rand(5.2, 7.6) * Math.pow(size, 0.45), 0.96, kHue, H_EMBER, F_SPARK | F_EMBER_KEEP);
      }
      spawnFlash(x, y, 230 * size, 0.40, 0.36, H_KAMURO);

    } else if (type === 'brocade') {
      // Heavy shimmering lace umbrella crown + contrasting pistil
      R = rand(195, 265) * size;
      k = K_BROCADE;
      v0 = R * k;
      var bpHue = pickPistilHue(H_BROCADE);
      n = Math.max(44, Math.round(118 * size * dens));
      for (i = 0; i < n; i++) {
        a = (i / n) * 6.28318 + rand(-0.04, 0.04);
        sp = v0 * rand(0.62, 1.06);
        fl = F_SPARK | F_EMBER_KEEP | (Math.random() < 0.48 ? F_GLITTER : 0);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 28, rand(3.5, 4.7) * Math.pow(size, 0.3), k, 0.78, rand(5.4, 7.8) * Math.pow(size, 0.45), 0.90, H_BROCADE, H_AMBER, fl);
      }
      var bpN = Math.round(32 * size * dens);
      for (i = 0; i < bpN; i++) {
        a = rand(0, 6.28318);
        sp = v0 * 0.42 * rand(0.75, 1.05);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.9, 2.5), K_PEONY, 0.55, rand(5.2, 6.8) * Math.pow(size, 0.45), 0.28, bpHue, 255, F_GLOW_BIG);
      }

    } else if (type === 'dahlia') {
      // Sparse giant blazing vivid stars with wide spread
      R = rand(225, 305) * size;
      k = K_DAHLIA;
      v0 = R * k;
      n = Math.max(20, Math.round(46 * size * dens));
      for (i = 0; i < n; i++) {
        var du = Math.random(), dv = Math.random();
        var dTh = 6.28318 * du;
        var dC = 2 * dv - 1;
        var dS = Math.sqrt(Math.max(0, 1 - dC * dC));
        sp = v0 * rand(0.86, 1.12);
        spawnParticle(x, y, Math.cos(dTh) * dS * sp, Math.sin(dTh) * dS * sp, rand(2.0, 2.8) * Math.pow(size, 0.3), k, 0.60, rand(9.2, 13.0) * Math.pow(size, 0.45), 0.46, primary, H_WHITE, F_GLOW_BIG);
      }
      var dCore = Math.round(18 * size * dens);
      for (i = 0; i < dCore; i++) {
        a = rand(0, 6.28318);
        sp = v0 * 0.32 * rand(0.6, 1.1);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.4, 1.9), K_PEONY, 0.55, rand(5.5, 7.6) * Math.pow(size, 0.45), 0.20, secondary, 255, F_SLOW_STROBE);
      }

    } else if (type === 'palm') {
      // 6-8 heavy arching fronds + bright gold crackle crown
      var fronds = randInt(6, 8);
      var pHueMain = Math.random() < 0.80 ? H_KAMURO : H_SILVER;
      R = rand(185, 255) * size;
      k = K_PALM;
      v0 = R * k;
      for (i = 0; i < fronds; i++) {
        a = -1.5708 + ((i / (fronds - 1)) - 0.5) * 4.5 + rand(-0.14, 0.14);
        var fSp = v0 * rand(0.90, 1.15);
        var cluster = Math.max(4, Math.round(7 * dens));
        for (var j = 0; j < cluster; j++) {
          var ja = a + rand(-0.075, 0.075);
          var jsp = fSp * (0.76 + j * 0.055);
          spawnParticle(x, y, Math.cos(ja) * jsp, Math.sin(ja) * jsp - 55, rand(2.7, 3.7) * Math.pow(size, 0.3), k, 1.05, rand(7.0, 10.0) * Math.pow(size, 0.45), 0.90, pHueMain, H_AMBER, F_SPARK | F_GLOW_BIG | F_EMBER_KEEP);
        }
      }
      var pInner = Math.round(28 * size * dens);
      for (i = 0; i < pInner; i++) {
        a = rand(0, 6.28318);
        sp = rand(80, 220) * size;
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.75, 1.35), K_BROCADE, 0.55, rand(4.5, 6.0), 0.16, primary, H_WHITE, F_CRACKLE);
      }

    } else if (type === 'ring') {
      // Crisp 3D-tilted ring
      var yaw = rand(-0.8, 0.8), pitch = rand(-1.0, 1.0), roll = rand(0, 3.14);
      R = rand(155, 215) * size;
      k = K_WILLOW;
      v0 = R * k;
      n = Math.max(42, Math.round(70 * size * dens));
      for (i = 0; i < n; i++) {
        a = (i / n) * 6.28318;
        rotate3D(Math.cos(a) * v0, Math.sin(a) * v0, 0, yaw, pitch, roll, rotBuf);
        var depthScale = 0.88 + 0.16 * (rotBuf[2] / (v0 || 1));
        spawnParticle(x, y, rotBuf[0], rotBuf[1], rand(1.85, 2.55) * Math.pow(size, 0.3), k, 0.45, rand(5.8, 7.6) * Math.pow(size, 0.45) * depthScale, 0.30, primary, secondary, F_HOLD);
      }

    } else if (type === 'doublering') {
      var dyaw = rand(-0.75, 0.75), dpitch = rand(-0.95, 0.95), droll = rand(0, 3.14);
      k = K_WILLOW;
      var oV = rand(185, 235) * size * k;
      var iV = rand(95, 125) * size * k;
      var outerN = Math.max(38, Math.round(58 * size * dens));
      var innerN = Math.max(22, Math.round(36 * size * dens));
      for (i = 0; i < outerN; i++) {
        a = (i / outerN) * 6.28318;
        rotate3D(Math.cos(a) * oV, Math.sin(a) * oV, 0, dyaw, dpitch, droll, rotBuf);
        spawnParticle(x, y, rotBuf[0], rotBuf[1], rand(2.0, 2.75), k, 0.45, rand(5.6, 7.4) * Math.pow(size, 0.45), 0.30, primary, 255, F_HOLD);
      }
      for (i = 0; i < innerN; i++) {
        a = (i / innerN) * 6.28318;
        rotate3D(Math.cos(a) * iV, Math.sin(a) * iV, 0, dyaw, dpitch, droll, rotBuf);
        spawnParticle(x, y, rotBuf[0], rotBuf[1], rand(1.9, 2.6), k, 0.45, rand(5.2, 6.8) * Math.pow(size, 0.45), 0.25, secondary, 255, F_HOLD | F_SLOW_STROBE);
      }

    } else if (type === 'saturn') {
      var syaw = rand(-0.50, 0.50), spitch = rand(1.05, 1.30), sroll = rand(-0.45, 0.45);
      k = K_CHRYS;
      var ballV = 82 * size * k;
      var ringV = 212 * size * k;
      var ballN = Math.max(44, Math.round(78 * size * dens));
      var ringN = Math.max(42, Math.round(62 * size * dens));
      var ringHue = (primary === H_KAMURO || primary === H_BROCADE) ? H_CYAN : H_BROCADE;
      for (i = 0; i < ballN; i++) {
        var su = Math.random(), sv = Math.random();
        var st = 6.28318 * su, sc = 2 * sv - 1, ss = Math.sqrt(Math.max(0, 1 - sc * sc));
        sp = ballV * (0.25 + Math.pow(Math.random(), 0.42) * 0.82);
        spawnParticle(x, y, Math.cos(st) * ss * sp, Math.sin(st) * ss * sp, rand(2.2, 2.95), k, 0.45, rand(5.8, 7.8) * Math.pow(size, 0.45), 0.16, primary, 255, F_HOLD | (i % 4 === 0 ? F_GLOW_BIG : 0));
      }
      spawnFlash(x, y, 130 * size, 0.45, 0.40, primary);
      for (i = 0; i < ringN; i++) {
        a = (i / ringN) * 6.28318;
        rotate3D(Math.cos(a) * ringV, Math.sin(a) * ringV, 0, syaw, spitch, sroll, rotBuf);
        spawnParticle(x, y, rotBuf[0], rotBuf[1], rand(2.25, 3.05), k, 0.45, rand(5.8, 7.6) * Math.pow(size, 0.45), 0.34, ringHue, H_WHITE, F_HOLD);
      }

    } else if (type === 'crossette') {
      // 16-24 thick stars that split crisply at +/-90 deg after 0.55-0.90s!
      k = K_CROSSETTE;
      v0 = 155 * size * k;
      n = Math.max(12, Math.round(22 * size * dens));
      for (i = 0; i < n; i++) {
        a = (i / n) * 6.28318 + rand(-0.07, 0.07);
        sp = v0 * rand(0.85, 1.12);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.15, 1.72), k, 0.70, rand(7.8, 10.2) * Math.pow(size, 0.45), 0.65, primary, secondary, F_CROSSETTE | F_GLOW_BIG | F_SPARK);
      }

    } else if (type === 'strobe') {
      // Slow pulsing strobe (1.5-3.0 Hz) mixed with shimmering glitter!
      var stHue = Math.random() < 0.45 ? H_CHAMPAGNE : (Math.random() < 0.5 ? H_WHITE : primary);
      R = rand(165, 232) * size;
      k = K_STROBE;
      v0 = R * k;
      n = Math.max(50, Math.round(110 * size * dens));
      for (i = 0; i < n; i++) {
        a = rand(0, 6.28318);
        sp = v0 * (0.36 + Math.pow(Math.random(), 0.42) * 0.70);
        // 75% slow hypnotic strobe, 25% fast twinkle glitter
        fl = (i % 4 === 0 ? F_GLITTER : F_SLOW_STROBE) | F_EMBER_KEEP;
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(3.0, 4.4) * Math.pow(size, 0.3), k, 0.50, rand(5.8, 8.4) * Math.pow(size, 0.45), 0.14, stHue, H_SILVER, fl, rand(0, 6.28));
      }

    } else if (type === 'crackle') {
      // Standard crackle + delayed heavier dragon eggs
      R = rand(160, 225) * size;
      k = K_BROCADE;
      v0 = R * k;
      n = Math.max(38, Math.round(82 * size * dens));
      var useEggs = Math.random() < 0.45;
      var ckHue = Math.random() < 0.65 ? H_CHAMPAGNE : primary;
      for (i = 0; i < n; i++) {
        a = rand(0, 6.28318);
        sp = v0 * (0.40 + Math.pow(Math.random(), 0.42) * 0.65);
        var lifeCk = useEggs ? rand(1.15, 2.55) : rand(0.70, 1.85);
        var ckFlag = useEggs ? (F_DRAGON_EGG | F_GLOW_BIG) : (F_CRACKLE | F_GLITTER);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, lifeCk, k, 0.65, rand(5.2, 7.6) * Math.pow(size, 0.45), 0.38, ckHue, H_WHITE, ckFlag);
      }

    } else if (type === 'horsetail') {
      // Tight drooping ribbon bundle sweeping sideways/downward
      n = Math.max(44, Math.round(80 * size * dens));
      var dir = Math.random() < 0.5 ? -1 : 1;
      var htHue = Math.random() < 0.78 ? H_KAMURO : primary;
      k = K_HORSETAIL;
      for (i = 0; i < n; i++) {
        a = -1.5708 + dir * rand(0.18, 0.85) + rand(-0.18, 0.18);
        sp = rand(120, 320) * size;
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 20, rand(3.2, 4.5) * Math.pow(size, 0.3), k, 1.15, rand(5.0, 7.4) * Math.pow(size, 0.45), 0.92, htHue, H_EMBER, F_SPARK | F_EMBER_KEEP);
      }

    } else if (type === 'fish') {
      // Farfalle erratic darting swimming stars!
      k = K_FISH;
      n = Math.max(28, Math.round(48 * size * dens));
      var fiHue = Math.random() < 0.6 ? H_SILVER : (Math.random() < 0.5 ? H_BROCADE : primary);
      for (i = 0; i < n; i++) {
        a = rand(0, 6.28318);
        sp = rand(125, 290) * size;
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.8, 2.65), k, 0.30, rand(5.5, 7.8) * Math.pow(size, 0.45), 0.72, fiHue, H_WHITE, F_FISH | F_GLOW_BIG | F_GLITTER, rand(0, 6.28));
      }

    } else if (type === 'timerain') {
      // Dense sizzling silver/gold micro-sparks dripping downward
      R = rand(165, 220) * size;
      k = K_TIMERAIN;
      v0 = R * k;
      n = Math.max(48, Math.round(98 * size * dens));
      var trHue = Math.random() < 0.6 ? H_SILVER : H_KAMURO;
      for (i = 0; i < n; i++) {
        a = rand(0, 6.28318);
        sp = v0 * rand(0.25, 1.05);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp * 0.78, rand(3.5, 4.7) * Math.pow(size, 0.25), k, 0.85, rand(4.2, 6.2), 0.78, trHue, H_EMBER, F_TIMERAIN | F_GLITTER | F_EMBER_KEEP);
      }

    } else if (type === 'multibreak') {
      // Sequential stacked/concentric breaks (0.35-0.65s apart) with separate burst events
      triggerBurst('peony', x, y, size * 0.92, primary, secondary, true);
      var breaks = randInt(2, 3);
      var accDelay = 0;
      for (i = 0; i < breaks; i++) {
        accDelay += rand(0.36, 0.56);
        var bx = clamp(x + rand(-105, 105) * size, 120, vw - 120);
        var by = clamp(y + rand(-85, 65) * size, 110, VH * 0.70);
        var bHue = pickDiff([H_BROCADE, H_CYAN, H_MAGENTA, H_RED, H_GREEN, H_WHITE], primary);
        var bType = (i === breaks - 1) ? (Math.random() < 0.65 ? 'salute' : 'crackle') : pick(['peony', 'ring', 'chrysanthemum']);
        scheduleAction(accDelay, 2, bx, by, bType, size * (0.64 + i * 0.08), bHue, H_WHITE, 0, 0);
      }

    } else if (type === 'spiral') {
      // Parametric Archimedean / double-triple helix spiral
      var arms = randInt(2, 3);
      k = K_WILLOW;
      n = Math.max(48, Math.round(78 * size * dens));
      var rotOff = rand(0, 6.28);
      for (i = 0; i < n; i++) {
        var arm = i % arms;
        var t = i / n;
        a = rotOff + arm * (6.28318 / arms) + t * 5.6;
        sp = (50 + t * 215 * size) * k;
        var spHue = arm === 0 ? primary : (arm === 1 ? secondary : H_BROCADE);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(2.0, 2.8) * Math.pow(size, 0.3), k, 0.45, rand(5.2, 7.6) * Math.pow(size, 0.45), 0.64, spHue, H_WHITE, F_SPARK);
      }

    } else if (type === 'heart') {
      // Tight drag + low gravity so the heart holds crisp & legible!
      var hyaw = rand(-0.42, 0.42);
      var hHue = (primary === H_RED || primary === H_RUBY || primary === H_PINK || primary === H_CRIMSON_PK || primary === H_MAGENTA) ? primary : pick([H_CRIMSON_PK, H_PINK, H_RUBY, H_RED]);
      k = K_SHAPE;
      n = Math.max(54, Math.round(92 * size * dens));
      var hScale = 12.2 * size * k;
      for (i = 0; i < n; i++) {
        var ht = (i / n) * 6.28318;
        var hx = 16 * Math.pow(Math.sin(ht), 3);
        var hy = -(13 * Math.cos(ht) - 5 * Math.cos(2 * ht) - 2 * Math.cos(3 * ht) - Math.cos(4 * ht));
        rotate3D(hx * hScale, hy * hScale, 0, hyaw, 0, 0, rotBuf);
        spawnParticle(x, y, rotBuf[0], rotBuf[1], rand(2.25, 3.05), k, 0.25, rand(5.8, 7.6) * Math.pow(size, 0.4), 0.16, hHue, H_ROSEGOLD, F_HOLD | (i % 6 === 0 ? F_GLITTER : 0));
      }

    } else if (type === 'star') {
      var sy = rand(-0.38, 0.38), sRot = rand(-0.22, 0.22);
      var sHue = (primary === H_YELLOW || primary === H_BROCADE || primary === H_CYAN || primary === H_WHITE || primary === H_MAGENTA) ? primary : H_YELLOW;
      k = K_SHAPE;
      var verts = [];
      var outerR = 200 * size * k;
      var innerR = 82 * size * k;
      for (i = 0; i < 10; i++) {
        var va = -1.5708 + sRot + i * (6.28318 / 10);
        var vr = (i % 2 === 0) ? outerR : innerR;
        verts.push([Math.cos(va) * vr, Math.sin(va) * vr]);
      }
      var perEdge = Math.max(6, Math.round(9 * size * dens));
      for (i = 0; i < 10; i++) {
        var v0p = verts[i], v1p = verts[(i + 1) % 10];
        for (var ek = 0; ek < perEdge; ek++) {
          var f = ek / perEdge;
          rotate3D(v0p[0] + (v1p[0] - v0p[0]) * f, v0p[1] + (v1p[1] - v0p[1]) * f, 0, sy, 0, 0, rotBuf);
          spawnParticle(x, y, rotBuf[0], rotBuf[1], rand(2.2, 3.0), k, 0.26, rand(5.5, 7.2) * Math.pow(size, 0.4), 0.16, sHue, H_WHITE, F_HOLD | (ek === 0 ? F_GLOW_BIG : 0));
        }
      }

    } else if (type === 'smiley') {
      k = K_SHAPE;
      var faceV = 175 * size * k;
      var outlineN = Math.max(36, Math.round(58 * size * dens));
      for (i = 0; i < outlineN; i++) {
        a = (i / outlineN) * 6.28318;
        spawnParticle(x, y, Math.cos(a) * faceV, Math.sin(a) * faceV, rand(2.35, 3.0), k, 0.22, rand(5.8, 7.4) * Math.pow(size, 0.4), 0.12, H_YELLOW, 255, F_HOLD);
      }
      var eyeOffsets = [[-faceV * 0.34, -faceV * 0.26], [faceV * 0.34, -faceV * 0.26]];
      for (var e = 0; e < 2; e++) {
        for (i = 0; i < 8; i++) {
          a = (i / 8) * 6.28318;
          spawnParticle(x, y, eyeOffsets[e][0] + Math.cos(a) * 18 * size * k, eyeOffsets[e][1] + Math.sin(a) * 22 * size * k, rand(2.4, 3.05), k, 0.22, rand(6.2, 7.6) * Math.pow(size, 0.4), 0.10, H_CYAN, H_WHITE, F_HOLD | F_GLOW_BIG);
        }
      }
      var smileN = Math.max(18, Math.round(26 * dens));
      for (i = 0; i < smileN; i++) {
        var sa = 0.28 * Math.PI + (i / (smileN - 1)) * 0.44 * Math.PI;
        spawnParticle(x, y, Math.cos(sa) * faceV * 0.56, Math.sin(sa) * faceV * 0.56 - faceV * 0.04, rand(2.4, 3.05), k, 0.22, rand(6.0, 7.5) * Math.pow(size, 0.4), 0.12, H_RED, H_YELLOW, F_HOLD);
      }

    } else if (type === 'salute') {
      // Supersonic titanium white + bright flash boom
      R = rand(180, 255) * size;
      k = K_PEONY;
      v0 = R * k;
      n = Math.max(38, Math.round(92 * size * dens));
      for (i = 0; i < n; i++) {
        a = rand(0, 6.28318);
        sp = v0 * rand(0.38, 1.15);
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.75, 1.35), k, 0.45, rand(7.8, 11.4) * Math.pow(size, 0.45), 0.26, i % 3 === 0 ? H_BROCADE : H_WHITE, H_SILVER, F_GLOW_BIG | F_CRACKLE);
      }
      spawnFlash(x, y, 290 * size, 0.34, 0.90, H_WHITE);
      addCrackleEvent(xNorm, Math.round(18 * size));

    } else {
      n = Math.max(24, Math.round(52 * size * dens));
      for (i = 0; i < n; i++) {
        a = rand(0, 6.28318);
        sp = rand(150, 380) * size;
        spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.4, 2.0), K_PEONY, 0.55, rand(5.0, 7.2), 0.40, primary, H_WHITE, 0);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Ground Mines, Angled Comets & Sweeping Fans
  // ---------------------------------------------------------------------------
  function fireMine(xNorm, hue, size) {
    size = clamp(size || 1.0, 0.5, 1.8);
    var x = clamp(xNorm, 0.05, 0.95) * vw;
    var y = VH * 0.985;
    var dens = densityScale();
    var n = Math.max(28, Math.round(54 * size * dens));
    var h1 = (hue !== undefined && hue !== 255) ? resolveHue(hue) : H_BROCADE;
    var h2 = Math.random() < 0.5 ? H_KAMURO : H_WHITE;

    emit('launch', { x: clamp(xNorm, 0, 1), type: 'mine' });
    horizonGlowX = xNorm;
    horizonGlowHue = h1;
    horizonGlowAlpha = Math.max(horizonGlowAlpha, 0.52);
    spawnFlash(x, VH * 0.95, 145 * size, 0.24, 0.58, h1);

    // Reaches y: 0.48-0.75 cleanly using K_MINE + gravity 1.10
    for (var i = 0; i < n; i++) {
      var a = -1.5708 + rand(-0.34, 0.34);
      var sp = rand(650, 1420) * Math.pow(size, 0.35);
      // Visual glitter/sparkle on mines without spamming audio crackle per dying ember
      var fl = F_SPARK | (Math.random() < 0.40 ? F_GLITTER : 0);
      spawnParticle(x + rand(-14, 14), y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.1, 1.8), K_MINE, 1.10, rand(4.8, 7.2) * Math.pow(size, 0.4), 0.70, i % 3 === 0 ? h2 : h1, H_EMBER, fl);
    }
  }

  function fireComet(xNorm, angleDeg, hue, size) {
    if (rCount >= MAX_ROCKETS) return;
    size = clamp(size || 1.0, 0.5, 1.6);
    var x = clamp(xNorm, 0.05, 0.95) * vw;
    var h1 = (hue !== undefined && hue !== 255) ? resolveHue(hue) : H_BROCADE;
    var rad = (-90 + angleDeg) * (Math.PI / 180);
    var sp = rand(860, 1020);
    var idx = rCount++;
    rX[idx] = x;
    rY[idx] = VH * 1.00;
    rVX[idx] = Math.cos(rad) * sp;
    rVY[idx] = Math.sin(rad) * sp;
    rAge[idx] = 0;
    rFuse[idx] = rand(1.0, 1.55);
    rTargetY[idx] = VH * rand(0.35, 0.55);
    rSize[idx] = size;
    rWobble[idx] = Math.random() < 0.45 ? rand(1.2, 2.3) : 0;
    rPhase[idx] = rand(0, 6.28);
    rSparkAcc[idx] = 0;
    rHue[idx] = h1;
    rHue2[idx] = H_BROCADE;
    rKind[idx] = 1;
    rType[idx] = 'comet';
    rText[idx] = '';

    horizonGlowX = xNorm;
    horizonGlowHue = h1;
    horizonGlowAlpha = Math.max(horizonGlowAlpha, 0.30);
    emit('launch', { x: clamp(xNorm, 0, 1), type: 'comet' });
    if (rWobble[idx] > 0) {
      emit('whistle', { x: clamp(xNorm, 0, 1), duration: rFuse[idx] * 0.85 });
    }
  }

  function fireFan(centerX, hue, size, isSweep, pattern) {
    var count = pattern === 'W' ? 7 : 5;
    var h1 = (hue !== undefined && hue !== 255) ? resolveHue(hue) : H_BROCADE;
    var h2 = pickPistilHue(h1);
    var span = 0.72;
    var startX = clamp(centerX - span * 0.5, 0.10, 0.30);
    var endX = clamp(centerX + span * 0.5, 0.70, 0.90);
    for (var i = 0; i < count; i++) {
      var f = i / (count - 1);
      var cx = startX + (endX - startX) * f;
      var ang = pattern === 'W' ? (i % 2 === 0 ? -24 : 24) * (f - 0.5) * 1.4 : (f - 0.5) * 48;
      var d = isSweep ? i * 0.13 : Math.abs(f - 0.5) * 0.14;
      scheduleAction(d, 1, cx, 0, 'comet_ang', size || 1.0, (i % 2 === 0 ? h1 : h2), h2, Math.round(ang + 64), 0);
    }
  }

  function fireSweepMines(h1, h2, size, outsideIn) {
    var xs = [0.12, 0.31, 0.50, 0.69, 0.88];
    for (var i = 0; i < xs.length; i++) {
      var idx = outsideIn ? (i % 2 === 0 ? i / 2 : xs.length - 1 - Math.floor(i / 2)) : i;
      scheduleAction(i * 0.14, 5, xs[idx], 0, 'mine', size || 1.0, (i % 2 === 0 ? h1 : h2), h2, 0, 0);
    }
  }

  // ---------------------------------------------------------------------------
  // Rocket Launching
  // ---------------------------------------------------------------------------
  // Exact ballistic upward speed v0 to reach apex dy under gravity g & linear drag k
  function solveLaunchSpeed(dy, g, k) {
    var vt = g / k;
    var v = Math.sqrt(2 * g * dy) * 1.15;
    for (var it = 0; it < 6; it++) {
      var ratio = v / vt;
      var dist = (v - vt * Math.log(1 + ratio)) / k;
      var dDist = (ratio / (1 + ratio)) / k;
      if (dDist < 0.0001) break;
      v -= (dist - dy) / dDist;
      if (v < 100) v = 100;
    }
    return v;
  }

  function solveApexTime(v0, g, k) {
    var vt = g / k;
    return Math.log(1 + v0 / vt) / k;
  }

  function launchRocket(type, opts) {
    opts = opts || {};
    var resolved = resolveType(type);

    if (resolved === 'text2027') {
      launchText('2027');
      return;
    }
    if (resolved === 'niagara') {
      startNiagara(0.14, 0.86, typeof opts.targetY === 'number' ? opts.targetY : 0.46, 5.0, opts.hue);
      return;
    }
    if (resolved === 'mine') {
      fireMine(typeof opts.x === 'number' ? opts.x : rand(0.14, 0.86), opts.hue, opts.size || 1.0);
      return;
    }
    if (resolved === 'fan') {
      fireFan(typeof opts.x === 'number' ? opts.x : 0.5, opts.hue, opts.size || 1.0, Math.random() < 0.55, Math.random() < 0.35 ? 'W' : 'V');
      return;
    }
    if (resolved === 'comet') {
      fireComet(typeof opts.x === 'number' ? opts.x : rand(0.12, 0.88), rand(-18, 18), opts.hue, opts.size || 1.0);
      return;
    }

    if (rCount >= MAX_ROCKETS) return;

    var xNorm = (typeof opts.x === 'number' && !isNaN(opts.x)) ? clamp(opts.x, 0.08, 0.92) : rand(0.16, 0.84);
    var size = (typeof opts.size === 'number' && !isNaN(opts.size)) ? clamp(opts.size, 0.5, 2.0) : rand(0.92, 1.38);

    // Spatial layering from research #8, clamped to avoid top-edge clipping on huge shells
    var targetYNorm;
    if (typeof opts.targetY === 'number') {
      targetYNorm = clamp(opts.targetY, 0.16, 0.68);
    } else if (resolved === 'kamuro' || resolved === 'willow' || resolved === 'brocade' || resolved === 'horsetail' || resolved === 'salute' || resolved === 'multibreak') {
      targetYNorm = rand(0.22, 0.34); // high layer, cleanly framed
    } else if (resolved === 'ring' || resolved === 'doublering' || resolved === 'saturn' || resolved === 'crossette' || resolved === 'fish' || resolved === 'strobe') {
      targetYNorm = rand(0.30, 0.54); // upper-mid layer
    } else if (resolved === 'heart' || resolved === 'star' || resolved === 'smiley') {
      targetYNorm = rand(0.26, 0.38);
    } else if (resolved === 'dahlia' || resolved === 'chrysanthemum') {
      targetYNorm = rand(0.24, 0.40);
    } else {
      targetYNorm = rand(0.22, 0.44);
    }
    if (size > 1.15 && (resolved === 'kamuro' || resolved === 'brocade' || resolved === 'dahlia' || resolved === 'salute' || resolved === 'chrysanthemum' || resolved === 'willow')) {
      targetYNorm = Math.max(targetYNorm, Math.min(0.38, 0.24 + (size - 1.0) * 0.08));
    }

    var h1 = resolveHue(opts.hue);
    var h2 = pickPistilHue(h1);
    if (resolved === 'kamuro' && opts.hue === undefined) h1 = H_KAMURO;
    else if (resolved === 'willow' && opts.hue === undefined) h1 = H_KAMURO;
    else if (resolved === 'brocade' && opts.hue === undefined) h1 = H_BROCADE;
    else if (resolved === 'smiley' && opts.hue === undefined) h1 = H_YELLOW;
    else if (resolved === 'salute') h1 = H_WHITE;

    var startX = clamp(xNorm * vw + rand(-24, 24), 60, vw - 60);
    var targetY = targetYNorm * VH;
    var dy = VH * 1.01 - targetY;

    var effG = GRAVITY * 1.25;
    var launchSpd = solveLaunchSpeed(dy, effG, 0.62) * 1.14;
    var vy0 = -launchSpd;
    var vx0 = (xNorm * vw - startX) * 0.65 + rand(-25, 25);
    var fuse = clamp(solveApexTime(launchSpd, effG, 0.62) * 0.96, 0.65, 1.55);

    var idx = rCount++;
    rX[idx] = startX;
    rY[idx] = VH * 1.01;
    rVX[idx] = vx0;
    rVY[idx] = vy0;
    rAge[idx] = 0;
    rFuse[idx] = fuse;
    rTargetY[idx] = targetY;
    rSize[idx] = size;
    var hasWhistle = (resolved === 'spiral' || resolved === 'crossette' || resolved === 'fish' || Math.random() < 0.22);
    rWobble[idx] = hasWhistle ? rand(1.0, 2.2) : 0;
    rPhase[idx] = rand(0, 6.28);
    rSparkAcc[idx] = 0;
    rHue[idx] = h1;
    rHue2[idx] = h2;
    rKind[idx] = 0;
    rType[idx] = resolved;
    rText[idx] = '';

    horizonGlowX = xNorm;
    horizonGlowHue = H_AMBER;
    horizonGlowAlpha = Math.max(horizonGlowAlpha, 0.22);

    emit('launch', { x: xNorm, type: resolved });
    if (hasWhistle) {
      emit('whistle', { x: xNorm, duration: fuse * 0.90 });
    }
  }

  // ---------------------------------------------------------------------------
  // Text-Shaped Burst (samples offscreen glyph pixels, max ~560 pts)
  // ---------------------------------------------------------------------------
  function spawnTextBurst(str, cx, cy, hueOverride) {
    if (!glyphCtx) return;
    var text = (typeof str === 'string' && str.trim()) ? str.trim().slice(0, 24) : '2027';

    var lines = [text];
    if (text.length > 9 && text.indexOf(' ') !== -1) {
      var words = text.split(/\s+/);
      if (words.length >= 2) {
        var mid = Math.ceil(words.length / 2);
        var l1 = words.slice(0, mid).join(' ');
        var l2 = words.slice(mid).join(' ');
        if (l1.length && l2.length) lines = [l1, l2];
      }
    }

    var gw = 640;
    var gh = lines.length > 1 ? 260 : 180;
    glyphCanvas.width = gw;
    glyphCanvas.height = gh;
    glyphCtx.clearRect(0, 0, gw, gh);
    glyphCtx.fillStyle = '#ffffff';
    glyphCtx.textAlign = 'center';
    glyphCtx.textBaseline = 'middle';

    var fontSize = lines.length > 1 ? 82 : (text.length <= 5 ? 128 : 90);
    var maxLineW = gw * 0.88;
    var fontStack = '"Segoe UI","Noto Sans Thai","Sarabun",Arial,sans-serif';
    glyphCtx.font = 'bold ' + fontSize + 'px ' + fontStack;
    for (var tries = 0; tries < 6; tries++) {
      var widest = 0;
      for (var li = 0; li < lines.length; li++) {
        var mw = glyphCtx.measureText(lines[li]).width;
        if (mw > widest) widest = mw;
      }
      if (widest <= maxLineW || fontSize <= 34) break;
      fontSize = Math.floor(fontSize * (maxLineW / widest) * 0.96);
      glyphCtx.font = 'bold ' + fontSize + 'px ' + fontStack;
    }

    if (lines.length === 1) {
      glyphCtx.fillText(lines[0], gw * 0.5, gh * 0.52);
    } else {
      glyphCtx.fillText(lines[0], gw * 0.5, gh * 0.30);
      glyphCtx.fillText(lines[1], gw * 0.5, gh * 0.72);
    }

    var img = glyphCtx.getImageData(0, 0, gw, gh).data;
    var targetPts = Math.min(580, Math.round(currentBudget() * 0.18));
    var step = lines.length > 1 ? 5 : 4;
    var pts = [];

    for (var attempt = 0; attempt < 6; attempt++) {
      pts.length = 0;
      for (var py = 0; py < gh; py += step) {
        for (var px = 0; px < gw; px += step) {
          if (img[(py * gw + px) * 4 + 3] > 140) {
            pts.push([px - gw * 0.5, py - gh * 0.5]);
          }
        }
      }
      if (pts.length <= targetPts || step >= 11) break;
      step++;
    }

    var xNorm = clamp(cx / vw, 0, 1);
    var yNorm = clamp(cy / VH, 0, 1);
    var h1 = (hueOverride !== undefined) ? resolveHue(hueOverride) : H_BROCADE;
    emit('burst', { x: xNorm, y: yNorm, type: 'text', size: 1.55 });
    spawnFlash(cx, cy, 320, 0.38, 0.42, h1);
    spawnSmoke(cx, cy, 180, 4.5, 0.10);

    // Research #7: width ~0.65-0.75*W, drag60=0.915 (K_SHAPE), low gravity 0.24
    var fitScale = Math.min((vw * 0.72) / gw, 1.55);
    var k = K_SHAPE;
    var dotSize = lines.length > 1 ? 6.6 : 7.8;

    for (var i = 0; i < pts.length; i++) {
      var ox = pts[i][0] * fitScale;
      var oy = pts[i][1] * fitScale;
      var tx = cx + ox * 0.18;
      var ty = cy + oy * 0.18;
      var pvx = ox * 0.82 * k + rand(-10, 10);
      var pvy = oy * 0.82 * k + rand(-10, 10);
      var hue = (Math.random() < 0.20) ? H_WHITE : h1;
      var fl = F_HOLD | (Math.random() < 0.25 ? F_GLITTER : 0) | F_EMBER_KEEP;
      spawnParticle(tx, ty, pvx, pvy, rand(2.6, 3.35), k, 0.22, dotSize + rand(-0.6, 1.2), 0.12, hue, H_AMBER, fl);
    }
  }

  function launchText(str) {
    var clean = (typeof str === 'string' && str.trim()) ? str.trim().slice(0, 24) : '2027';
    var cx = vw * 0.5;
    var cy = VH * 0.33;
    if (rCount < MAX_ROCKETS) {
      var dyT = VH * 1.01 - cy;
      var effGT = GRAVITY * 1.25;
      var spdT = solveLaunchSpeed(dyT, effGT, 0.62) * 1.35;
      var idx = rCount++;
      rX[idx] = cx;
      rY[idx] = VH * 1.01;
      rVX[idx] = 0;
      rVY[idx] = -spdT;
      rAge[idx] = 0;
      rFuse[idx] = 1.15;
      rTargetY[idx] = cy;
      rSize[idx] = 1.5;
      rWobble[idx] = 0;
      rPhase[idx] = 0;
      rSparkAcc[idx] = 0;
      rHue[idx] = H_BROCADE;
      rHue2[idx] = H_WHITE;
      rKind[idx] = 2;
      rType[idx] = 'text2027';
      rText[idx] = clean;
      emit('launch', { x: 0.5, type: 'text2027' });
    } else {
      spawnTextBurst(clean, cx, cy, H_BROCADE);
    }
  }

  // ---------------------------------------------------------------------------
  // Finale Choreography (~25s: Act 7 Build -> Starmine -> Kamuro Curtain -> Breath -> Salute!)
  // ---------------------------------------------------------------------------
  function clearFinaleActions() {
    for (var i = 0; i < MAX_DELAYED; i++) {
      if (dActive[i] && dTag[i] === 1) dActive[i] = 0;
    }
  }

  function queueFinaleLaunch(delay, type, x, size, hue, targetY) {
    scheduleAction(delay, 1, x, targetY !== undefined ? targetY : -1, type, size || 1.0, hue !== undefined ? hue : 255, 255, 0, 1);
  }

  function runFinale() {
    clearFinaleActions();
    finaleActive = true;
    finaleEndTime = simTime + 25.5;

    var i, t;

    // 0.0 - 7.5s: Rapid Build (immediate opening mines + V-fans, red/gold/cyan/white rising tempo)
    queueFinaleLaunch(0.0, 'mine', 0.18, 1.25, H_BROCADE);
    queueFinaleLaunch(0.0, 'mine', 0.50, 1.35, H_WHITE);
    queueFinaleLaunch(0.0, 'mine', 0.82, 1.25, H_BROCADE);
    queueFinaleLaunch(0.05, 'salute', 0.25, 1.3, H_WHITE, 0.26);
    queueFinaleLaunch(0.05, 'salute', 0.75, 1.3, H_WHITE, 0.26);
    queueFinaleLaunch(0.18, 'fan', 0.5, 1.2, H_BROCADE);
    t = 0.8;
    var buildColors = [H_RED, H_BROCADE, H_CYAN, H_WHITE];
    for (i = 0; i < 12; i++) {
      var bx = (i % 2 === 0) ? rand(0.16, 0.34) : rand(0.66, 0.84);
      var bc = buildColors[i % buildColors.length];
      var bt = (i % 3 === 0) ? 'chrysanthemum' : (i % 3 === 1 ? 'multibreak' : 'dahlia');
      queueFinaleLaunch(t, bt, bx, rand(1.1, 1.4), bc, rand(0.18, 0.34));
      if (i % 3 === 0) queueFinaleLaunch(t + 0.06, 'mine', 1 - bx, 1.15, bc);
      t += Math.max(0.32, 0.62 - i * 0.025);
    }

    // 7.5 - 16.0s: Japanese Starmine Rapid-Fire + Niagara Horizon Shimmer
    queueFinaleLaunch(7.6, 'niagara', 0.5, 1.3, H_CHAMPAGNE, 0.48);
    queueFinaleLaunch(7.7, 'fan', 0.5, 1.25, H_KAMURO);
    t = 8.0;
    for (i = 0; i < 20; i++) {
      var sx = 0.12 + (i % 7) * 0.125 + rand(-0.02, 0.02);
      var st = pick(['brocade', 'crackle', 'strobe', 'chrysanthemum', 'willow']);
      queueFinaleLaunch(t, st, clamp(sx, 0.10, 0.90), rand(1.1, 1.48), pick([H_KAMURO, H_BROCADE, H_CHAMPAGNE, H_WHITE]), rand(0.16, 0.38));
      if (i % 3 === 0) queueFinaleLaunch(t + 0.05, 'mine', clamp(1 - sx, 0.12, 0.88), 1.25, H_BROCADE);
      t += 0.36;
    }

    // 16.0 - 21.8s: Gold Kamuro/Willow Canopy ("turn night into day!")
    queueFinaleLaunch(16.0, 'kamuro', 0.22, 1.65, H_KAMURO, 0.19);
    queueFinaleLaunch(16.0, 'kamuro', 0.78, 1.65, H_KAMURO, 0.19);
    queueFinaleLaunch(16.3, 'kamuro', 0.50, 1.85, H_KAMURO, 0.16);
    queueFinaleLaunch(17.2, 'mine', 0.15, 1.4, H_WHITE);
    queueFinaleLaunch(17.2, 'mine', 0.38, 1.4, H_KAMURO);
    queueFinaleLaunch(17.2, 'mine', 0.62, 1.4, H_KAMURO);
    queueFinaleLaunch(17.2, 'mine', 0.85, 1.4, H_WHITE);
    t = 17.8;
    for (i = 0; i < 10; i++) {
      queueFinaleLaunch(t, pick(['kamuro', 'brocade', 'crackle', 'willow']), rand(0.16, 0.84), rand(1.3, 1.65), pick([H_KAMURO, H_BROCADE, H_CHAMPAGNE, H_WHITE]), rand(0.14, 0.32));
      t += 0.34;
    }

    // 21.8 - 22.4s: Brief dramatic 0.5s breath -> 22.4-23.6s: Synchronized Ti-Salute dead-stop wall!
    queueFinaleLaunch(22.3, 'salute', 0.16, 1.55, H_WHITE, 0.22);
    queueFinaleLaunch(22.3, 'salute', 0.33, 1.55, H_WHITE, 0.18);
    queueFinaleLaunch(22.3, 'salute', 0.50, 1.85, H_WHITE, 0.15);
    queueFinaleLaunch(22.3, 'salute', 0.67, 1.55, H_WHITE, 0.18);
    queueFinaleLaunch(22.3, 'salute', 0.84, 1.55, H_WHITE, 0.22);
    queueFinaleLaunch(22.65, 'salute', 0.28, 1.65, H_BROCADE, 0.22);
    queueFinaleLaunch(22.65, 'salute', 0.72, 1.65, H_BROCADE, 0.22);
    queueFinaleLaunch(22.95, 'salute', 0.50, 1.95, H_WHITE, 0.20);
    scheduleAction(25.2, 4, 0, 0, '', 0, 0, 0, 0, 1);
  }

  // ---------------------------------------------------------------------------
  // 12-Minute Pro Show Choreographer (research #8 exact act structure!)
  // ---------------------------------------------------------------------------
  function getActAt(sec) {
    if (sec < 45) return 0;   // Opening Salute
    if (sec < 120) return 1;  // Act 1 - Royal Chao Phraya (ICONSIAM)
    if (sec < 195) return 2;  // Act 2 - Geometric Craft (Omagari/Disney)
    if (sec < 210) return 3;  // Breathe 1
    if (sec < 300) return 4;  // Act 3 - Jewel Garden (Sumida/Omagari)
    if (sec < 375) return 5;  // Act 4 - Sky Curtain Niagara (Nagaoka/Sydney)
    if (sec < 450) return 6;  // Act 5 - Rhythm & Crackle (Burj/London)
    if (sec < 465) return 7;  // Breathe 2
    if (sec < 555) return 8;  // Act 6 - Macy's Golden Mile
    if (sec < 630) return 9;  // Act 7 - Build (Pre-Finale)
    if (sec < 695) return 10; // Starmine + Kamuro Curtain
    return 11;                // Climax & Final Salute
  }

  function updateAutoShow(dt) {
    if (!autoOn) return;
    if (finaleActive) {
      if (simTime >= finaleEndTime) finaleActive = false;
      else return;
    }

    showClock += dt;
    if (showClock >= 720) {
      showClock -= 720;
      lastActId = -1;
    }

    autoTimer -= dt;
    if (autoTimer > 0) return;

    var act = getActAt(showClock);
    if (act !== lastActId) {
      lastActId = act;
      showStep = 0;
    }
    var step = showStep++;

    // Intensity 1/2/3 scales shot rate x0.6 / x1.0 / x1.45 (interval = 1/rate)
    var intScale = autoIntensity === 1 ? 1.66 : (autoIntensity === 2 ? 1.0 : 0.69);
    var sz = autoIntensity === 1 ? 0.96 : (autoIntensity === 2 ? 1.15 : 1.32);

    if (act === 0) {
      // Opening Salute: 3-pt comet chase -> 3 Ti salutes + mines -> varied gold/white/silver showcase
      if (step === 0) {
        fireComet(0.22, -14, H_BROCADE, 1.1);
        scheduleAction(0.18, 1, 0.50, 0, 'comet_ang', 1.1, H_WHITE, H_WHITE, 64, 0);
        scheduleAction(0.36, 1, 0.78, 0, 'comet_ang', 1.1, H_BROCADE, H_BROCADE, 78, 0);
        autoTimer = 1.1 * intScale;
      } else if (step === 1) {
        launchRocket('salute', { x: 0.25, size: sz * 1.15, targetY: 0.24 });
        launchRocket('salute', { x: 0.50, size: sz * 1.30, targetY: 0.22 });
        launchRocket('salute', { x: 0.75, size: sz * 1.15, targetY: 0.24 });
        fireMine(0.22, H_BROCADE, 1.1);
        fireMine(0.78, H_BROCADE, 1.1);
        autoTimer = 2.4 * intScale;
      } else {
        var openTypes = ['peony', 'ring', 'chrysanthemum', 'crossette', 'heart', 'strobe', 'willow', 'star', 'brocade', 'doublering'];
        var ot = openTypes[step % openTypes.length];
        var ox = pick([0.22, 0.30]);
        launchRocket(ot, { x: ox, size: sz, hue: pick([H_KAMURO, H_WHITE, H_SILVER]) });
        if (autoIntensity >= 2) {
          launchRocket(ot === 'willow' ? 'brocade' : ot, { x: 1 - ox, size: sz, hue: pick([H_KAMURO, H_WHITE, H_BROCADE]) });
        }
        autoTimer = rand(1.35, 1.85) * intScale;
      }

    } else if (act === 1) {
      // Royal Chao Phraya (ICONSIAM): gold / royal blue / cyan swept river arcs + rich accent shapes
      var a1Hues = [H_KAMURO, H_BLUE, H_CYAN];
      if (step % 5 === 0) {
        fireSweepMines(H_BROCADE, H_BLUE, 1.0, step % 10 === 0);
        autoTimer = 1.65 * intScale;
      } else if (step % 5 === 2) {
        launchRocket(pick(['palm', 'saturn', 'spiral', 'doublering']), { x: 0.50, size: sz * 1.22, hue: pick([H_KAMURO, H_CYAN]), targetY: 0.26 });
        autoTimer = 1.95 * intScale;
      } else if (step % 5 === 4) {
        launchRocket(pick(['crossette', 'strobe', 'willow', 'ring']), { x: pick([0.32, 0.68]), size: sz * 1.12, hue: pick(a1Hues), targetY: 0.30 });
        if (autoIntensity >= 2) launchRocket('peony', { x: 0.50, size: sz * 0.95, hue: H_BROCADE, targetY: 0.38 });
        autoTimer = 1.65 * intScale;
      } else {
        var p1x = step % 2 === 0 ? 0.25 : 0.30;
        var hA1 = pick(a1Hues);
        launchRocket(pick(['peony', 'chrysanthemum']), { x: p1x, size: sz * 1.12, hue: hA1 });
        if (autoIntensity >= 2) launchRocket(pick(['peony', 'chrysanthemum']), { x: 1 - p1x, size: sz * 1.12, hue: hA1 });
        autoTimer = rand(1.35, 1.9) * intScale;
      }

    } else if (act === 2) {
      // Geometric Craft (Omagari/Disney): ruby red + silver; crisp rings, doublering, saturn, crossette, spiral
      var a2Type = pick(['ring', 'doublering', 'saturn', 'crossette', 'spiral']);
      var a2Hue = (step % 3 === 0) ? H_SILVER : H_RED;
      if (step % 3 === 0) {
        launchRocket(a2Type, { x: 0.5, size: sz * 1.28, hue: a2Hue, targetY: 0.28 });
        autoTimer = 2.3 * intScale;
      } else {
        launchRocket(a2Type, { x: 0.26, size: sz * 1.02, hue: H_RED, targetY: 0.38 });
        if (autoIntensity >= 2) launchRocket(a2Type, { x: 0.74, size: sz * 1.02, hue: H_SILVER, targetY: 0.38 });
        autoTimer = 1.95 * intScale;
      }

    } else if (act === 3) {
      // Breathe 1: 1-2 slow giant weeping willows + drifting embers
      launchRocket('willow', { x: step % 2 === 0 ? 0.38 : 0.62, size: sz * 1.38, hue: H_KAMURO, targetY: 0.22 });
      autoTimer = rand(2.3, 3.1) * intScale;

    } else if (act === 4) {
      // Jewel Garden (Sumida/Omagari): emerald / magenta / purple + gold slow strobes + fish + timerain
      var a4Hues = [H_GREEN, H_MAGENTA, H_VIOLET];
      var a4H = a4Hues[step % a4Hues.length];
      if (step % 5 === 0) {
        launchRocket('timerain', { x: pick([0.28, 0.5, 0.72]), size: sz * 1.18, hue: H_KAMURO, targetY: 0.32 });
        autoTimer = 1.8 * intScale;
      } else if (step % 4 === 1) {
        launchRocket('fish', { x: rand(0.24, 0.76), size: sz, hue: H_SILVER, targetY: 0.44 });
        launchRocket('strobe', { x: 0.5, size: sz * 1.12, hue: H_BROCADE, targetY: 0.26 });
        autoTimer = 1.9 * intScale;
      } else {
        launchRocket('chrysanthemum', { x: rand(0.20, 0.80), size: sz * 1.18, hue: a4H, targetY: 0.24 });
        autoTimer = rand(1.2, 1.7) * intScale;
      }

    } else if (act === 5) {
      // Sky Curtain (Nagaoka/Sydney): continuous horizontal Niagara + sparse high kamuro & peach/gold dahlias
      if (step % 7 === 0) {
        startNiagara(0.14, 0.86, 0.46, 5.2, H_CHAMPAGNE);
      }
      if (step % 3 === 0) {
        launchRocket('kamuro', { x: pick([0.26, 0.50, 0.74]), size: sz * 1.32, hue: H_KAMURO, targetY: 0.19 });
      } else {
        launchRocket('dahlia', { x: rand(0.22, 0.78), size: sz * 1.15, hue: pick([H_CORAL, H_BROCADE]), targetY: 0.22 });
      }
      autoTimer = rand(1.75, 2.35) * intScale;

    } else if (act === 6) {
      // Rhythm & Crackle (Burj/London): cyan/white/orange chases, crossette & dragon-egg crackle + whistles
      var a6H = pick([H_CYAN, H_WHITE, H_ORANGE]);
      if (step % 4 === 0) {
        fireFan(0.5, a6H, sz, true, 'V');
        autoTimer = 1.5 * intScale;
      } else if (step % 2 === 0) {
        launchRocket('crossette', { x: 0.22, size: sz * 1.08, hue: H_CYAN, targetY: 0.34 });
        launchRocket('crackle', { x: 0.78, size: sz * 1.08, hue: H_WHITE, targetY: 0.30 });
        autoTimer = 1.25 * intScale;
      } else {
        launchRocket('crackle', { x: rand(0.28, 0.72), size: sz * 1.12, hue: H_ORANGE, targetY: 0.28 });
        autoTimer = 1.05 * intScale;
      }

    } else if (act === 7) {
      // Breathe 2: single slow heart/star/text2027 + quiet silver strobe
      if (step === 0) {
        launchText('2027');
        autoTimer = 3.8 * intScale;
      } else {
        launchRocket(step % 2 === 1 ? 'heart' : 'star', { x: 0.5, size: sz * 1.22, hue: step % 2 === 1 ? H_CRIMSON_PK : H_YELLOW, targetY: 0.28 });
        launchRocket('strobe', { x: pick([0.22, 0.78]), size: sz * 0.9, hue: H_SILVER, targetY: 0.38 });
        autoTimer = 3.0 * intScale;
      }

    } else if (act === 8) {
      // Macy's Golden Mile: gold/amber/champagne brocade crown + willow wall across 5 positions + multibreaks
      var gmX = [0.16, 0.33, 0.50, 0.67, 0.84];
      var pos = gmX[step % 5];
      var gmH = pick([H_KAMURO, H_BROCADE, H_AMBER, H_CHAMPAGNE]);
      if (step % 4 === 0) {
        launchRocket('multibreak', { x: 0.50, size: sz * 1.32, hue: H_BROCADE, targetY: 0.20 });
        autoTimer = 2.0 * intScale;
      } else {
        launchRocket(step % 2 === 0 ? 'brocade' : 'willow', { x: pos, size: sz * 1.25, hue: gmH, targetY: 0.21 });
        if (autoIntensity >= 2) {
          launchRocket('brocade', { x: 1 - pos, size: sz * 1.1, hue: H_KAMURO, targetY: 0.25 });
        }
        autoTimer = rand(1.3, 1.75) * intScale;
      }

    } else if (act === 9) {
      // Act 7 Build (Pre-Finale): rising tempo 1.2s -> 0.55s across 75s!
      var buildProg = clamp((showClock - 555) / 75, 0, 1);
      var interval = 1.20 - buildProg * 0.65;
      var bH = pick([H_RED, H_BROCADE, H_CYAN, H_WHITE]);
      if (step % 4 === 0) {
        fireFan(0.5, bH, sz, false, 'V');
      } else {
        var bbx = rand(0.16, 0.34);
        launchRocket('chrysanthemum', { x: bbx, size: sz * 1.12, hue: bH, targetY: 0.22 });
        if (autoIntensity >= 2) launchRocket('chrysanthemum', { x: 1 - bbx, size: sz * 1.12, hue: bH, targetY: 0.22 });
        if (step % 2 === 0) fireMine(rand(0.18, 0.82), bH, 1.1);
      }
      autoTimer = interval * intScale;

    } else if (act === 10) {
      // Japanese Starmine + Kamuro Curtain ("turn night into day!")
      var stCount = autoIntensity === 1 ? 1 : (autoIntensity === 2 ? 2 : 3);
      for (var c = 0; c < stCount; c++) {
        launchRocket(pick(['kamuro', 'brocade', 'crackle', 'willow']), {
          x: rand(0.12, 0.88),
          size: sz * rand(1.05, 1.42),
          hue: pick([H_KAMURO, H_BROCADE, H_CHAMPAGNE, H_WHITE]),
          targetY: rand(0.16, 0.34)
        });
      }
      if (step % 2 === 0) fireMine(rand(0.14, 0.86), H_BROCADE, 1.15);
      if (step % 5 === 0) fireComet(rand(0.16, 0.84), rand(-20, 20), H_WHITE, 1.0);
      autoTimer = 0.56 * intScale;

    } else {
      // Climax & Final Salute: 0.5s silence/breath -> synchronized white/gold Ti-salutes!
      if (step === 0) {
        autoTimer = 0.6;
      } else if (step <= 2) {
        var xs = [0.18, 0.34, 0.50, 0.66, 0.82];
        for (var k = 0; k < xs.length; k++) {
          launchRocket('salute', { x: xs[k], size: sz * (k === 2 ? 1.55 : 1.3), hue: step === 1 ? H_WHITE : H_BROCADE, targetY: 0.20 + Math.abs(k - 2) * 0.03 });
        }
        autoTimer = 0.75;
      } else {
        autoTimer = 4.0; // leave embers falling before clean loop to Opening!
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Simulation Step
  // ---------------------------------------------------------------------------
  function stepDelayed() {
    for (var i = 0; i < MAX_DELAYED; i++) {
      if (dActive[i] && simTime >= dTime[i]) {
        dActive[i] = 0;
        var kind = dKind[i];
        if (kind === 1) {
          var t = dType[i];
          if (t === 'comet_ang') {
            fireComet(dX[i], dFlags[i] - 64, dHue[i] === 255 ? undefined : dHue[i], dSize[i]);
          } else {
            launchRocket(t, {
              x: dX[i],
              size: dSize[i],
              hue: dHue[i] === 255 ? undefined : dHue[i],
              targetY: dY[i] >= 0 ? dY[i] : undefined
            });
          }
        } else if (kind === 2) {
          triggerBurst(dType[i], dX[i], dY[i], dSize[i], dHue[i], dHue2[i], true);
        } else if (kind === 5) {
          fireMine(dX[i], dHue[i] === 255 ? undefined : dHue[i], dSize[i]);
        } else if (kind === 4) {
          finaleActive = false;
        }
      }
    }
  }

  function stepRockets(dt) {
    var i = 0;
    while (i < rCount) {
      rAge[i] += dt;
      var dragF = Math.exp(-0.62 * dt);
      rVX[i] *= dragF;
      rVY[i] *= dragF;
      rVY[i] += GRAVITY * 1.25 * dt;

      var wobX = rWobble[i] > 0 ? Math.sin(rAge[i] * 26 + rPhase[i]) * rWobble[i] * 38 : 0;
      rX[i] += (rVX[i] + wind * 0.25 + wobX) * dt;
      rY[i] += rVY[i] * dt;

      rSparkAcc[i] += dt;
      var sparkInterval = rKind[i] === 1 ? 0.015 : 0.022;
      while (rSparkAcc[i] >= sparkInterval) {
        rSparkAcc[i] -= sparkInterval;
        spawnParticle(
          rX[i] + rand(-2.5, 2.5),
          rY[i] + 4,
          rand(-26, 26) - rVX[i] * 0.08,
          rand(25, 95),
          rand(0.24, 0.56),
          2.6,
          0.35,
          rKind[i] === 1 ? rand(4.8, 7.0) : rand(3.2, 4.8),
          0.38,
          rKind[i] === 1 ? rHue[i] : H_AMBER,
          H_EMBER,
          F_SPARK | (rKind[i] === 1 ? F_GLITTER : 0)
        );
      }

      var shouldBurst = (rAge[i] >= rFuse[i]) || (rKind[i] !== 1 && rY[i] <= rTargetY[i]) || (rVY[i] > -12);
      if (shouldBurst) {
        var bx = rX[i], by = rY[i];
        var bt = rType[i], bs = rSize[i], bh1 = rHue[i], bh2 = rHue2[i], bk = rKind[i], btxt = rText[i];

        var last = --rCount;
        if (i < last) {
          rX[i] = rX[last]; rY[i] = rY[last]; rVX[i] = rVX[last]; rVY[i] = rVY[last];
          rAge[i] = rAge[last]; rFuse[i] = rFuse[last]; rTargetY[i] = rTargetY[last];
          rSize[i] = rSize[last]; rWobble[i] = rWobble[last]; rPhase[i] = rPhase[last];
          rSparkAcc[i] = rSparkAcc[last]; rHue[i] = rHue[last]; rHue2[i] = rHue2[last];
          rKind[i] = rKind[last]; rType[i] = rType[last]; rText[i] = rText[last];
        }

        if (bk === 2) {
          spawnTextBurst(btxt, clamp(bx, vw * 0.25, vw * 0.75), clamp(by, VH * 0.22, VH * 0.48), bh1);
        } else if (bk === 1) {
          spawnFlash(bx, by, 98 * bs, 0.20, 0.36, bh1);
          emit('burst', { x: clamp(bx / vw, 0, 1), y: clamp(by / VH, 0, 1), type: 'comet', size: bs * 0.65 });
          var cn = Math.round(18 * bs * densityScale());
          for (var c = 0; c < cn; c++) {
            var ca = rand(0, 6.28318);
            var csp = rand(95, 220) * bs;
            spawnParticle(bx, by, Math.cos(ca) * csp, Math.sin(ca) * csp, rand(0.55, 1.05), K_PEONY, 0.50, rand(4.0, 6.0) * bs, 0.38, bh1, H_WHITE, F_GLITTER);
          }
        } else {
          triggerBurst(bt, bx, by, bs, bh1, bh2, false);
        }
        continue;
      }
      i++;
    }
  }

  function stepParticles(dt) {
    var i = 0;
    while (i < pCount) {
      pAge[i] += dt;
      var age = pAge[i];
      var life = pLife[i];
      var fl = pFlags[i];

      // Crossette mid-flight +/-90 deg 4-way split (0.55-0.90s)
      if ((fl & F_CROSSETTE) !== 0 && age >= life * 0.48) {
        var cx = pX[i], cy = pY[i], ch = pHue[i], ch2 = pHue2[i];
        var cvx = pVX[i] * 0.22, cvy = pVY[i] * 0.22;
        pFlags[i] = fl & ~F_CROSSETTE;
        pAge[i] = life;
        spawnFlash(cx, cy, 48, 0.16, 0.40, ch);
        if (simTime >= nextCrossetteSplitEmit) {
          nextCrossetteSplitEmit = simTime + 0.55;
          emit('burst', { x: clamp(cx / vw, 0, 1), y: clamp(cy / VH, 0, 1), type: 'crossette_split', size: 0.52 });
        }
        addCrackleEvent(cx / vw, 4);
        var baseA = rand(0, 1.5708);
        for (var s = 0; s < 4; s++) {
          var sa = baseA + s * 1.5708 + rand(-0.07, 0.07);
          var ssp = rand(180, 240);
          spawnParticle(cx, cy, cvx + Math.cos(sa) * ssp, cvy + Math.sin(sa) * ssp, rand(1.1, 1.7), K_CROSSETTE, 0.65, rand(4.8, 6.8), 0.78, ch2 < NUM_HUES ? ch2 : ch, H_WHITE, F_SPARK | F_EMBER_KEEP);
        }
        continue;
      }

      if (age >= life || pY[i] > VH + 120) {
        if ((fl & (F_CRACKLE | F_DRAGON_EGG)) !== 0) {
          var px = pX[i], py = pY[i], ph = pHue[i];
          var isEgg = (fl & F_DRAGON_EGG) !== 0;
          if (pCount < MAX_PARTICLES - 6) {
            var pops = isEgg ? 4 : 3;
            for (var k = 0; k < pops; k++) {
              var ka = rand(0, 6.28318);
              var ksp = rand(isEgg ? 90 : 55, isEgg ? 185 : 140);
              spawnParticle(px, py, Math.cos(ka) * ksp, Math.sin(ka) * ksp, isEgg ? rand(0.16, 0.30) : rand(0.10, 0.22), 3.4, 0.38, rand(isEgg ? 6.0 : 4.5, isEgg ? 9.2 : 7.0), 0.0, k === 0 ? H_WHITE : (Math.random() < 0.5 ? H_CHAMPAGNE : ph), 255, F_GLOW_BIG);
            }
          }
          addCrackleEvent(px / vw, isEgg ? 3 : 2);
        }

        var last = --pCount;
        if (i < last) {
          pX[i] = pX[last]; pY[i] = pY[last]; pTX[i] = pTX[last]; pTY[i] = pTY[last];
          pVX[i] = pVX[last]; pVY[i] = pVY[last]; pAge[i] = pAge[last]; pLife[i] = pLife[last];
          pDrag[i] = pDrag[last]; pGrav[i] = pGrav[last]; pSize[i] = pSize[last]; pTail[i] = pTail[last];
          pHue[i] = pHue[last]; pHue2[i] = pHue2[last]; pFlags[i] = pFlags[last]; pPhase[i] = pPhase[last];
        }
        continue;
      }

      // Fast accurate exponential drag approximation (<=0.2% error for x<=0.27)
      var dxDrag = pDrag[i] * dt;
      var d = dxDrag < 0.28 ? (1 - dxDrag + 0.5 * dxDrag * dxDrag) : Math.exp(-dxDrag);
      pVX[i] *= d;
      pVY[i] *= d;
      pVY[i] += GRAVITY * pGrav[i] * dt;

      // Farfalle / fish erratic sinusoidal darting force
      if ((fl & F_FISH) !== 0) {
        var wig = Math.sin(age * 22 + pPhase[i]) * 260;
        var spLen = Math.sqrt(pVX[i] * pVX[i] + pVY[i] * pVY[i]) || 1;
        pVX[i] += (-pVY[i] / spLen) * wig * dt;
        pVY[i] += (pVX[i] / spLen) * wig * dt;
      }

      var xPrev = pX[i], yPrev = pY[i];
      pX[i] += (pVX[i] + wind * ((fl & F_HOLD) ? 0.30 : 0.72)) * dt;
      pY[i] += pVY[i] * dt;

      var tail = pTail[i];
      if (tail > 0) {
        var txK = (22 - tail * 16.5) * dt;
        var follow = txK < 0.45 ? txK : (1 - Math.exp(-txK));
        if (follow < 0.05) follow = 0.05;
        else if (follow > 0.85) follow = 0.85;
        pTX[i] += (xPrev - pTX[i]) * follow;
        pTY[i] += (yPrev - pTY[i]) * follow;
      }

      // Subtle falling glitter/charcoal dust for heavy trails & timerain
      if ((fl & (F_SPARK | F_TIMERAIN)) !== 0 && pCount < MAX_PARTICLES - 120) {
        var sparkRate = (fl & F_TIMERAIN) ? 6.0 : (budgetRatio < 0.7 ? 2.0 : 3.8);
        if (Math.random() < dt * sparkRate) {
          spawnParticle(pX[i], pY[i], pVX[i] * 0.12 + rand(-16, 16), pVY[i] * 0.10 + rand(0, 22), rand(0.18, 0.42), 3.0, 0.35, rand(2.6, 3.9), 0.0, (fl & F_TIMERAIN) ? H_SILVER : H_AMBER, H_EMBER, 0);
        }
      }

      i++;
    }
  }

  function stepFlashesAndSmoke(dt) {
    var i = 0;
    while (i < fCount) {
      fAge[i] += dt;
      if (fAge[i] >= fLife[i]) {
        var flast = --fCount;
        if (i < flast) {
          fX[i] = fX[flast]; fY[i] = fY[flast]; fRadius[i] = fRadius[flast];
          fAge[i] = fAge[flast]; fLife[i] = fLife[flast]; fAlpha[i] = fAlpha[flast]; fHue[i] = fHue[flast];
        }
        continue;
      }
      i++;
    }

    i = 0;
    while (i < sCount) {
      sAge[i] += dt;
      if (sAge[i] >= sLife[i]) {
        var slast = --sCount;
        if (i < slast) {
          sX[i] = sX[slast]; sY[i] = sY[slast]; sVX[i] = sVX[slast]; sVY[i] = sVY[slast];
          sRadius[i] = sRadius[slast]; sAge[i] = sAge[slast]; sLife[i] = sLife[slast]; sAlpha[i] = sAlpha[slast];
        }
        continue;
      }
      sX[i] += (sVX[i] + wind * 0.5) * dt;
      sY[i] += sVY[i] * dt;
      sRadius[i] += dt * 16;
      i++;
    }

    if (horizonGlowAlpha > 0) {
      horizonGlowAlpha -= dt * 1.45;
      if (horizonGlowAlpha < 0) horizonGlowAlpha = 0;
    }
  }

  // ---------------------------------------------------------------------------
  // Render Pipeline (zero per-frame allocations)
  // ---------------------------------------------------------------------------
  function renderFrame(dt) {
    var crowded = clamp((pCount - 1200) / 3600, 0, 1);
    var baseFade = 0.165 + crowded * 0.065;
    var fadeAlpha = 1 - Math.pow(1 - baseFade, dt * 60);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,' + fadeAlpha.toFixed(3) + ')';
    ctx.fillRect(0, 0, backingW, backingH);

    if (sCount > 0 && smokeSprite) {
      for (var si = 0; si < sCount; si++) {
        var sp = sAge[si] / sLife[si];
        var sa = sAlpha[si] * Math.sin(sp * Math.PI);
        if (sa < 0.008) continue;
        var sr = sRadius[si] * toPx;
        ctx.globalAlpha = sa;
        ctx.drawImage(smokeSprite, sX[si] * toPx - sr, sY[si] * toPx - sr, sr * 2, sr * 2);
      }
    }

    ctx.globalCompositeOperation = 'lighter';

    if (horizonGlowAlpha > 0.01) {
      var hr = 240 * toPx;
      ctx.globalAlpha = horizonGlowAlpha * 0.52;
      ctx.drawImage(flashSprites[horizonGlowHue], horizonGlowX * backingW - hr, backingH - hr * 0.72, hr * 2, hr * 1.44);
    }

    for (var fi = 0; fi < fCount; fi++) {
      var fp = fAge[fi] / fLife[fi];
      var fa = fAlpha[fi] * (1 - fp) * (1 - fp);
      if (fa < 0.01) continue;
      var fr = fRadius[fi] * (0.65 + fp * 0.6) * toPx;
      ctx.globalAlpha = fa;
      ctx.drawImage(flashSprites[fHue[fi]], fX[fi] * toPx - fr, fY[fi] * toPx - fr, fr * 2, fr * 2);
    }

    // Batched continuous glowing trail arcs (1 stroke call per active hue!)
    for (var h = 0; h < NUM_HUES; h++) hueBatchLen[h] = 0;
    for (var pi = 0; pi < pCount; pi++) {
      if (pTail[pi] <= 0.05) continue;
      var prog = pAge[pi] / pLife[pi];
      if (prog > 0.92) continue;
      var hueIdx = pHue[pi];
      var fl = pFlags[pi];
      if ((fl & F_COLOR_CHG) !== 0 && prog > 0.44 && pHue2[pi] < NUM_HUES) {
        hueIdx = pHue2[pi];
      } else if (prog > 0.72 && (fl & F_EMBER_KEEP) !== 0) {
        hueIdx = H_EMBER;
      }
      var bLen = hueBatchLen[hueIdx];
      if (bLen < HUE_MAX_BATCH) {
        hueBatch[hueIdx][bLen] = pi;
        hueBatchLen[hueIdx] = bLen + 1;
      }
    }

    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.0, 2.35 * toPx);
    ctx.globalAlpha = 0.76;
    for (h = 0; h < NUM_HUES; h++) {
      var len = hueBatchLen[h];
      if (len === 0) continue;
      var arr = hueBatch[h];
      ctx.strokeStyle = strokeStyles[h];
      ctx.beginPath();
      for (var bi = 0; bi < len; bi++) {
        var idx = arr[bi];
        var dx = pX[idx] - pTX[idx];
        var dy = pY[idx] - pTY[idx];
        if (dx * dx + dy * dy < 1.2) continue;
        ctx.moveTo(pTX[idx] * toPx, pTY[idx] * toPx);
        ctx.lineTo(pX[idx] * toPx, pY[idx] * toPx);
      }
      ctx.stroke();
    }

    // Glow heads: fast batched 3-ring additive halos on weak CPUs, radial sprites otherwise
    if (fastGlowMode) {
      for (h = 0; h < NUM_HUES; h++) {
        brightBatchLen[h] = 0;
        dimBatchLen[h] = 0;
      }
      coreLen = 0;

      for (pi = 0; pi < pCount; pi++) {
        var fp2 = pAge[pi] / pLife[pi];
        var fpf = pFlags[pi];

        var falpha;
        if (fp2 < 0.08) falpha = 0.75 + (fp2 / 0.08) * 0.25;
        else if (fp2 < 0.66) falpha = 1.0 - (fp2 - 0.08) * 0.24;
        else falpha = Math.max(0, 1.0 - (fp2 - 0.66) / 0.34) * 0.86;

        if ((fpf & F_SLOW_STROBE) !== 0 && fp2 > 0.14) {
          var fsw = Math.sin(pAge[pi] * 14.5 + pPhase[pi]);
          if (fsw < 0.28) continue;
          falpha = Math.min(1, falpha * 1.28);
        } else if ((fpf & F_GLITTER) !== 0 && fp2 > 0.12) {
          var fgw = Math.sin(pAge[pi] * 58 + pPhase[pi]);
          if (fgw < 0.05) continue;
          if (fgw > 0.65) falpha = Math.min(1, falpha * 1.22);
        } else if (fp2 > 0.60) {
          falpha *= 0.70 + 0.30 * Math.sin(pAge[pi] * 30 + pPhase[pi]);
        }
        if (falpha < 0.06) continue;

        var fHueIdx = pHue[pi];
        if ((fpf & F_COLOR_CHG) !== 0 && fp2 > 0.44 && pHue2[pi] < NUM_HUES) {
          fHueIdx = pHue2[pi];
        } else if (fp2 > 0.74 && (fpf & F_EMBER_KEEP) !== 0) {
          fHueIdx = H_EMBER;
        }

        var fSz = (fpf & F_GLOW_BIG) ? 1.38 : 1.0;
        var fRad = pSize[pi] * fSz * (1.0 - fp2 * 0.32) * toPx;
        if (fRad < 1.3) fRad = 1.3;

        scrX[pi] = pX[pi] * toPx;
        scrY[pi] = pY[pi] * toPx;
        scrR[pi] = fRad;

        if (falpha >= 0.44) {
          var bl = brightBatchLen[fHueIdx];
          if (bl < HUE_MAX_BATCH) {
            brightBatch[fHueIdx][bl] = pi;
            brightBatchLen[fHueIdx] = bl + 1;
          }
          if (fp2 < 0.22 || (fpf & F_GLOW_BIG) !== 0 || fRad >= 4.2) {
            coreIdx[coreLen++] = pi;
          }
        } else {
          var dl = dimBatchLen[fHueIdx];
          if (dl < HUE_MAX_BATCH) {
            dimBatch[fHueIdx][dl] = pi;
            dimBatchLen[fHueIdx] = dl + 1;
          }
        }
      }

      // Layer 1 & 2: soft outer halo + saturated mid body (1 fill() each per hue!)
      var TWO_PI = 6.283185;
      for (h = 0; h < NUM_HUES; h++) {
        var bCountH = brightBatchLen[h];
        if (bCountH > 0) {
          var bArr = brightBatch[h];
          ctx.fillStyle = fillStyles[h];

          ctx.globalAlpha = 0.22;
          ctx.beginPath();
          for (bi = 0; bi < bCountH; bi++) {
            idx = bArr[bi];
            var bx1 = scrX[idx], by1 = scrY[idx], br1 = scrR[idx] * 1.18;
            ctx.moveTo(bx1 + br1, by1);
            ctx.arc(bx1, by1, br1, 0, TWO_PI);
          }
          ctx.fill();

          ctx.globalAlpha = 0.68;
          ctx.beginPath();
          for (bi = 0; bi < bCountH; bi++) {
            idx = bArr[bi];
            var bx2 = scrX[idx], by2 = scrY[idx], br2 = scrR[idx] * 0.56;
            ctx.moveTo(bx2 + br2, by2);
            ctx.arc(bx2, by2, br2, 0, TWO_PI);
          }
          ctx.fill();
        }

        var dCountH = dimBatchLen[h];
        if (dCountH > 0) {
          var dArr = dimBatch[h];
          ctx.fillStyle = fillStyles[h];
          ctx.globalAlpha = 0.26;
          ctx.beginPath();
          for (bi = 0; bi < dCountH; bi++) {
            idx = dArr[bi];
            var dx1 = scrX[idx], dy1 = scrY[idx], dr1 = scrR[idx] * 0.72;
            ctx.moveTo(dx1 + dr1, dy1);
            ctx.arc(dx1, dy1, dr1, 0, TWO_PI);
          }
          ctx.fill();
        }
      }

      // Layer 3: single batched white-hot core pass across all bright stars!
      if (coreLen > 0) {
        ctx.fillStyle = coreHex;
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        for (bi = 0; bi < coreLen; bi++) {
          idx = coreIdx[bi];
          var cx1 = scrX[idx], cy1 = scrY[idx], cr1 = scrR[idx] * 0.26;
          if (cr1 < 1.0) cr1 = 1.0;
          ctx.moveTo(cx1 + cr1, cy1);
          ctx.arc(cx1, cy1, cr1, 0, TWO_PI);
        }
        ctx.fill();
      }
    } else {
      for (pi = 0; pi < pCount; pi++) {
        var p = pAge[pi] / pLife[pi];
        var pf = pFlags[pi];

        var alpha;
        if (p < 0.08) alpha = 0.75 + (p / 0.08) * 0.25;
        else if (p < 0.66) alpha = 1.0 - (p - 0.08) * 0.24;
        else alpha = Math.max(0, 1.0 - (p - 0.66) / 0.34) * 0.86;

        // Distinct Slow Strobe (1.5-3.0 Hz, ~40% duty) vs Fast Glitter (6-14 Hz)
        if ((pf & F_SLOW_STROBE) !== 0 && p > 0.14) {
          var sw = Math.sin(pAge[pi] * 14.5 + pPhase[pi]); // ~2.3 Hz
          if (sw < 0.28) continue; // crisp ON/OFF pulse (~40% duty)
          alpha = Math.min(1, alpha * 1.28);
        } else if ((pf & F_GLITTER) !== 0 && p > 0.12) {
          var gw = Math.sin(pAge[pi] * 58 + pPhase[pi]); // ~9.2 Hz
          if (gw < 0.05) continue;
          if (gw > 0.65) alpha = Math.min(1, alpha * 1.22);
        } else if (p > 0.60) {
          alpha *= 0.70 + 0.30 * Math.sin(pAge[pi] * 30 + pPhase[pi]);
        }
        if (alpha < 0.04) continue;

        var drawHue = pHue[pi];
        if ((pf & F_COLOR_CHG) !== 0 && p > 0.44 && pHue2[pi] < NUM_HUES) {
          drawHue = pHue2[pi];
        } else if (p > 0.74 && (pf & F_EMBER_KEEP) !== 0) {
          drawHue = H_EMBER;
        }

        var sizeFactor = (pf & F_GLOW_BIG) ? 1.38 : 1.0;
        var rad = pSize[pi] * sizeFactor * (1.0 - p * 0.32) * toPx;
        if (rad < 1.2) rad = 1.2;

        var sx = pX[pi] * toPx;
        var sy = pY[pi] * toPx;
        ctx.globalAlpha = alpha;
        ctx.drawImage(glowSprites[drawHue], sx - rad, sy - rad, rad * 2, rad * 2);

        if (p < 0.15 || ((pf & F_GLOW_BIG) !== 0 && p < 0.55)) {
          var cr = rad * 0.52;
          ctx.globalAlpha = alpha * (p < 0.15 ? 0.85 : 0.46);
          ctx.drawImage(coreSprite, sx - cr, sy - cr, cr * 2, cr * 2);
        }
      }
    }

    // Ascending rockets & comets
    for (var ri = 0; ri < rCount; ri++) {
      var rx = rX[ri] * toPx;
      var ry = rY[ri] * toPx;
      var rr = (rKind[ri] === 1 ? 14 : 9.5) * toPx;
      ctx.globalAlpha = 0.95;
      ctx.drawImage(glowSprites[rKind[ri] === 1 ? rHue[ri] : H_BROCADE], rx - rr, ry - rr, rr * 2, rr * 2);
      var rcr = rr * 0.52;
      ctx.globalAlpha = 1;
      ctx.drawImage(coreSprite, rx - rcr, ry - rcr, rcr * 2, rcr * 2);
    }

    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------------------
  // Adaptive Quality Controller ('auto' only)
  // ---------------------------------------------------------------------------
  function updateAdaptiveQuality(rawDt) {
    if (isHidden || rawDt > 0.25) return;

    // Fast starting-tier probe in first ~1.5s: switch weak TVs immediately
    // into zero-drawImage-overhead batched 3-ring additive halo mode!
    if (qualityMode === 'auto' && !probeDone) {
      probeTime += rawDt;
      probeFrames++;
      if (rawDt > 0.032) probeSlow++;
      if (probeSlow >= 3 || (probeTime >= 1.2 && probeFrames / probeTime < 50)) {
        fastGlowMode = true;
        probeDone = true;
        budgetRatio = Math.min(budgetRatio, 0.50);
        if (adaptiveScale > 0.75) {
          adaptiveScale = 0.75;
          applyCanvasSize(true);
        }
      } else if (probeTime >= 2.0) {
        probeDone = true;
      }
    }

    fpsAccumTime += rawDt;
    fpsAccumFrames++;
    if (fpsAccumTime >= 1.0) {
      var measFps = fpsAccumFrames / fpsAccumTime;
      fpsSmoothed = fpsSmoothed * 0.40 + measFps * 0.60;
      fpsAccumTime = 0;
      fpsAccumFrames = 0;

      if (qualityMode === 'auto') {
        if (fpsSmoothed < 50) {
          goodWindows = 0;
          if (!fastGlowMode) {
            fastGlowMode = true;
            budgetRatio = Math.min(budgetRatio, 0.55);
          } else if (budgetRatio > 0.20) {
            budgetRatio = Math.max(0.20, budgetRatio - 0.14);
          }
          if (fpsSmoothed < 45 && adaptiveScale > 0.50) {
            adaptiveScale = Math.max(0.50, Math.round((adaptiveScale - 0.10) * 100) / 100);
            applyCanvasSize(true);
          }
        } else if (fpsSmoothed > 57) {
          goodWindows++;
          if (goodWindows >= 2) {
            goodWindows = 0;
            if (budgetRatio < (fastGlowMode ? 0.85 : 1.0)) {
              budgetRatio = Math.min(fastGlowMode ? 0.85 : 1.0, budgetRatio + 0.10);
            }
            if (adaptiveScale < 1.0) {
              adaptiveScale = Math.min(1.0, Math.round((adaptiveScale + 0.05) * 100) / 100);
              applyCanvasSize(true);
            }
          }
        } else {
          goodWindows = 0;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Main Loop
  // ---------------------------------------------------------------------------
  function tick(now) {
    if (!initialized) return;
    rafId = root.requestAnimationFrame(tick);

    if (isHidden) return;
    if (!lastTime) {
      lastTime = now;
      return;
    }

    var rawDt = (now - lastTime) * 0.001;
    lastTime = now;
    if (rawDt <= 0) return;

    updateAdaptiveQuality(rawDt);

    var dt = rawDt > 0.05 ? 0.05 : rawDt;
    simTime += dt;

    windTimer -= dt;
    if (windTimer <= 0) {
      windTarget = WIND_BASE * rand(-1.3, 1.3);
      windTimer = rand(4, 9);
    }
    wind += (windTarget - wind) * dt * 0.25;

    crkCount = 0;
    stepDelayed();
    updateAutoShow(dt);
    stepNiagara(dt);
    stepRockets(dt);
    stepParticles(dt);
    stepFlashesAndSmoke(dt);

    if (crkCount > 0) {
      nextCrackleEmit = simTime + (finaleActive ? 0.28 : 0.45);
      for (var ci = 0; ci < crkCount; ci++) {
        emit('crackle', { x: crkX[ci], count: Math.min(28, crkN[ci]) });
      }
    }

    renderFrame(dt);
  }

  // ---------------------------------------------------------------------------
  // Public API: window.FW
  // ---------------------------------------------------------------------------
  var FW = {
    TYPES: TYPES.slice(),

    init: function (targetCanvas, opts) {
      if (!targetCanvas || !targetCanvas.getContext) return false;
      canvas = targetCanvas;
      ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
      if (!ctx) return false;

      opts = opts || {};
      var q = typeof opts.quality === 'string' ? opts.quality.toLowerCase() : 'auto';
      if (q === '4k' || q === '1080' || q === '720' || q === 'auto') qualityMode = q;
      else qualityMode = 'auto';

      if (!glowSprites) buildSprites();
      adaptiveScale = 1.0;
      budgetRatio = 1.0;
      fastGlowMode = false;
      probeFrames = 0;
      probeTime = 0;
      probeSlow = 0;
      probeDone = false;
      applyCanvasSize(false);

      if (!resizeBound && root.addEventListener) {
        root.addEventListener('resize', handleResize, false);
        resizeBound = true;
      }
      if (!visBound && typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('visibilitychange', handleVisibility, false);
        visBound = true;
      }

      if (!initialized) {
        initialized = true;
        lastTime = 0;
        isHidden = !!(typeof document !== 'undefined' && document.hidden);
        if (root.requestAnimationFrame) rafId = root.requestAnimationFrame(tick);
      }
      return true;
    },

    launch: function (type, opts) {
      if (!initialized) return;
      launchRocket(type, opts);
    },

    text: function (str) {
      if (!initialized) return;
      launchText(str);
    },

    finale: function () {
      if (!initialized) return;
      runFinale();
    },

    setAuto: function (on, intensity) {
      autoOn = !!on;
      if (typeof intensity === 'number' && !isNaN(intensity)) {
        autoIntensity = intensity <= 1 ? 1 : (intensity >= 3 ? 3 : 2);
      }
      if (autoOn) {
        autoTimer = Math.min(autoTimer, 0.25);
      }
    },

    isAuto: function () {
      return autoOn;
    },

    clear: function () {
      pCount = 0;
      rCount = 0;
      fCount = 0;
      sCount = 0;
      nCount = 0;
      crkCount = 0;
      nextCrackleEmit = 0;
      nextCrossetteSplitEmit = 0;
      horizonGlowAlpha = 0;
      finaleActive = false;
      for (var i = 0; i < MAX_DELAYED; i++) dActive[i] = 0;
      if (autoOn) autoTimer = 1.2;
      if (ctx) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, backingW, backingH);
      }
    },

    stats: function () {
      return {
        fps: Math.round(fpsSmoothed * 10) / 10,
        particles: pCount + rCount,
        scale: adaptiveScale,
        w: backingW,
        h: backingH
      };
    },

    on: function (event, fn) {
      if (typeof event !== 'string' || typeof fn !== 'function') return;
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(fn);
      return function () {
        var list = listeners[event];
        if (!list) return;
        for (var i = list.length - 1; i >= 0; i--) {
          if (list[i] === fn) list.splice(i, 1);
        }
      };
    }
  };

  root.FW = FW;
})(typeof window !== 'undefined' ? window : this);
