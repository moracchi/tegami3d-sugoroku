/* ============================================================================
   てがみがかり 3D すごろく - サウンド＆読み上げエンジン
   WebAudio によるポップな効果音・軽快な小学校BGM・音声読み上げ
   ============================================================================ */
(function (global) {
  'use strict';

  const YOMI = global.GAME_DATA ? global.GAME_DATA.YOMI : [];

  const settings = {
    sfx: true,
    bgm: true,
    voice: true
  };

  // 設定の読み込み
  try {
    const saved = JSON.parse(localStorage.getItem('tegami3d-sugoroku-audio') || 'null');
    if (saved) Object.assign(settings, saved);
  } catch (e) {}

  function saveSettings() {
    try {
      localStorage.setItem('tegami3d-sugoroku-audio', JSON.stringify(settings));
    } catch (e) {}
  }

  let AC = null;
  let MG = null;
  let BGM_G = null;
  let NB = null;
  let bgmTimer = null;
  let bgmStep = 0;

  /**
   * ユーザー操作時に AudioContext を有効化
   */
  function initAudio() {
    try {
      if (!AC) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        AC = new Ctx();
        MG = AC.createGain();
        MG.gain.value = 0.65;
        MG.connect(AC.destination);

        BGM_G = AC.createGain();
        BGM_G.gain.value = settings.bgm ? 0.16 : 0.0001;
        BGM_G.connect(MG);

        // 無音バッファ再生で iOS/Safari 解除
        const b = AC.createBuffer(1, 1, 22050);
        const s = AC.createBufferSource();
        s.buffer = b;
        s.connect(MG);
        s.start(0);
      }
      if (AC.state === 'suspended') {
        AC.resume();
      }
    } catch (e) {}
  }

  function tone(freq, dur, type, vol, delay, freqEnd, dest) {
    if (!AC || (!settings.sfx && dest !== BGM_G)) return;
    try {
      const t = AC.currentTime + (delay || 0);
      const o = AC.createOscillator();
      const g = AC.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(dest || MG);
      o.start(t);
      o.stop(t + dur + 0.04);
    } catch (e) {}
  }

  function noise(dur, vol, freq, delay, filterType) {
    if (!AC || !settings.sfx) return;
    try {
      if (!NB) {
        NB = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
        const arr = NB.getChannelData(0);
        for (let i = 0; i < arr.length; i++) arr[i] = Math.random() * 2 - 1;
      }
      const t = AC.currentTime + (delay || 0);
      const s = AC.createBufferSource();
      const f = AC.createBiquadFilter();
      const g = AC.createGain();
      s.buffer = NB;
      f.type = filterType || 'lowpass';
      f.frequency.value = freq || 1000;
      g.gain.setValueAtTime(vol || 0.1, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f);
      f.connect(g);
      g.connect(MG);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.04);
    } catch (e) {}
  }

  /**
   * 明るい小学校パーティーすごろく風 ループBGM（Cメジャー・スキップリズム）
   */
  const BGM_MELODY = [
    523.25, 659.25, 783.99, 659.25, 880.00, 783.99, 659.25, 0,
    587.33, 659.25, 698.46, 587.33, 783.99, 0,      659.25, 523.25,
    523.25, 659.25, 783.99, 1046.5, 880.00, 783.99, 659.25, 587.33,
    659.25, 783.99, 659.25, 587.33, 523.25, 0,      523.25, 0
  ];
  const BGM_BASS = [
    261.63, 0, 196.00, 0, 220.00, 0, 196.00, 0,
    174.61, 0, 196.00, 0, 261.63, 0, 196.00, 0,
    261.63, 0, 196.00, 0, 220.00, 0, 174.61, 0,
    196.00, 0, 196.00, 0, 261.63, 0, 196.00, 0
  ];

  function startBgm() {
    initAudio();
    if (bgmTimer) return;
    bgmStep = 0;
    bgmTimer = setInterval(() => {
      if (!AC || AC.state !== 'running' || !settings.bgm) return;
      const m = BGM_MELODY[bgmStep % BGM_MELODY.length];
      const b = BGM_BASS[bgmStep % BGM_BASS.length];
      if (m > 0) tone(m, 0.17, 'triangle', 0.24, 0, null, BGM_G);
      if (b > 0) tone(b, 0.22, 'sine', 0.28, 0, null, BGM_G);
      bgmStep++;
    }, 220);
  }

  function stopBgm() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function updateBgmGain() {
    if (BGM_G && AC) {
      BGM_G.gain.setTargetAtTime(settings.bgm ? 0.16 : 0.0001, AC.currentTime, 0.08);
    }
  }

  /**
   * 各種ポップ効果音
   */
  const SFX = {
    click() {
      tone(880, 0.05, 'triangle', 0.1);
      tone(1320, 0.06, 'sine', 0.08, 0.03);
    },
    turn() {
      tone(523, 0.09, 'triangle', 0.12, 0);
      tone(659, 0.09, 'triangle', 0.12, 0.07);
      tone(784, 0.14, 'triangle', 0.14, 0.14);
    },
    diceBounce(i) {
      const f = 320 + (i % 5) * 75;
      tone(f, 0.05, 'square', 0.05, 0, f * 1.4);
      noise(0.03, 0.08, 1800);
    },
    diceDecide(num) {
      const base = 523 + num * 55;
      tone(base, 0.11, 'triangle', 0.15, 0);
      tone(base * 1.25, 0.14, 'triangle', 0.15, 0.07);
      tone(base * 1.5, 0.22, 'sine', 0.16, 0.14);
    },
    hop(stepIdx) {
      const notes = [523, 587, 659, 698, 784, 880, 987, 1046];
      const f = notes[stepIdx % notes.length];
      tone(f * 0.75, 0.08, 'sine', 0.12, 0, f * 1.15);
    },
    land() {
      noise(0.05, 0.06, 520);
    },
    star() {
      tone(1318, 0.09, 'triangle', 0.12);
      tone(1975, 0.16, 'triangle', 0.11, 0.06);
    },
    good() {
      tone(1046, 0.1, 'sine', 0.13);
      tone(1318, 0.1, 'sine', 0.13, 0.08);
      tone(1568, 0.2, 'sine', 0.14, 0.16);
    },
    clap() {
      noise(0.08, 0.28, 2400, 0, 'bandpass');
      noise(0.06, 0.22, 3000, 0.08, 'bandpass');
      tone(988, 0.12, 'triangle', 0.1, 0.05);
    },
    bell(i) {
      const f = [1568, 1760, 2093][i % 3];
      [1, 2.76, 5.4].forEach((m, k) => tone(f * m, 1.1 / (k + 1), 'sine', 0.1 / (k + 1)));
    },
    plane() {
      tone(420, 0.35, 'sine', 0.12, 0, 1480);
      tone(1568, 0.2, 'triangle', 0.11, 0.24);
    },
    slip() {
      tone(950, 0.45, 'triangle', 0.13, 0, 210);
    },
    scold() {
      tone(392, 0.18, 'square', 0.07);
      tone(311, 0.32, 'square', 0.07, 0.17);
    },
    bump() {
      tone(160, 0.22, 'sine', 0.25, 0, 65);
      noise(0.12, 0.18, 500);
    },
    shield() {
      tone(660, 0.12, 'sine', 0.14, 0, 1320);
      tone(1320, 0.25, 'triangle', 0.12, 0.1);
    },
    item() {
      [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.12, 'triangle', 0.12, i * 0.06));
    },
    broadcast() {
      // ピンポンパンポーン
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.32, 'triangle', 0.12, i * 0.24));
    },
    bubble() {
      [0, 0.1, 0.2].forEach((w, i) => tone(520 + i * 180, 0.09, 'sine', 0.1, w, 920 + i * 200));
    },
    creak(n) {
      tone(260 + n * 75, 0.26, 'sawtooth', 0.03, 0, 190 + n * 75);
      noise(0.1, 0.06, 1400);
    },
    heart() {
      tone(120, 0.11, 'sine', 0.34, 0, 60);
      tone(105, 0.13, 'sine', 0.26, 0.16, 55);
    },
    drum() {
      for (let i = 0; i < 10; i++) noise(0.05, 0.05 + i * 0.008, 620, i * 0.075);
    },
    starN(i) {
      const f = [784, 988, 1175, 1568, 2093][Math.min(i, 5) - 1];
      tone(f, 0.22, 'square', 0.06);
      tone(f * 1.5, 0.25, 'sine', 0.08, 0.05);
    },
    fanfare(tier) {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'square', 0.06, i * 0.11));
      tone(1046, 0.65, 'triangle', 0.12, 0.45);
      tone(1318, 0.65, 'triangle', 0.1, 0.45);
      tone(1568, 0.65, 'triangle', 0.08, 0.45);
      if (tier === 'g' || tier === 'r') {
        [1568, 2093, 2637].forEach((f, i) => tone(f, 0.24, 'sine', 0.08, 0.85 + i * 0.09));
      }
      if (tier === 'r') {
        [2093, 2349, 2637, 3136, 3520].forEach((f, i) => tone(f, 0.22, 'sine', 0.07, 1.15 + i * 0.07));
      }
    },
    goalCheer() {
      noise(1.3, 0.08, 1600, 0, 'bandpass');
      const notes = [523, 659, 784, 1046, 784, 1046, 1318, 1568];
      notes.forEach((f, i) => tone(f, 0.25, 'triangle', 0.12, i * 0.1));
    },
    alert() {
      tone(1400, 0.08, 'square', 0.06);
      tone(1400, 0.08, 'square', 0.06, 0.12);
    },
    tick() {
      tone(980, 0.03, 'square', 0.03);
    }
  };

  /* ============ 音声読み上げ（speechSynthesis） ============ */
  const HAS_TTS = 'speechSynthesis' in window;
  let jaVoice = null;

  function pickVoice() {
    if (!HAS_TTS) return;
    try {
      const vs = speechSynthesis.getVoices();
      jaVoice =
        vs.find(v => /^ja/i.test(v.lang) && /kyoko|o-ren|haruka|nanami|siri/i.test(v.name)) ||
        vs.find(v => /^ja/i.test(v.lang)) ||
        null;
    } catch (e) {}
  }
  if (HAS_TTS) {
    pickVoice();
    try {
      speechSynthesis.onvoiceschanged = pickVoice;
    } catch (e) {}
  }

  function toYomi(text) {
    let s = String(text);
    for (const [a, b] of YOMI) {
      if (s.includes(a)) s = s.split(a).join(b);
    }
    return s;
  }

  function speak(text, opts) {
    if (!settings.voice || !HAS_TTS || !text) return;
    const o = opts || {};
    try {
      const clean = toYomi(
        String(text)
          .replace(/\p{Extended_Pictographic}|\uFE0F/gu, '')
          .replace(/〜/g, 'ー')
          .replace(/\n/g, '、')
      )
        .replace(/[ 　]+/g, '')
        .trim();
      if (!clean) return;
      if (o.cut !== false) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'ja-JP';
      if (jaVoice) u.voice = jaVoice;
      u.rate = o.rate || 1.08;
      u.pitch = o.pitch || 1.18;
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  function hush() {
    if (HAS_TTS) {
      try {
        speechSynthesis.cancel();
      } catch (e) {}
    }
  }

  global.GAME_AUDIO = {
    settings,
    initAudio,
    startBgm,
    stopBgm,
    toggleSfx() {
      settings.sfx = !settings.sfx;
      saveSettings();
      if (settings.sfx) SFX.click();
      return settings.sfx;
    },
    toggleBgm() {
      settings.bgm = !settings.bgm;
      saveSettings();
      updateBgmGain();
      return settings.bgm;
    },
    toggleVoice() {
      settings.voice = !settings.voice;
      saveSettings();
      if (settings.voice) speak('こえ、オン');
      else hush();
      return settings.voice;
    },
    SFX,
    speak,
    hush
  };
})(window);
