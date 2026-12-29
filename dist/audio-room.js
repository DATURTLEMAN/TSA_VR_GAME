/**
 * Room audio: a realistic patient monitor, a chaotic hospital hallway, and a tablet
 * setting that switches the hallway sounds off.
 *
 * The app's built-in sound engine (index-*.js, untouched) gives one flat sine beep per
 * heartbeat, a three-beep square alarm, and a single tiny blip every 9-23 s.  This
 * script replaces three methods on the live audio object (window.sim.app.audio):
 *
 *   - update(dt, {state, heartRate, oxygenSaturation, critical}) keeps the app's beat
 *     timing and adds a hallway sound scheduler.  The old distant blip is gone.
 *   - monitorBeep(kind, pan, spo2) is a bedside monitor speaker tone: a clean sine
 *     with a little second and third harmonic, a 4 ms attack, a held body and a short
 *     soft tail, plus a tiny speaker click.  The pitch follows the oxygen saturation
 *     like a pulse oximeter (100 % -> 1000 Hz, 70 % -> 850 Hz); a critical state drops
 *     it lower.  The monitor sits a little to the player's left, as it does in the room.
 *   - alarm(critical) is a two-level monitor alarm: a low-priority pattern (three
 *     720 Hz pulses, every 5.5 s) for a warning and a high-priority pattern (five
 *     960 Hz pulses in a 3 + 2 rhythm, every 2.6 s) for a critical state.
 *
 * Hallway (connected to the engine's master gain, so "Sound" off and the volume
 * setting apply to it too):
 *   - A continuous muffled bed: far-off crowd babble, air handling and a faint murmur.
 *   - Random events every 0.9-3.2 s (a little quicker while a patient is critical),
 *     overlapping and panned across the corridor: muffled voices and urgent shouts,
 *     a gurney rolled past with a squeaky wheel, a heavy door slam, a dropped tray of
 *     instruments, a PA chime with an unintelligible announcement, another room's
 *     monitor alarm, running footsteps, coughing, a crash, an overhead pager and a
 *     wheel squeak.  Every event goes through a wall low-pass filter and a corridor
 *     reverb, so it sounds like it comes from outside the room.
 *   - Setting "Hallway noise" (On/Off, saved with the other settings, default On):
 *     the tablet's Settings tab gets one new row.  Off mutes the whole hallway bus
 *     and stops scheduling; On brings it back.
 *
 * Runtime only: the app bundle and the GLBs are not changed.
 */
(function () {
  'use strict';

  var HALL_KEY = 'hallway';
  var STORE_KEY = 'vr-medical-settings';
  var HALL_LEVEL = 0.8;          // hallway bus gain when switched on
  var WALL_HZ = 1700;            // wall low-pass: the corridor is heard through a door

  var state = {
    installed: false,
    menu: false,
    events: 0,
    lastEvent: null,
    history: [],
    hallwayOn: true,
    beeps: 0,
    alarms: 0,
    test: null,
  };
  window.__audioRoom = state;

  // ---------------------------------------------------------------- helpers
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function int(a, b) { return Math.floor(rnd(a, b + 1)); }

  // One panner (or the bare input when stereo panning is missing) feeding the hallway.
  function panner(a, room, pan) {
    var ctx = a.ctx;
    if (typeof ctx.createStereoPanner === 'function') {
      var p = ctx.createStereoPanner();
      p.pan.value = clamp(pan || 0, -1, 1);
      p.connect(room.pre);
      return p;
    }
    return room.pre;
  }

  function envGain(ctx, peak, attack, hold, decay, at) {
    var g = ctx.createGain();
    var pk = Math.max(0.0002, peak);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(pk, at + attack);
    if (hold > 0) g.gain.setValueAtTime(pk, at + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + decay);
    return g;
  }

  // One enveloped oscillator into `dest` at ctx.currentTime + delay.
  function toneAt(a, dest, o) {
    var ctx = a.ctx, at = ctx.currentTime + (o.delay || 0);
    var attack = o.attack || 0.004, hold = o.hold || 0, decay = o.decay || 0.08;
    var end = at + attack + hold + decay;
    var osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, at);
    if (o.freqEnd != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), end);
    var g = envGain(ctx, o.peak || 0.05, attack, hold, decay, at);
    osc.connect(g);
    var node = g;
    if (o.filter) {
      var f = ctx.createBiquadFilter();
      f.type = o.filter; f.frequency.value = o.filterFreq || 1200; f.Q.value = o.q || 0.7;
      g.connect(f); node = f;
    }
    node.connect(dest);
    osc.start(at); osc.stop(end + 0.06);
  }

  // One enveloped noise burst (the engine's noise buffer, looped) into `dest`.
  function noiseAt(a, dest, o) {
    var ctx = a.ctx, at = ctx.currentTime + (o.delay || 0);
    var attack = o.attack || 0.003, hold = o.hold || 0, decay = o.decay || 0.09;
    var end = at + attack + hold + decay;
    var src = ctx.createBufferSource();
    src.buffer = o.buffer || a.noiseBuffer;
    src.loop = true;
    if (o.rate) src.playbackRate.value = o.rate;
    var f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 900, at);
    f.Q.value = o.q == null ? 1 : o.q;
    if (o.freqEnd != null) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.freqEnd), end);
    var g = envGain(ctx, o.peak || 0.05, attack, hold, decay, at);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(at, Math.random() * 0.7); src.stop(end + 0.06);
  }

  // ---------------------------------------------------------------- hallway graph
  function makeImpulse(ctx, seconds, decay) {
    var len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    var buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch), lp = 0;
      for (var i = 0; i < len; i++) {
        var t = i / ctx.sampleRate;
        lp = lp * 0.72 + (Math.random() * 2 - 1) * 0.28;   // darker tail, like a corridor
        d[i] = lp * Math.exp(-t / decay);
      }
    }
    return buf;
  }

  // Long noise bed with slow syllable-like swells, so the "crowd" does not sound static.
  function makeMurmur(ctx, seconds) {
    var len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0), lp = 0, lp2 = 0, env = 0.5;
    var noise = function () { return Math.random() * 2 - 1; };
    for (var i = 0; i < len; i++) {
      lp = lp * 0.94 + noise() * 0.06;       // low rumble
      lp2 = lp2 * 0.80 + noise() * 0.20;     // voice-band hiss
      env += (Math.random() - 0.5) * 0.004;
      env = clamp(env, 0.15, 0.95);
      var swell = 0.5 + 0.5 * Math.sin(i / ctx.sampleRate * 0.9);   // ~0.14 Hz
      d[i] = (lp * 2.2 + lp2 * 0.55) * env * swell;
    }
    return buf;
  }

  function ensureRoom(a) {
    if (a.__room) return a.__room;
    var ctx = a.ctx;
    if (!ctx || !a.master) return null;
    var room = { level: HALL_LEVEL, t: 1.0, burst: 0, history: state.history };
    room.out = ctx.createGain();
    room.out.gain.value = 0;
    room.out.connect(a.master);
    room.wall = ctx.createBiquadFilter();
    room.wall.type = 'lowpass'; room.wall.frequency.value = WALL_HZ; room.wall.Q.value = 0.5;
    room.wall.connect(room.out);
    room.dry = ctx.createGain(); room.dry.gain.value = 0.85; room.dry.connect(room.wall);
    room.pre = ctx.createGain(); room.pre.gain.value = 1;
    room.pre.connect(room.dry);
    room.wet = ctx.createGain(); room.wet.gain.value = 0.6;
    room.conv = ctx.createConvolver();
    room.conv.buffer = makeImpulse(ctx, 1.1, 0.22);
    room.pre.connect(room.conv); room.conv.connect(room.wet); room.wet.connect(room.wall);

    // Continuous bed: far-off crowd, air handling, a faint low murmur.
    var bed = ctx.createGain(); bed.gain.value = 0.5; bed.connect(room.pre);
    var mBuf = makeMurmur(ctx, 4.0);
    var m1 = ctx.createBufferSource(); m1.buffer = mBuf; m1.loop = true;
    var bp1 = ctx.createBiquadFilter(); bp1.type = 'bandpass'; bp1.frequency.value = 420; bp1.Q.value = 0.55;
    var g1 = ctx.createGain(); g1.gain.value = 0.055;
    m1.connect(bp1); bp1.connect(g1); g1.connect(bed); m1.start();
    var m2 = ctx.createBufferSource(); m2.buffer = mBuf; m2.loop = true; m2.playbackRate.value = 1.37;
    var bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 950; bp2.Q.value = 0.9;
    var g2 = ctx.createGain(); g2.gain.value = 0.022;
    m2.connect(bp2); bp2.connect(g2); g2.connect(bed); m2.start(0, 1.3);
    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    var lfoG = ctx.createGain(); lfoG.gain.value = 0.018;
    lfo.connect(lfoG); lfoG.connect(g1.gain); lfo.start();
    var air = ctx.createBufferSource(); air.buffer = a.noiseBuffer; air.loop = true;
    var airF = ctx.createBiquadFilter(); airF.type = 'lowpass'; airF.frequency.value = 220; airF.Q.value = 0.5;
    var airG = ctx.createGain(); airG.gain.value = 0.05;
    air.connect(airF); airF.connect(airG); airG.connect(bed); air.start();
    var hum = ctx.createOscillator(); hum.type = 'sine'; hum.frequency.value = 110;
    var humG = ctx.createGain(); humG.gain.value = 0.008;
    hum.connect(humG); humG.connect(bed); hum.start();
    room.bed = bed;

    a.__room = room;
    state.room = room;
    applyHallway(a);
    return room;
  }

  function hallwayOn(a) {
    var s = a && a.settings;
    if (!s) return true;
    if (s.values && typeof s.values[HALL_KEY] === 'boolean') return s.values[HALL_KEY];
    if (typeof s.get === 'function') return s.get(HALL_KEY) !== false;
    return true;
  }

  function applyHallway(a) {
    state.hallwayOn = hallwayOn(a);
    var room = a && a.__room;
    if (!room || !a.ctx) return;
    var t = a.ctx.currentTime, g = room.out.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(state.hallwayOn ? room.level : 0, t, 0.08);
  }

  // ---------------------------------------------------------------- voices
  // Muffled speech: syllables of a sawtooth voice through two formant band-passes,
  // pitched and timed at random.  opts: gain, pan, syllables, female, pitch, urgent,
  // rise, delay.
  function voice(a, room, opts) {
    opts = opts || {};
    var ctx = a.ctx;
    var t = ctx.currentTime + (opts.delay || 0.02);
    var n = opts.syllables || int(2, 5);
    var female = opts.female != null ? opts.female : Math.random() < 0.45;
    var base = opts.pitch || (female ? rnd(190, 255) : rnd(92, 140));
    var level = opts.gain || rnd(0.035, 0.06);
    var dest = panner(a, room, opts.pan != null ? opts.pan : rnd(-0.7, 0.7));
    var stress = opts.urgent ? 1.16 : (opts.rise ? 1.1 : 1);
    for (var i = 0; i < n; i++) {
      var dur = opts.urgent ? rnd(0.14, 0.24) : rnd(0.09, 0.2);
      var f0 = base * rnd(0.9, 1.22) * stress;
      var f1 = f0 * rnd(0.82, 0.98);
      var osc = ctx.createOscillator(); osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.linearRampToValueAtTime(f1, t + dur);
      var b1 = ctx.createBiquadFilter(); b1.type = 'bandpass'; b1.frequency.value = rnd(380, 780); b1.Q.value = rnd(3.5, 6);
      var b2 = ctx.createBiquadFilter(); b2.type = 'bandpass'; b2.frequency.value = rnd(1000, 2250); b2.Q.value = rnd(5, 9);
      var g2 = ctx.createGain(); g2.gain.value = rnd(0.3, 0.6);
      var env = ctx.createGain();
      var pk = Math.max(0.0003, level * rnd(0.7, 1.0));
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(pk, t + 0.022);
      env.gain.setValueAtTime(pk, t + dur * 0.55);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(b1); b1.connect(env);
      osc.connect(b2); b2.connect(g2); g2.connect(env);
      env.connect(dest);
      osc.start(t); osc.stop(t + dur + 0.03);
      t += dur + rnd(0.025, 0.11) * (opts.urgent ? 0.45 : 1);
    }
    return t - ctx.currentTime;
  }

  // ---------------------------------------------------------------- hallway events
  function evVoice(a, room, pan) {
    var n = int(2, 5);
    var dur = voice(a, room, { pan: pan * 0.85, gain: rnd(0.04, 0.062), syllables: n });
    return Math.max(0.8, dur);
  }

  function evShout(a, room, pan) {
    voice(a, room, { pan: pan * 0.85, gain: rnd(0.07, 0.1), syllables: int(1, 2), urgent: true, rise: true });
    if (Math.random() < 0.45) voice(a, room, { pan: -pan * 0.6, gain: rnd(0.04, 0.06), syllables: int(2, 3), delay: rnd(0.45, 0.8) });
    return 1.3;
  }

  function evGurney(a, room, pan) {
    var ctx = a.ctx, dur = rnd(2.0, 3.0), t0 = ctx.currentTime + 0.02;
    var dir = Math.random() < 0.5 ? 1 : -1;
    var p = panner(a, room, pan);
    if (typeof p.pan.setValueAtTime === 'function') {
      p.pan.setValueAtTime(-0.85 * dir, t0);
      p.pan.linearRampToValueAtTime(0.85 * dir, t0 + dur);
    }
    var src = ctx.createBufferSource(); src.buffer = a.noiseBuffer; src.loop = true; src.playbackRate.value = rnd(0.6, 0.85);
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = rnd(360, 480); lp.Q.value = 0.8;
    var flut = ctx.createGain(); flut.gain.value = 0.72;
    var lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = rnd(8, 13);
    var lfoG = ctx.createGain(); lfoG.gain.value = 0.28;
    lfo.connect(lfoG); lfoG.connect(flut.gain);
    var env = ctx.createGain();
    var at = t0;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(0.075, at + 0.4);
    env.gain.setValueAtTime(0.075, at + dur - 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(lp); lp.connect(flut); flut.connect(env); env.connect(p);
    src.start(at); src.stop(at + dur + 0.05);
    lfo.start(at); lfo.stop(at + dur + 0.05);
    // a squeaky wheel and two bumps over the frame
    for (var k = 0; k < 2; k++) {
      var sq = ctx.createOscillator(); sq.type = 'sawtooth'; sq.frequency.value = rnd(620, 900);
      var wob = ctx.createOscillator(); wob.frequency.value = rnd(2.2, 3.6);
      var wobG = ctx.createGain(); wobG.gain.value = rnd(40, 80);
      wob.connect(wobG); wobG.connect(sq.frequency);
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 7;
      var sg = ctx.createGain(); sg.gain.value = 0.013;
      sq.connect(bp); bp.connect(sg); sg.connect(p);
      var st = t0 + rnd(0.3, dur - 0.7);
      sq.start(st); sq.stop(st + 0.5); wob.start(st); wob.stop(st + 0.5);
    }
    toneAt(a, p, { type: 'sine', freq: 88, freqEnd: 54, peak: 0.035, attack: 0.01, decay: 0.12, delay: rnd(0.4, 1.1) });
    toneAt(a, p, { type: 'sine', freq: 82, freqEnd: 50, peak: 0.03, attack: 0.01, decay: 0.12, delay: rnd(1.2, dur - 0.4) });
    return dur;
  }

  function evDoor(a, room, pan) {
    var p = panner(a, room, pan);
    noiseAt(a, p, { type: 'lowpass', freq: 900, freqEnd: 170, q: 0.7, peak: 0.11, attack: 0.004, decay: 0.17, delay: 0.02 });
    toneAt(a, p, { type: 'sine', freq: 98, freqEnd: 42, peak: 0.13, attack: 0.004, decay: 0.24, delay: 0.02 });
    noiseAt(a, p, { type: 'bandpass', freq: 2300, q: 1.6, peak: 0.03, attack: 0.002, decay: 0.06, delay: 0.05 });
    toneAt(a, p, { type: 'triangle', freq: 360, freqEnd: 180, peak: 0.045, attack: 0.002, decay: 0.14, delay: 0.03 });
    if (Math.random() < 0.5) {
      voice(a, room, { pan: pan * 0.8, gain: rnd(0.035, 0.055), syllables: int(2, 4), delay: rnd(0.35, 0.7) });
    }
    return 1.3;
  }

  function evTray(a, room, pan) {
    var p = panner(a, room, pan);
    var hits = int(2, 4), t = 0.02;
    for (var h = 0; h < hits; h++) {
      var partials = int(3, 5);
      for (var k = 0; k < partials; k++) {
        toneAt(a, p, { type: 'sine', freq: rnd(1300, 4300), peak: rnd(0.012, 0.032), attack: 0.001, decay: rnd(0.05, 0.22), delay: t + rnd(0, 0.01) });
      }
      noiseAt(a, p, { type: 'highpass', freq: 2200, q: 0.8, peak: 0.032, attack: 0.001, decay: 0.04, delay: t });
      t += rnd(0.05, 0.12);
    }
    return 0.9;
  }

  function evPa(a, room, pan) {
    var p = panner(a, room, pan * 0.5);
    [659.25, 523.25, 392].forEach(function (f, i) {
      toneAt(a, p, { type: 'sine', freq: f, peak: 0.05, attack: 0.01, decay: 0.5, delay: 0.02 + i * 0.32 });
    });
    voice(a, room, { delay: 1.15, pan: pan * 0.5, gain: rnd(0.03, 0.048), female: Math.random() < 0.6, syllables: int(5, 10) });
    return 2.6;
  }

  function evOtherAlarm(a, room, pan) {
    var p = panner(a, room, pan);
    var n = int(2, 5), f = rnd(880, 1060), gap = rnd(0.11, 0.2);
    for (var i = 0; i < n; i++) {
      toneAt(a, p, { type: 'sine', freq: f, peak: 0.034, attack: 0.004, hold: 0.045, decay: 0.05, delay: 0.02 + i * gap });
      toneAt(a, p, { type: 'sine', freq: f * 2, peak: 0.006, attack: 0.004, hold: 0.04, decay: 0.04, delay: 0.02 + i * gap });
    }
    return n * gap + 0.4;
  }

  function evRun(a, room, pan) {
    var p = panner(a, room, pan);
    var n = int(6, 10), gap = rnd(0.15, 0.2), t = 0.02;
    for (var i = 0; i < n; i++) {
      toneAt(a, p, { type: 'sine', freq: rnd(85, 112), freqEnd: 54, peak: rnd(0.04, 0.06), attack: 0.004, decay: 0.07, delay: t });
      noiseAt(a, p, { type: 'lowpass', freq: rnd(300, 480), q: 0.8, peak: 0.035, attack: 0.003, decay: 0.05, delay: t });
      t += gap * rnd(0.85, 1.15);
    }
    return t + 0.3;
  }

  function evCough(a, room, pan) {
    var p = panner(a, room, pan);
    var n = int(2, 3), t = 0.02;
    for (var i = 0; i < n; i++) {
      noiseAt(a, p, { type: 'bandpass', freq: rnd(600, 1100), freqEnd: 420, q: 1.3, peak: 0.07, attack: 0.012, hold: 0.03, decay: 0.12, delay: t });
      toneAt(a, p, { type: 'sawtooth', freq: rnd(118, 160), freqEnd: 88, peak: 0.022, attack: 0.01, decay: 0.1, delay: t, filter: 'lowpass', filterFreq: 480 });
      t += rnd(0.28, 0.42);
    }
    return t + 0.3;
  }

  function evCrash(a, room, pan) {
    var p = panner(a, room, pan);
    noiseAt(a, p, { type: 'lowpass', freq: 650, freqEnd: 150, q: 0.7, peak: 0.12, attack: 0.004, decay: 0.3, delay: 0.02 });
    toneAt(a, p, { type: 'sine', freq: 92, freqEnd: 38, peak: 0.13, attack: 0.004, decay: 0.34, delay: 0.02 });
    for (var k = 0; k < 5; k++) {
      toneAt(a, p, { type: 'sine', freq: rnd(520, 1900), peak: rnd(0.02, 0.04), attack: 0.002, decay: rnd(0.1, 0.3), delay: 0.04 + rnd(0, 0.25) });
    }
    for (var j = 0; j < 6; j++) {
      noiseAt(a, p, { type: 'bandpass', freq: rnd(1400, 3200), q: 2, peak: rnd(0.01, 0.025), attack: 0.001, decay: 0.04, delay: 0.07 + rnd(0, 0.45) });
    }
    return 1.0;
  }

  function evPager(a, room, pan) {
    var p = panner(a, room, pan * 0.4);
    var notes = [784, 659, 523];
    for (var r = 0; r < 2; r++) {
      for (var i = 0; i < 3; i++) {
        toneAt(a, p, {
          type: 'square', freq: notes[i], peak: 0.02, attack: 0.004, hold: 0.07, decay: 0.12,
          delay: 0.02 + r * 1.15 + i * 0.17, filter: 'lowpass', filterFreq: 1500,
        });
      }
    }
    return 2.4;
  }

  function evSqueak(a, room, pan) {
    var ctx = a.ctx, dur = rnd(0.4, 0.9), t0 = ctx.currentTime + 0.02;
    var p = panner(a, room, pan);
    var sq = ctx.createOscillator(); sq.type = 'sawtooth'; sq.frequency.value = rnd(1500, 2100);
    var wob = ctx.createOscillator(); wob.frequency.value = rnd(5, 7.5);
    var wobG = ctx.createGain(); wobG.gain.value = rnd(90, 160);
    wob.connect(wobG); wobG.connect(sq.frequency);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 9;
    var env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(0.022, t0 + 0.06);
    env.gain.setValueAtTime(0.022, t0 + dur * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    sq.connect(bp); bp.connect(env); env.connect(p);
    sq.start(t0); sq.stop(t0 + dur + 0.05); wob.start(t0); wob.stop(t0 + dur + 0.05);
    return dur + 0.2;
  }

  var EVENTS = [
    { name: 'voice', weight: 5, play: evVoice },
    { name: 'shout', weight: 2, play: evShout },
    { name: 'gurney', weight: 3, play: evGurney },
    { name: 'door', weight: 2, play: evDoor },
    { name: 'tray', weight: 2, play: evTray },
    { name: 'pa', weight: 2, play: evPa },
    { name: 'otherAlarm', weight: 3, play: evOtherAlarm },
    { name: 'run', weight: 2, play: evRun },
    { name: 'cough', weight: 2, play: evCough },
    { name: 'crash', weight: 1, play: evCrash },
    { name: 'pager', weight: 1, play: evPager },
    { name: 'squeak', weight: 1, play: evSqueak },
  ];
  var TOTAL_WEIGHT = EVENTS.reduce(function (s, e) { return s + e.weight; }, 0);

  function pickEvent() {
    var r = Math.random() * TOTAL_WEIGHT;
    for (var i = 0; i < EVENTS.length; i++) {
      r -= EVENTS[i].weight;
      if (r <= 0) return EVENTS[i];
    }
    return EVENTS[0];
  }

  function fireEvent(a, room, critical) {
    var ev = pickEvent();
    var pan = rnd(-0.85, 0.85);
    var dur = 0.8;
    try { dur = ev.play(a, room, pan) || 0.8; } catch (e) { state.error = String((e && e.message) || e); }
    state.events += 1;
    state.lastEvent = { name: ev.name, pan: +pan.toFixed(2), ms: Math.round(performance.now()) };
    state.history.push(ev.name);
    if (state.history.length > 40) state.history.shift();
    return dur;
  }

  // One scheduler step: hall events overlap a little and come at uneven gaps.
  function updateHallway(a, dt, active, critical) {
    var room = ensureRoom(a);
    if (!room) return;
    if (!hallwayOn(a)) return;                    // switched off: nothing new is scheduled
    if (!a.ctx || a.ctx.state !== 'running') return;
    room.t -= dt;
    if (room.t <= 0) {
      var dur = fireEvent(a, room, critical);
      if (room.burst > 0) {
        room.burst -= 1;
        room.t = rnd(0.22, 0.6);
      } else {
        var base = rnd(0.9, 3.2) * (critical ? 0.72 : 1);
        if (Math.random() < 0.14) { room.burst += 1; base = rnd(0.3, 0.7); }
        room.t = base;
      }
    }
  }

  // ---------------------------------------------------------------- monitor
  function monitorDest(a, pan) {
    if (!a.__mon) {
      var ctx = a.ctx;
      var node;
      if (typeof ctx.createStereoPanner === 'function') {
        node = ctx.createStereoPanner();
        node.pan.value = -0.2;                    // the vitals monitor stands left of the bed
        node.connect(a.master);
      } else {
        node = a.master;
      }
      a.__mon = node;
    }
    return a.__mon;
  }

  // Pulse-oximeter style pitch: 100 % -> 1000 Hz, 70 % -> 850 Hz.
  function spo2Pitch(spo2) {
    return clamp(500 + 5 * clamp(spo2, 50, 100), 620, 1050);
  }

  // One bedside monitor speaker beep.
  function beepAt(a, dest, freq, peak, delay, hold) {
    var ctx = a.ctx;
    if (!ctx) return;
    var at = ctx.currentTime + (delay || 0);
    var dur = hold || 0.085;
    var end = at + 0.004 + dur + 0.06;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), at + 0.004);
    g.gain.setValueAtTime(Math.max(0.0003, peak), at + 0.004 + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400; lp.Q.value = 0.6;
    var partials = [[1, 1.0], [2, 0.15], [3, 0.045]];
    for (var i = 0; i < partials.length; i++) {
      var o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(freq * partials[i][0], at);
      o.frequency.linearRampToValueAtTime(freq * partials[i][0] * 0.995, end);   // tiny fall-off, like a real tone
      var og = ctx.createGain(); og.gain.value = partials[i][1];
      o.connect(og); og.connect(g);
      o.start(at); o.stop(end + 0.03);
    }
    g.connect(lp); lp.connect(dest);
    noiseAt(a, dest, { type: 'bandpass', freq: 2600, q: 1.2, peak: 0.011, attack: 0.001, decay: 0.012, delay: (delay || 0) });
  }

  function monitorBeep(a, kind, pan, spo2) {
    if (!a.ctx || !a.master) return;
    var f;
    if (spo2 != null) f = spo2Pitch(spo2);
    else f = kind === 'critical' ? 760 : kind === 'warning' ? 860 : 982;
    var peak = kind === 'critical' ? 0.075 : kind === 'warning' ? 0.066 : 0.06;
    state.beeps += 1;
    beepAt(a, monitorDest(a, pan), f, peak, 0, 0.085);
  }

  // Two-level alarm: three 720 Hz pulses (warning) or five 960 Hz pulses in a
  // 3 + 2 rhythm (critical).
  function monitorAlarm(a, critical) {
    if (!a.ctx || !a.master) return;
    state.alarms += 1;
    var dest = monitorDest(a);
    var delays = critical ? [0, 0.17, 0.34, 0.66, 0.83] : [0, 0.21, 0.42];
    var f = critical ? 960 : 720;
    var peak = critical ? 0.07 : 0.058;
    for (var i = 0; i < delays.length; i++) {
      beepAt(a, dest, f, peak, delays[i] + 0.02, critical ? 0.065 : 0.075);
    }
  }

  // ---------------------------------------------------------------- settings
  function notify(settings, key) {
    var list = [];
    settings.listeners.forEach(function (fn) { list.push(fn); });
    for (var i = 0; i < list.length; i++) list[i](settings.values, key);
  }

  function patchSettings(app) {
    var s = app.settings;
    if (!s || s.__hallwaySettings) return;
    s.__hallwaySettings = true;
    var stored = null;
    try { stored = JSON.parse(globalThis.localStorage.getItem(STORE_KEY) || 'null'); } catch (e) {}
    s.values[HALL_KEY] = !!(stored && typeof stored[HALL_KEY] === 'boolean' ? stored[HALL_KEY] : true);
    var optionFor = s.optionFor.bind(s);
    var cycle = s.cycle.bind(s);
    var set = s.set.bind(s);
    s.optionFor = function (key) {
      if (key === HALL_KEY) {
        var on = this.values[HALL_KEY] !== false;
        return { label: on ? 'On' : 'Off', value: on };
      }
      return optionFor(key);
    };
    s.cycle = function (key) {
      if (key === HALL_KEY) {
        this.set(HALL_KEY, this.values[HALL_KEY] === false);
        return this.values[HALL_KEY];
      }
      return cycle(key);
    };
    s.set = function (key, value) {
      if (key !== HALL_KEY) return set(key, value);
      value = !!value;
      if (this.values[HALL_KEY] === value) return;
      this.values[HALL_KEY] = value;
      this._save();
      notify(this, key);
    };
    // Same result as the app's reset (restore every default, save, notify), with the
    // hallway choice switched back on as well.
    s.reset = function () {
      this.values = { tabletSize: 1, walkSpeed: 1, hints: true, showStats: false, sound: true, volume: 0.7, hallway: true };
      this._save();
      notify(this, null);
    };
    s.subscribe(function () { applyHallway(app.audio || { settings: app.settings }); });
  }

  // ---------------------------------------------------------------- tablet settings tab
  var SETTINGS = [
    { key: 'tabletSize', label: 'Tablet size', detail: 'How close and large the menu tablet sits in front of you' },
    { key: 'walkSpeed', label: 'Walking speed', detail: 'Thumbstick and WASD movement rate' },
    { key: 'hints', label: 'Training hints', detail: 'Neon targets, tool glow and the chin-lift hologram' },
    { key: 'showStats', label: 'Performance readout', detail: 'Frame rate and draw calls on the tablet footer' },
    { key: 'sound', label: 'Sound', detail: 'Interface, instruments, patient monitor and room tone' },
    { key: 'volume', label: 'Volume', detail: 'Master level for every sound in the room' },
    { key: 'hallway', label: 'Hallway noise', detail: 'Chaotic hallway sounds: voices, doors, carts and alarms' },
  ];
  var ACTIONS = [{ id: 'reset', label: 'Reset equipment', detail: 'Return every instrument to the procedure tray' }];
  var PAGE_ROWS = 5;
  var MUTED = '#8ea6b8', BRIGHT = '#e9f4fb';

  function tint(hex, a) {
    var h = hex.replace('#', '');
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + a + ')';
  }

  function rrect(ctx, x, y, w, h, r) {
    var o = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + o, y);
    ctx.arcTo(x + w, y, x + w, y + h, o);
    ctx.arcTo(x + w, y + h, x, y + h, o);
    ctx.arcTo(x, y + h, x, y, o);
    ctx.arcTo(x, y, x + w, y, o);
    ctx.closePath();
  }

  // The built-in settings page draws its rows from a closed list of six settings.
  // This replacement draws the same rows plus "Hallway noise", in the same style.
  function drawSettings(menu, accent) {
    var t = menu.ctx;
    var items = [];
    SETTINGS.forEach(function (s) { items.push({ kind: 'setting', key: s.key, label: s.label, detail: s.detail }); });
    ACTIONS.forEach(function (s) { items.push({ kind: 'action', id: s.id, label: s.label, detail: s.detail }); });
    var start = menu.page * PAGE_ROWS;
    var shown = items.slice(start, start + PAGE_ROWS);
    t.fillStyle = MUTED;
    t.font = '600 8.5px system-ui, -apple-system, Segoe UI, sans-serif';
    t.textAlign = 'left';
    t.fillText('COMFORT  \u00b7  TAP A ROW TO CHANGE IT', 24, 107);
    var badge = 'AUTO-SAVED';
    t.font = '700 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    var bw = t.measureText(badge).width + 18;
    t.fillStyle = tint(accent, 0.1);
    rrect(t, 488 - bw, 99, bw, 16, 8); t.fill();
    t.fillStyle = accent; t.textAlign = 'center';
    t.fillText(badge, 488 - bw / 2, 107.5);
    t.textAlign = 'left';
    shown.forEach(function (it, i) {
      var r = { x: 20, y: 118 + i * 42, w: 472, h: 38 };
      menu._card(r, 'rgba(255, 255, 255, 0.045)', { border: 'rgba(255, 255, 255, 0.07)' });
      t.fillStyle = BRIGHT;
      t.font = '600 12px system-ui, -apple-system, Segoe UI, sans-serif';
      t.fillText(it.label, r.x + 16, r.y + 14);
      t.fillStyle = MUTED;
      t.font = '400 8.5px system-ui, -apple-system, Segoe UI, sans-serif';
      t.fillText(it.detail, r.x + 16, r.y + 27);
      if (it.kind === 'setting') {
        var val = menu.settings && typeof menu.settings.labelFor === 'function' ? (menu.settings.labelFor(it.key) || '\u2014') : '\u2014';
        t.font = '700 9px system-ui, -apple-system, Segoe UI, sans-serif';
        var w = t.measureText(val).width + 22;
        var x = r.x + r.w - 14 - w;
        t.fillStyle = tint(accent, 0.16);
        rrect(t, x, r.y + 9, w, 20, 10); t.fill();
        t.strokeStyle = tint(accent, 0.5); t.lineWidth = 1; t.stroke();
        t.fillStyle = accent; t.textAlign = 'center';
        t.fillText(val, x + w / 2, r.y + 19.5);
        t.textAlign = 'left';
        menu.buttons.push({ x: r.x, y: r.y, w: r.w, h: r.h, id: 'setting:' + it.key, settingKey: it.key });
      } else {
        t.beginPath();
        t.arc(r.x + r.w - 26, r.y + r.h / 2, 10, 0, Math.PI * 2);
        t.fillStyle = tint(accent, 0.14); t.fill();
        t.fillStyle = accent;
        t.font = '700 11px system-ui, -apple-system, Segoe UI, sans-serif';
        t.textAlign = 'center';
        t.fillText('\u27f2', r.x + r.w - 26, r.y + r.h / 2 + 0.5);
        t.textAlign = 'left';
        menu.buttons.push({ x: r.x, y: r.y, w: r.w, h: r.h, id: 'action:' + it.id, actionId: it.id });
      }
    });
  }

  function patchMenu(app) {
    var menu = app.menu;
    if (!menu || menu.__hallwayMenu || typeof menu._drawSettings !== 'function') return;
    menu.__hallwayMenu = true;
    menu._drawSettings = function (accent) { drawSettings(this, accent); };
    state.menu = true;
    menu.refreshSettings();
  }

  // ---------------------------------------------------------------- install
  function update(a, dt, info) {
    if (!a.ctx || a.ctx.state !== 'running') return;
    var st = info || {};
    var mode = st.state || 'MENU';
    var hr = st.heartRate == null ? 72 : Number(st.heartRate);
    var spo2 = st.oxygenSaturation == null ? 98 : Number(st.oxygenSaturation);
    var crit = !!st.critical || hr <= 40 || hr >= 140 || spo2 <= 88;
    var warn = !crit && (spo2 < 94 || hr > 110 || hr < 50);
    var t = clamp(Number(dt) || 0, 0, 0.25);
    var active = mode !== 'MENU';
    // "Sound" off mutes the master gain: skip synthesis entirely until it is back on.
    if (a.settings && typeof a.settings.get === 'function' && !a.settings.get('sound')) {
      a.beatAccumulator = 0;
      a.alarmAccumulator = 0;
      a._lastState = mode;
      return;
    }
    if (active) {
      var period = 60 / clamp(hr, 30, 200);
      a.beatAccumulator += t;
      var guard = 0;
      while (a.beatAccumulator >= period && guard < 3) {
        a.beatAccumulator -= period;
        guard += 1;
        monitorBeep(a, crit ? 'critical' : warn ? 'warning' : 'normal', 0, spo2);
      }
      if (a.beatAccumulator > period) a.beatAccumulator = period;
      var every = crit ? 2.6 : warn ? 5.5 : 0;
      if (every) {
        a.alarmAccumulator += t;
        if (a.alarmAccumulator >= every) {
          a.alarmAccumulator = 0;
          monitorAlarm(a, crit);
        }
      } else {
        a.alarmAccumulator = 0;
      }
    } else {
      a.beatAccumulator = 0;
      a.alarmAccumulator = 0;
    }
    // A scenario just started: let the corridor react right away.
    if (active && a._lastState === 'MENU' && a.__room && a.__room.t > 0.6) a.__room.t = 0.25;
    updateHallway(a, t, active, crit);
    a._lastState = mode;
  }

  function install(app) {
    var a = app.audio;
    if (!a) return;
    patchSettings(app);
    patchMenu(app);
    if (a.__roomPatched) return;
    a.__roomPatched = true;
    a.update = function (dt, info) { update(this, dt, info); };
    a.monitorBeep = function (kind, pan, spo2) { monitorBeep(this, kind || 'normal', pan, spo2); };
    a.alarm = function (critical) { monitorAlarm(this, !!critical); };
    state.installed = true;
  }

  function tick() {
    var sim = window.sim, app = sim && sim.app;
    if (app && app.audio && app.settings) install(app);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // Hooks for offline rendering checks (OfflineAudioContext with a stand-in audio object).
  state.test = {
    ensureRoom: ensureRoom,
    monitorBeep: monitorBeep,
    monitorAlarm: monitorAlarm,
    beepAt: beepAt,
    voice: voice,
    events: EVENTS,
    fire: fireEvent,
    spo2Pitch: spo2Pitch,
    drawSettings: drawSettings,
  };
})();
