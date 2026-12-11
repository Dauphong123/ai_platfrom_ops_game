(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var ctx = null;
  var masterGain = null;
  var reverbNode = null;
  var noiseBuffer = null;
  var ambientState = {
    enabled: false,
    mode: 'normal', // 'normal' | 'incident'
    urgency: 0,
    nodes: [],
    gainNode: null,
    timer: null
  };
  var localPrefs = {
    volume: 0.7,
    ambient: false
  };

  function getPrefs() {
    if (AIPE.State && typeof AIPE.State.get === 'function') {
      var st = AIPE.State.get();
      if (st && st.prefs) {
        return {
          sound: st.prefs.sound !== false,
          volume: typeof st.prefs.volume === 'number' ? Math.max(0, Math.min(1, st.prefs.volume)) : localPrefs.volume,
          ambient: typeof st.prefs.ambient === 'boolean' ? st.prefs.ambient : localPrefs.ambient
        };
      }
    }
    return {
      sound: true,
      volume: localPrefs.volume,
      ambient: localPrefs.ambient
    };
  }

  function buildImpulse(c, seconds, decay) {
    var rate = c.sampleRate || 44100;
    var len = Math.max(1, Math.floor(rate * seconds));
    var buf = c.createBuffer(2, len, rate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  function buildNoiseBuffer(c) {
    var rate = c.sampleRate || 44100;
    var len = Math.max(1, rate * 2);
    var buf = c.createBuffer(1, len, rate);
    var nd = buf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      nd[i] = (b0 + b1 + b2 + w * 0.16) * 0.5;
    }
    return buf;
  }

  function getContext() {
    if (typeof window === 'undefined') return null;
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(getPrefs().volume, ctx.currentTime);
      masterGain.connect(ctx.destination);
      if (typeof ctx.createConvolver === 'function') {
        reverbNode = ctx.createConvolver();
        reverbNode.buffer = buildImpulse(ctx, 1.8, 2.8);
        var revGain = ctx.createGain();
        revGain.gain.setValueAtTime(0.28, ctx.currentTime);
        reverbNode.connect(revGain);
        revGain.connect(masterGain);
      }
      noiseBuffer = buildNoiseBuffer(ctx);
      return ctx;
    } catch (e) {
      return null;
    }
  }

  function ensureRunningContext() {
    var c = getContext();
    if (!c) return null;
    if (c.state === 'suspended') {
      try {
        c.resume();
      } catch (e) {
        return null;
      }
    }
    if (masterGain) {
      masterGain.gain.setValueAtTime(getPrefs().volume, c.currentTime);
    }
    return c;
  }

  function isEnabled() {
    var p = getPrefs();
    return p.sound && p.volume > 0;
  }

  function connectWet(node) {
    if (!node || !masterGain) return;
    node.connect(masterGain);
    if (reverbNode) node.connect(reverbNode);
  }

  function fmRhodes(c, dest, freq, startTime, dur, vel, useReverb) {
    var car = c.createOscillator();
    var mod = c.createOscillator();
    var mg = c.createGain();
    var env = c.createGain();
    car.type = 'sine';
    mod.type = 'sine';
    car.frequency.setValueAtTime(freq, startTime);
    mod.frequency.setValueAtTime(freq * 2, startTime);
    mg.gain.setValueAtTime(freq * 0.62, startTime);
    mg.gain.exponentialRampToValueAtTime(1.0, startTime + Math.min(0.35, dur));

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, vel || 0.1), startTime + 0.022);
    env.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    mod.connect(mg);
    mg.connect(car.frequency);
    car.connect(env);
    if (dest) {
      env.connect(dest);
    } else if (useReverb) {
      connectWet(env);
    } else if (masterGain) {
      env.connect(masterGain);
    }
    car.start(startTime);
    mod.start(startTime);
    car.stop(startTime + dur + 0.05);
    mod.stop(startTime + dur + 0.05);
  }

  function stopAmbientNodes() {
    if (ambientState.timer) {
      clearInterval(ambientState.timer);
      ambientState.timer = null;
    }
    var c = ctx;
    if (ambientState.gainNode && c) {
      try {
        ambientState.gainNode.gain.setTargetAtTime(0.0001, c.currentTime, 0.08);
      } catch (e) {
        // ignore
      }
    }
    var oldNodes = ambientState.nodes.slice();
    ambientState.nodes = [];
    ambientState.gainNode = null;
    oldNodes.forEach(function (n) {
      try {
        if (typeof n.stop === 'function') {
          n.stop(c ? c.currentTime + 0.18 : 0);
        } else if (typeof n.disconnect === 'function') {
          n.disconnect();
        }
      } catch (e) {
        // ignore already stopped
      }
    });
  }

  function startAmbientNodes() {
    stopAmbientNodes();
    if (!ambientState.enabled || !isEnabled()) return;
    var c = ensureRunningContext();
    if (!c || !masterGain) return;

    try {
      var now = c.currentTime;
      var bus = c.createGain();
      bus.gain.setValueAtTime(0.0001, now);
      bus.gain.linearRampToValueAtTime(0.24, now + 0.45);

      var lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1850, now);
      bus.connect(lp);
      connectWet(lp);

      var nodes = [bus, lp];

      if (noiseBuffer) {
        var air = c.createBufferSource();
        air.buffer = noiseBuffer;
        air.loop = true;
        var abp = c.createBiquadFilter();
        abp.type = 'bandpass';
        abp.frequency.setValueAtTime(460, now);
        abp.Q.setValueAtTime(0.6, now);
        var ag = c.createGain();
        ag.gain.setValueAtTime(0.032, now);
        air.connect(abp);
        abp.connect(ag);
        ag.connect(bus);
        air.start(now);
        nodes.push(air, abp, ag);
      }

      var cozyProg = [
        { root: 110.00, notes: [220.00, 261.63, 329.63, 392.00, 493.88] },
        { root: 87.31,  notes: [174.61, 220.00, 261.63, 329.63, 392.00] },
        { root: 73.42,  notes: [146.83, 220.00, 261.63, 329.63, 349.23] },
        { root: 82.41,  notes: [164.81, 220.00, 246.94, 293.66, 392.00] }
      ];
      var incProg = [
        { root: 73.42, notes: [146.83, 174.61, 220.00, 261.63] },
        { root: 69.30, notes: [138.59, 174.61, 207.65, 261.63] }
      ];

      var step = 0;
      var tickGroove = function () {
        if (!ambientState.enabled || !isEnabled() || !ctx) {
          stopAmbientNodes();
          return;
        }
        var t = c.currentTime;
        var beat = step % 8;
        var bar = Math.floor(step / 8);
        var isInc = ambientState.mode === 'incident' || ambientState.urgency >= 0.5;
        var isFull = ambientState.urgency >= 0.8;
        var prog = isInc ? incProg : cozyProg;
        var cur = prog[bar % prog.length];
        step++;

        if (beat === 0) {
          cur.notes.forEach(function (f, ni) {
            fmRhodes(c, bus, f, t + ni * 0.025, 2.0, isInc ? 0.068 : 0.1, false);
          });
        }
        if (beat === 0 || beat === 3 || beat === 4 || beat === 6) {
          var b = c.createOscillator();
          var bg = c.createGain();
          b.type = isInc ? 'triangle' : 'sine';
          b.frequency.setValueAtTime(beat === 6 ? cur.root * 1.122 : cur.root, t);
          bg.gain.setValueAtTime(0.0001, t);
          bg.gain.linearRampToValueAtTime(isFull ? 0.24 : 0.2, t + 0.015);
          bg.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
          b.connect(bg);
          bg.connect(bus);
          b.start(t);
          b.stop(t + 0.38);
        }
        if (beat === 0 || (isInc && beat === 1) || (isFull && (beat === 4 || beat === 5)) || (!isFull && beat === 4)) {
          var k = c.createOscillator();
          var kg = c.createGain();
          k.type = 'sine';
          k.frequency.setValueAtTime(isInc ? 95 : 112, t);
          k.frequency.exponentialRampToValueAtTime(42, t + 0.09);
          kg.gain.setValueAtTime(0.0001, t);
          kg.gain.linearRampToValueAtTime(isFull ? 0.22 : 0.16, t + 0.005);
          kg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
          k.connect(kg);
          kg.connect(bus);
          k.start(t);
          k.stop(t + 0.14);
        }
        if (noiseBuffer && (beat === 2 || beat === 6)) {
          var sn = c.createBufferSource();
          sn.buffer = noiseBuffer;
          var sbp = c.createBiquadFilter();
          sbp.type = 'bandpass';
          sbp.frequency.setValueAtTime(1750, t);
          sbp.Q.setValueAtTime(0.8, t);
          var sg = c.createGain();
          sg.gain.setValueAtTime(0.0001, t);
          sg.gain.linearRampToValueAtTime(0.05, t + 0.004);
          sg.gain.exponentialRampToValueAtTime(0.0005, t + 0.085);
          sn.connect(sbp);
          sbp.connect(sg);
          sg.connect(bus);
          sn.start(t);
          sn.stop(t + 0.1);
        }
        if (noiseBuffer && beat % 2 === 1) {
          var ht = c.createBufferSource();
          ht.buffer = noiseBuffer;
          var hhp = c.createBiquadFilter();
          hhp.type = 'highpass';
          hhp.frequency.setValueAtTime(5400, t);
          var hg = c.createGain();
          hg.gain.setValueAtTime(0.0001, t);
          hg.gain.linearRampToValueAtTime(0.022, t + 0.003);
          hg.gain.exponentialRampToValueAtTime(0.0005, t + 0.04);
          ht.connect(hhp);
          hhp.connect(hg);
          hg.connect(bus);
          ht.start(t);
          ht.stop(t + 0.05);
        }
      };

      tickGroove();
      ambientState.timer = setInterval(tickGroove, 260);
      ambientState.gainNode = bus;
      ambientState.nodes = nodes;
    } catch (e) {
      stopAmbientNodes();
    }
  }

  function setVolume(vol) {
    var num = Number(vol);
    if (!isFinite(num)) num = 0.7;
    var clamped = Math.max(0, Math.min(1, Math.round(num * 100) / 100));
    localPrefs.volume = clamped;
    if (AIPE.State && typeof AIPE.State.setPref === 'function') {
      AIPE.State.setPref('volume', clamped);
    }
    if (masterGain && ctx) {
      try {
        masterGain.gain.setTargetAtTime(clamped, ctx.currentTime, 0.03);
      } catch (e) {
        // ignore
      }
    }
    if (clamped === 0) {
      stopAmbientNodes();
    } else if (ambientState.enabled && isEnabled()) {
      startAmbientNodes();
    }
    return clamped;
  }

  function setAmbientMode(mode) {
    var nextMode = mode === 'incident' ? 'incident' : 'normal';
    ambientState.mode = nextMode;
    return ambientState.mode;
  }

  function setUrgency(level) {
    var n = Number(level);
    if (!isFinite(n)) n = 0;
    var clamped = Math.max(0, Math.min(1, n));
    ambientState.urgency = clamped;
    return clamped;
  }

  function setAmbientEnabled(enabled) {
    var next = !!enabled;
    ambientState.enabled = next;
    localPrefs.ambient = next;
    if (AIPE.State && typeof AIPE.State.setPref === 'function') {
      AIPE.State.setPref('ambient', next);
    }
    if (next && isEnabled()) {
      startAmbientNodes();
    } else {
      stopAmbientNodes();
    }
    return next;
  }

  function syncWithPrefs() {
    var p = getPrefs();
    localPrefs.volume = p.volume;
    localPrefs.ambient = p.ambient;
    ambientState.enabled = p.ambient;
    if (masterGain && ctx) {
      try {
        masterGain.gain.setTargetAtTime(p.sound ? p.volume : 0, ctx.currentTime, 0.03);
      } catch (e) {
        // ignore
      }
    }
    if (!p.sound || !p.ambient || p.volume <= 0) {
      stopAmbientNodes();
    }
  }

  function getConfig() {
    var p = getPrefs();
    return {
      sound: p.sound,
      volume: p.volume,
      ambient: ambientState.enabled,
      ambientMode: ambientState.mode,
      urgency: ambientState.urgency
    };
  }

  function keyThock(isHeavy) {
    if (!isEnabled()) return;
    var c = ensureRunningContext();
    if (!c || !masterGain) return;
    var t = c.currentTime;
    var heavy = !!isHeavy;

    if (noiseBuffer) {
      var ns = c.createBufferSource();
      ns.buffer = noiseBuffer;
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((heavy ? 680 : 980) + Math.random() * 190, t);
      bp.Q.setValueAtTime(1.7, t);
      var ng = c.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(heavy ? 0.16 : 0.12, t + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.036);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(masterGain);
      ns.start(t);
      ns.stop(t + 0.045);
    }

    var body = c.createOscillator();
    var bg = c.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime((heavy ? 135 : 185) + Math.random() * 24, t);
    body.frequency.exponentialRampToValueAtTime(82, t + 0.036);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(heavy ? 0.18 : 0.14, t + 0.004);
    bg.gain.exponentialRampToValueAtTime(0.0005, t + 0.048);
    body.connect(bg);
    bg.connect(masterGain);
    body.start(t);
    body.stop(t + 0.055);
  }

  function footstep() {
    if (!isEnabled()) return;
    var c = ensureRunningContext();
    if (!c || !masterGain) return;
    var t = c.currentTime;

    if (noiseBuffer) {
      var fs = c.createBufferSource();
      fs.buffer = noiseBuffer;
      var flp = c.createBiquadFilter();
      flp.type = 'lowpass';
      flp.frequency.setValueAtTime(460 + Math.random() * 110, t);
      var fg = c.createGain();
      fg.gain.setValueAtTime(0.0001, t);
      fg.gain.linearRampToValueAtTime(0.08, t + 0.006);
      fg.gain.exponentialRampToValueAtTime(0.0005, t + 0.065);
      fs.connect(flp);
      flp.connect(fg);
      fg.connect(masterGain);
      fs.start(t);
      fs.stop(t + 0.075);
    }

    var th = c.createOscillator();
    var tg = c.createGain();
    th.type = 'sine';
    th.frequency.setValueAtTime(105 + Math.random() * 18, t);
    th.frequency.exponentialRampToValueAtTime(52, t + 0.055);
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.linearRampToValueAtTime(0.09, t + 0.005);
    tg.gain.exponentialRampToValueAtTime(0.0005, t + 0.065);
    th.connect(tg);
    tg.connect(masterGain);
    th.start(t);
    th.stop(t + 0.075);
  }

  function playSoftAlert(highPitch) {
    if (!isEnabled()) return;
    var c = ensureRunningContext();
    if (!c || !masterGain) return;
    var t = c.currentTime;
    var fStart = highPitch ? 520 : 245;
    var fEnd = highPitch ? 390 : 170;
    [0, 0.17].forEach(function (off) {
      var o = c.createOscillator();
      var lp = c.createBiquadFilter();
      var g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(fStart, t + off);
      o.frequency.exponentialRampToValueAtTime(fEnd, t + off + 0.12);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(highPitch ? 1100 : 640, t + off);
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.linearRampToValueAtTime(0.14, t + off + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + off + 0.16);
      o.connect(lp);
      lp.connect(g);
      connectWet(g);
      o.start(t + off);
      o.stop(t + off + 0.18);
    });
  }

  var Sound = {
    click: function () {
      if (!isEnabled()) return;
      var c = ensureRunningContext();
      if (!c || !masterGain) return;
      var t = c.currentTime;
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(620, t);
      o.frequency.exponentialRampToValueAtTime(420, t + 0.032);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.045);
      o.connect(g);
      connectWet(g);
      o.start(t);
      o.stop(t + 0.055);
    },
    slackPing: function () {
      if (!isEnabled()) return;
      var c = ensureRunningContext();
      if (!c || !masterGain) return;
      var t = c.currentTime;
      [659.25, 880.00].forEach(function (freq, i) {
        fmRhodes(c, null, freq, t + i * 0.065, 0.24, 0.1, true);
      });
    },
    terminalKey: function () {
      keyThock(false);
    },
    keyThock: keyThock,
    footstep: footstep,
    alarm: function () {
      playSoftAlert(false);
    },
    pager: function () {
      playSoftAlert(true);
    },
    pass: function () {
      if (!isEnabled()) return;
      var c = ensureRunningContext();
      if (!c || !masterGain) return;
      var t = c.currentTime;
      [392.00, 493.88, 587.33, 739.99].forEach(function (freq, i) {
        fmRhodes(c, null, freq, t + i * 0.055, 0.45, 0.11, true);
      });
    },
    fail: function () {
      if (!isEnabled()) return;
      var c = ensureRunningContext();
      if (!c || !masterGain) return;
      var t = c.currentTime;
      [220, 165].forEach(function (freq, i) {
        var o = c.createOscillator();
        var lp = c.createBiquadFilter();
        var g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, t + i * 0.09);
        o.frequency.exponentialRampToValueAtTime(freq * 0.82, t + i * 0.09 + 0.12);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(520, t + i * 0.09);
        g.gain.setValueAtTime(0.0001, t + i * 0.09);
        g.gain.linearRampToValueAtTime(0.11, t + i * 0.09 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.09 + 0.15);
        o.connect(lp);
        lp.connect(g);
        connectWet(g);
        o.start(t + i * 0.09);
        o.stop(t + i * 0.09 + 0.17);
      });
    },
    checkpoint: function () {
      if (!isEnabled()) return;
      var c = ensureRunningContext();
      if (!c || !masterGain) return;
      var t = c.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach(function (freq, i) {
        fmRhodes(c, null, freq, t + i * 0.075, 0.42, 0.1, true);
      });
    },
    rankUp: function () {
      if (!isEnabled()) return;
      var c = ensureRunningContext();
      if (!c || !masterGain) return;
      var t = c.currentTime;
      [261.63, 329.63, 392.00, 493.88, 587.33, 783.99].forEach(function (freq, i) {
        fmRhodes(c, null, freq, t + i * 0.07, 0.72, 0.11, true);
      });
    },
    setVolume: setVolume,
    setAmbientMode: setAmbientMode,
    setUrgency: setUrgency,
    setAmbientEnabled: setAmbientEnabled,
    syncWithPrefs: syncWithPrefs,
    getConfig: getConfig
  };

  AIPE.Sound = Sound;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Sound;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
