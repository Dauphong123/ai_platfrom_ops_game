(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var ctx = null;
  var masterGain = null;
  var ambientState = {
    enabled: false,
    mode: 'normal', // 'normal' | 'incident'
    nodes: [],
    gainNode: null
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

  function tone(freq, duration, type, gainVal, delay) {
    if (!isEnabled()) return;
    var c = ensureRunningContext();
    if (!c || !masterGain) return;
    var now = c.currentTime + (delay || 0);
    var dur = duration || 0.08;
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainVal || 0.06), now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.025);
  }

  function stopAmbientNodes() {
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
      var ambGain = c.createGain();
      var filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(ambientState.mode === 'incident' ? 320 : 420, c.currentTime);

      ambGain.gain.setValueAtTime(0.0001, c.currentTime);
      var targetGain = ambientState.mode === 'incident' ? 0.045 : 0.032;
      ambGain.gain.setTargetAtTime(targetGain, c.currentTime, 0.35);

      filter.connect(ambGain);
      ambGain.connect(masterGain);

      var nodes = [filter, ambGain];

      if (ambientState.mode === 'incident') {
        var subOsc = c.createOscillator();
        subOsc.type = 'sawtooth';
        subOsc.frequency.setValueAtTime(73.42, c.currentTime); // D2 subtle tension

        var pulseOsc = c.createOscillator();
        pulseOsc.type = 'triangle';
        pulseOsc.frequency.setValueAtTime(110.0, c.currentTime); // A2

        var lfo = c.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(1.2, c.currentTime); // gentle 1.2 Hz war-room pulse
        var lfoGain = c.createGain();
        lfoGain.gain.setValueAtTime(140, c.currentTime);

        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        subOsc.connect(filter);
        pulseOsc.connect(filter);

        subOsc.start();
        pulseOsc.start();
        lfo.start();
        nodes.push(subOsc, pulseOsc, lfo, lfoGain);
      } else {
        var padA = c.createOscillator();
        padA.type = 'sine';
        padA.frequency.setValueAtTime(110.0, c.currentTime); // A2 warm studio drone

        var padB = c.createOscillator();
        padB.type = 'triangle';
        padB.frequency.setValueAtTime(164.81, c.currentTime); // E3 fifth

        var lfoNormal = c.createOscillator();
        lfoNormal.type = 'sine';
        lfoNormal.frequency.setValueAtTime(0.18, c.currentTime);
        var lfoNormalGain = c.createGain();
        lfoNormalGain.gain.setValueAtTime(60, c.currentTime);

        lfoNormal.connect(lfoNormalGain);
        lfoNormalGain.connect(filter.frequency);
        padA.connect(filter);
        padB.connect(filter);

        padA.start();
        padB.start();
        lfoNormal.start();
        nodes.push(padA, padB, lfoNormal, lfoNormalGain);
      }

      ambientState.gainNode = ambGain;
      ambientState.nodes = nodes;
    } catch (e) {
      ambientState.nodes = [];
      ambientState.gainNode = null;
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
    var changed = ambientState.mode !== nextMode;
    ambientState.mode = nextMode;
    if (changed && ambientState.enabled && isEnabled()) {
      startAmbientNodes();
    }
    return ambientState.mode;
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
      ambientMode: ambientState.mode
    };
  }

  var Sound = {
    click: function () {
      tone(540, 0.045, 'triangle', 0.035, 0);
    },
    slackPing: function () {
      tone(660, 0.075, 'sine', 0.045, 0);
      tone(880, 0.11, 'sine', 0.04, 0.065);
    },
    terminalKey: function () {
      tone(340, 0.03, 'square', 0.018, 0);
    },
    alarm: function () {
      tone(440, 0.12, 'sawtooth', 0.038, 0);
      tone(311.13, 0.14, 'sawtooth', 0.038, 0.14);
    },
    pager: function () {
      tone(880, 0.08, 'square', 0.03, 0);
      tone(880, 0.08, 'square', 0.03, 0.12);
    },
    pass: function () {
      tone(523.25, 0.09, 'triangle', 0.055, 0);
      tone(659.25, 0.13, 'triangle', 0.055, 0.07);
    },
    fail: function () {
      tone(190, 0.12, 'sawtooth', 0.04, 0);
      tone(145, 0.16, 'sawtooth', 0.035, 0.09);
    },
    checkpoint: function () {
      tone(523.25, 0.09, 'triangle', 0.05, 0);
      tone(659.25, 0.09, 'triangle', 0.05, 0.08);
      tone(783.99, 0.11, 'triangle', 0.055, 0.16);
      tone(1046.5, 0.22, 'sine', 0.06, 0.24);
    },
    rankUp: function () {
      tone(523.25, 0.11, 'triangle', 0.06, 0);
      tone(659.25, 0.11, 'triangle', 0.06, 0.09);
      tone(783.99, 0.14, 'triangle', 0.065, 0.18);
      tone(1046.5, 0.26, 'triangle', 0.07, 0.27);
    },
    setVolume: setVolume,
    setAmbientMode: setAmbientMode,
    setAmbientEnabled: setAmbientEnabled,
    syncWithPrefs: syncWithPrefs,
    getConfig: getConfig
  };

  AIPE.Sound = Sound;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Sound;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
