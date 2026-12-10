/* ============================================================================
   てがみがかり 3D すごろく - 3Dワールド＆演出エンジン (Three.js r128)
   原作「てがみがかり 3D」の校舎・教室・すず・すいそう・ポストを再現し、
   すごろくタイル・3Dサイコロ・6キャラアバター・ギミック演出を統合
   ============================================================================ */
(function (global) {
  'use strict';

  const DATA = global.GAME_DATA;
  const V3 = THREE.Vector3;

  // 校舎の基本寸法（原作と同じスケール）
  const W = 4;
  const HW = 2;
  const H = 3;
  const WT = 0.25;
  const DW = 1.5;
  const DH = 2.05;
  const Z0 = 1.5;
  const ZEND = -160;
  const GRAY_Z = -23;
  const POST_X = 0.85;
  const POST_Z = -157.6;
  const ENDX = -0.9;
  const CLASS_DOOR = -5;
  const BELL_BOTTOM = 1.85;
  const SP = { z0: -146, z1: -149, x0: -11.5, zc: -147.5 };
  const AQ = { x0: -7, x1: -5, zb: -148.9, zf: -148.38, y0: 0.8, y1: 1.32, top: 0.74, xc: -6, zc: -148.64 };
  const CR = { x0: -9.25, x1: -HW - WT, z0: -9.8, z1: 1.2 };
  const SR = { x0: -6, x1: 4, z0: ZEND - 8, z1: ZEND - 0.2 };

  const FONT = '"Hiragino Maru Gothic ProN","M PLUS Rounded 1c","Kiwi Maru","Hiragino Sans","Noto Sans JP",sans-serif';

  const C = {
    wall: 0xf4ecd8,
    wain: 0xe0cfa8,
    base: 0x8a6a4a,
    frame: 0x8a5a2c,
    door: 0xc89a62,
    glass: 0xbfe3f2,
    niW: 0xe2d4b6,
    niF: 0xa98760,
    pillar: 0xeadfc6,
    sill: 0xd8b98a,
    mull: 0xe6e6e6,
    cork: 0xc49a6c,
    ceil: 0xfbf8f0
  };

  const SKIN = 0xf6d2b0;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  const easeOutBack = t => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const wrapA = a => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };
  const angDamp = (a, b, k, dt) => a + wrapA(b - a) * (1 - Math.exp(-k * dt));

  /**
   * 複数の直方体を1つの頂点カラーBufferGeometryにまとめるビルダー（高速描画用）
   */
  class GB {
    constructor() {
      this.p = [];
      this.n = [];
      this.c = [];
      this.i = [];
      this.v = 0;
      this._c = new THREE.Color();
    }
    box(x, y, z, w, h, d, col, jitter) {
      const c = this._c.set(col);
      let r = c.r, g = c.g, b = c.b;
      const jj = jitter === undefined ? 0.035 : jitter;
      if (jj) {
        const f = 1 + (Math.random() * 2 - 1) * jj;
        r = Math.min(1, r * f);
        g = Math.min(1, g * f);
        b = Math.min(1, b * f);
      }
      const X = w / 2, Y = h / 2, Z = d / 2;
      const F = [
        [1, 0, 0, [X, -Y, Z], [X, -Y, -Z], [X, Y, -Z], [X, Y, Z]],
        [-1, 0, 0, [-X, -Y, -Z], [-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z]],
        [0, 1, 0, [-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z]],
        [0, -1, 0, [-X, -Y, -Z], [X, -Y, -Z], [X, -Y, Z], [-X, -Y, Z]],
        [0, 0, 1, [-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z]],
        [0, 0, -1, [X, -Y, -Z], [-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z]]
      ];
      for (const f of F) {
        for (let k = 3; k < 7; k++) {
          const q = f[k];
          this.p.push(x + q[0], y + q[1], z + q[2]);
          this.n.push(f[0], f[1], f[2]);
          this.c.push(r, g, b);
        }
        const o = this.v;
        this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
        this.v += 4;
      }
      return this;
    }
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.setIndex(this.i);
      g.computeBoundingSphere();
      return g;
    }
  }

  /**
   * 3Dすごろくワールド管理クラス
   */
  class World3D {
    constructor(canvas, overlayEl) {
      this.canvas = canvas;
      this.overlayEl = overlayEl;

      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

      this.scene = new THREE.Scene();
      const BG = 0xf1e7d0;
      this.scene.background = new THREE.Color(BG);
      this.scene.fog = new THREE.Fog(BG, 22, 78);

      this.camera = new THREE.PerspectiveCamera(60, 1, 0.08, 95);
      this.scene.add(this.camera);

      // 明るくあたたかい小学校ライティング
      this.scene.add(new THREE.HemisphereLight(0xffffff, 0xc9b393, 0.92));
      const sun = new THREE.DirectionalLight(0xfff4e0, 0.55);
      sun.position.set(7, 10, 4);
      this.scene.add(sun);

      this.MAT = new THREE.MeshLambertMaterial({ vertexColors: true });

      // 状態・参照
      this.doors = {};
      this.endDoor = null;
      this.tileMeshes = [];
      this.tileGlowRing = null;
      this.targetRing = null;
      this.bells = [];
      this.fish = [];
      this.bubbles = [];
      this.foodItems = [];
      this.aquariumFeedTimer = 0;
      this.kochoNpc = null;
      this.classKids = [];
      this.tempNpcs = [];
      this.tempObjects = [];
      this.players = []; // { id, mesh, ... }
      this.playerLabels = [];
      this.tweens = [];
      this.confettiPool = [];
      this.confettiDirty = false;
      this.raysOn = false;
      this.raysRainbow = false;
      this.time = 0;

      // カメラ制御
      this.camMode = 'follow'; // 'follow' | 'first' | 'overview'
      this.camState = 'title'; // 'title' | 'player' | 'custom'
      this.camFocusPlayer = 0;
      this.camPos = new V3(0, 1.8, -1);
      this.camLook = new V3(0, 0.9, -12);
      this.camTargetPos = new V3(0, 1.8, -1);
      this.camTargetLook = new V3(0, 0.9, -12);
      this.camShake = 0;

      // サイコロ
      this.diceGroup = new THREE.Group();
      this.scene.add(this.diceGroup);
      this.activeDice = [];

      this._initSharedAssets();
      this._buildSchool();
      this._buildPost();
      this._buildBoardTiles();
      this._buildDecorations();
      this._initConfetti();
      this.resize();
    }

    _texCanvas(w, h, draw) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      draw(g, w, h);
      const t = new THREE.CanvasTexture(c);
      t.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      return t;
    }

    _fitText(g, text, maxW, size) {
      let fs = size;
      g.font = `800 ${fs}px ${FONT}`;
      while (g.measureText(text).width > maxW && fs > 14) {
        fs -= 2;
        g.font = `800 ${fs}px ${FONT}`;
      }
      return fs;
    }

    _initSharedAssets() {
      // 影テクスチャ
      const shTex = this._texCanvas(64, 64, g => {
        const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
        gr.addColorStop(0, 'rgba(0,0,0,0.34)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 64, 64);
      });
      this.SHADOW_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      this.SHADOW_MAT = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false });

      // 光るリング
      const rTex = this._texCanvas(128, 128, g => {
        g.strokeStyle = 'rgba(255,230,90,0.98)';
        g.lineWidth = 12;
        g.beginPath();
        g.arc(64, 64, 52, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.8)';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(64, 64, 42, 0, Math.PI * 2);
        g.stroke();
      });
      this.RING_MAT = new THREE.MeshBasicMaterial({ map: rTex, transparent: true, depthWrite: false });

      const tTex = this._texCanvas(128, 128, g => {
        g.strokeStyle = 'rgba(255,110,150,0.95)';
        g.lineWidth = 10;
        g.setLineDash([14, 10]);
        g.beginPath();
        g.arc(64, 64, 52, 0, Math.PI * 2);
        g.stroke();
      });
      this.TARGET_RING_MAT = new THREE.MeshBasicMaterial({ map: tTex, transparent: true, depthWrite: false });

      // 「！」スプライト
      const excTex = this._texCanvas(128, 128, g => {
        g.fillStyle = '#ffe066';
        g.beginPath();
        g.arc(64, 64, 54, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = 9;
        g.strokeStyle = '#e2483d';
        g.stroke();
        g.fillStyle = '#e2483d';
        g.font = `900 84px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('！', 64, 70);
      });
      this.EXC_MAT = new THREE.SpriteMaterial({ map: excTex });

      // 封筒ジオメトリ（通常・金・虹）
      const makeEnv = kind => {
        const g = new GB();
        if (kind === 'r') {
          [0xff7b9c, 0xffb347, 0xffe066, 0x7bd389, 0x7ab8ff, 0xc39bff].forEach((col, i) => {
            g.box(0, -0.11 + 0.0183 + i * 0.0367, 0, 0.34, 0.0367, 0.016, col, 0);
          });
        } else {
          g.box(0, 0, 0, 0.34, 0.22, 0.016, kind === 'g' ? 0xffd23f : 0xffffff, 0);
        }
        for (let i = 0; i < 8; i++) {
          const t = i / 7;
          g.box(-0.17 + t * 0.17, 0.105 - t * 0.09, 0.01, 0.03, 0.012, 0.005, 0xb8a07a, 0);
          g.box(0.17 - t * 0.17, 0.105 - t * 0.09, 0.01, 0.03, 0.012, 0.005, 0xb8a07a, 0);
        }
        g.box(0, 0.015, 0.012, 0.055, 0.055, 0.006, 0xe2483d, 0);
        return g.geo();
      };
      this.ENV_GEO = { n: makeEnv('n'), g: makeEnv('g'), r: makeEnv('r') };

      // 紙飛行機ジオメトリ（乗れるサイズ）
      this.PLANE_GEO = (() => {
        const g = new GB();
        g.box(0, 0, 0, 0.24, 0.12, 1.5, 0xffffff, 0);
        g.box(-0.42, 0.04, -0.1, 0.65, 0.05, 1.1, 0xf2f7ff, 0);
        g.box(0.42, 0.04, -0.1, 0.65, 0.05, 1.1, 0xf2f7ff, 0);
        g.box(-0.75, 0.08, -0.25, 0.2, 0.05, 0.6, 0x4dabf7, 0);
        g.box(0.75, 0.08, -0.25, 0.2, 0.05, 0.6, 0x4dabf7, 0);
        return g.geo();
      })();

      // ボール・台車・バケツ・水たまり
      this.BALL_GEO = new THREE.IcosahedronGeometry(0.28, 1);
      this.BALL_MAT = new THREE.MeshLambertMaterial({ color: 0xe2483d });
      this.CART_GEO = (() => {
        const g = new GB();
        g.box(0, 0.18, 0, 0.78, 0.09, 1.05, 0x5b7aa0);
        [[-0.3, -0.42], [0.3, -0.42], [-0.3, 0.42], [0.3, 0.42]].forEach(([x, z]) => g.box(x, 0.07, z, 0.12, 0.14, 0.12, 0x333333, 0));
        g.box(0, 0.38, 0.12, 0.48, 0.3, 0.52, 0xc8955a);
        g.box(0.02, 0.6, 0.08, 0.34, 0.16, 0.34, 0xd8a868);
        g.box(0, 0.5, -0.5, 0.66, 0.66, 0.05, 0x8a9ab0);
        g.box(0, 0.85, -0.5, 0.7, 0.06, 0.08, 0x6a7a90);
        return g.geo();
      })();

      // 3Dサイコロ用マテリアルセット作成
      this.DICE_MATS = {
        normal: this._makeDiceMaterials('normal'),
        gold: this._makeDiceMaterials('gold'),
        rainbow: this._makeDiceMaterials('rainbow')
      };
    }

    /**
     * Three.js BoxGeometry 面順序: [+X(right), -X(left), +Y(top), -Y(bottom), +Z(front), -Z(back)]
     * 対応するサイコロの目: +X=3, -X=4, +Y=1, -Y=6, +Z=2, -Z=5（対面の和がすべて7！）
     */
    _makeDiceMaterials(style) {
      const faceNums = [3, 4, 1, 6, 2, 5];
      const goldMap = { 1: 4, 2: 5, 3: 6, 4: 4, 5: 5, 6: 6 };
      const rainbowColors = ['#ff7b9c', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#b197fc'];

      return faceNums.map((rawNum, fi) => {
        const displayNum = style === 'gold' ? goldMap[rawNum] : rawNum;
        const tex = this._texCanvas(256, 256, g => {
          // 背景
          if (style === 'gold') {
            const gr = g.createLinearGradient(0, 0, 256, 256);
            gr.addColorStop(0, '#fff3b0');
            gr.addColorStop(0.5, '#ffd43b');
            gr.addColorStop(1, '#f59f00');
            g.fillStyle = gr;
          } else if (style === 'rainbow') {
            g.fillStyle = rainbowColors[fi];
          } else {
            g.fillStyle = '#fffdf7';
          }
          g.fillRect(0, 0, 256, 256);

          // 枠線
          g.strokeStyle = style === 'gold' ? '#b86b00' : style === 'rainbow' ? '#ffffff' : '#e0d3be';
          g.lineWidth = 18;
          g.strokeRect(9, 9, 238, 238);

          // サイコロのドット描画
          const pips = {
            1: [[128, 128]],
            2: [[72, 72], [184, 184]],
            3: [[68, 68], [128, 128], [188, 188]],
            4: [[72, 72], [184, 72], [72, 184], [184, 184]],
            5: [[68, 68], [188, 68], [128, 128], [68, 188], [188, 188]],
            6: [[72, 62], [184, 62], [72, 128], [184, 128], [72, 194], [184, 194]]
          }[displayNum];

          const isOne = displayNum === 1;
          const r = isOne ? 36 : 22;
          g.fillStyle = style === 'rainbow' ? '#ffffff' : isOne ? '#e53935' : style === 'gold' ? '#7a3b00' : '#263248';
          for (const [px, py] of pips) {
            g.beginPath();
            g.arc(px, py, r, 0, Math.PI * 2);
            g.fill();
            // ハイライト
            g.fillStyle = 'rgba(255,255,255,0.45)';
            g.beginPath();
            g.arc(px - r * 0.28, py - r * 0.28, r * 0.25, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = style === 'rainbow' ? '#ffffff' : isOne ? '#e53935' : style === 'gold' ? '#7a3b00' : '#263248';
          }
        });
        return new THREE.MeshLambertMaterial({ map: tex });
      });
    }

    /**
     * 指定の目(1〜6)が真上(+Y)に来るオイラー角を返す
     */
    _diceTargetEuler(val) {
      // +X=3, -X=4, +Y=1, -Y=6, +Z=2, -Z=5
      switch (val) {
        case 1: return new THREE.Euler(0, 0, 0);
        case 6: return new THREE.Euler(Math.PI, 0, 0);
        case 2: return new THREE.Euler(-Math.PI / 2, 0, 0);
        case 5: return new THREE.Euler(Math.PI / 2, 0, 0);
        case 3: return new THREE.Euler(0, 0, Math.PI / 2);
        case 4: return new THREE.Euler(0, 0, -Math.PI / 2);
        default: return new THREE.Euler(0, 0, 0);
      }
    }

    /* ============ 校舎3D構築（原作を忠実に再現） ============ */
    _signTex(text) {
      return this._texCanvas(512, 128, (g, w, h) => {
        g.fillStyle = '#fffdf4';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#2f5d4a';
        g.lineWidth = 12;
        g.strokeRect(6, 6, w - 12, h - 12);
        g.fillStyle = '#2b2b2b';
        this._fitText(g, text, w - 56, 72);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(text, w / 2, h / 2 + 4);
      });
    }

    _posterTex(kind) {
      return this._texCanvas(256, 352, (g, w, h) => {
        const bg = { walk: '#fff7d6', aisatsu: '#ffe3ec', tearai: '#e3f4ff' }[kind];
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = { walk: '#e2483d', aisatsu: '#ff8fab', tearai: '#4fb0e8' }[kind];
        g.lineWidth = 12;
        g.strokeRect(6, 6, w - 12, h - 12);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `800 40px ${FONT}`;
        const L = { walk: ['ろうかは', 'あるこう'], aisatsu: ['えがおで', 'あいさつ'], tearai: ['てを', 'あらおう'] }[kind];
        g.fillStyle = kind === 'walk' ? '#e2483d' : '#3b2a1a';
        g.fillText(L[0], w / 2, 62);
        g.fillText(L[1], w / 2, 112);
        g.lineCap = 'round';
        g.lineWidth = 9;
        g.strokeStyle = '#3b2a1a';
        if (kind === 'walk') {
          g.beginPath();
          g.arc(128, 178, 22, 0, Math.PI * 2);
          g.stroke();
          g.beginPath();
          g.moveTo(128, 200); g.lineTo(128, 258);
          g.moveTo(128, 258); g.lineTo(108, 312);
          g.moveTo(128, 258); g.lineTo(150, 310);
          g.moveTo(128, 218); g.lineTo(102, 246);
          g.moveTo(128, 218); g.lineTo(156, 240);
          g.stroke();
          g.fillStyle = '#7bd389';
          g.font = `800 40px ${FONT}`;
          g.fillText('◎', 200, 300);
        } else if (kind === 'aisatsu') {
          g.fillStyle = '#ffd166';
          g.beginPath();
          g.arc(128, 232, 60, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#3b2a1a';
          g.fillRect(104, 212, 12, 20);
          g.fillRect(140, 212, 12, 20);
          g.beginPath();
          g.arc(128, 240, 28, 0.2, Math.PI - 0.2);
          g.stroke();
        } else {
          g.fillStyle = '#7ab8ff';
          for (let i = 0; i < 5; i++) {
            g.beginPath();
            g.arc(70 + i * 30, 200 + (i % 2) * 40, 14, 0, Math.PI * 2);
            g.fill();
          }
          g.fillStyle = '#fff';
          g.fillRect(90, 262, 76, 40);
          g.strokeRect(90, 262, 76, 40);
        }
      });
    }

    _textPlane(tex, w, h) {
      return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    }

    _buildSchool() {
      const S = new GB();
      const LG = new GB();
      const L = Z0 - ZEND;
      const zm = (Z0 + ZEND) / 2;

      // 床テクスチャ（木目＆グレータイル）
      const woodTex = this._texCanvas(256, 256, (g, w, h) => {
        g.fillStyle = '#cfa46e';
        g.fillRect(0, 0, w, h);
        const cs = ['#d4aa74', '#c99d66', '#d8b07c', '#c7996a'];
        for (let i = 0; i < 4; i++) {
          g.fillStyle = cs[i];
          g.fillRect(i * 64 + 1, 0, 62, h);
          g.fillStyle = 'rgba(120,75,35,0.32)';
          g.fillRect(i * 64 + 1, (i % 2) * 128 + 40, 62, 3);
        }
        g.fillStyle = 'rgba(120,75,35,0.4)';
        for (let i = 0; i <= 4; i++) g.fillRect(i * 64 - 1, 0, 2, h);
      });
      woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;

      const grayTex = this._texCanvas(256, 256, (g, w, h) => {
        g.fillStyle = '#9fa5ad';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 2; i++) {
          for (let j = 0; j < 2; j++) {
            g.fillStyle = (i + j) % 2 ? '#a9aeb5' : '#b4b9bf';
            g.fillRect(i * 128 + 2, j * 128 + 2, 124, 124);
          }
        }
        g.strokeStyle = '#8f959d';
        g.lineWidth = 3;
        g.strokeRect(0, 0, w, h);
      });
      grayTex.wrapS = grayTex.wrapT = THREE.RepeatWrapping;

      const skyTex = this._texCanvas(512, 256, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#68b8f8');
        gr.addColorStop(0.7, '#d4eeff');
        gr.addColorStop(1, '#eaf7ff');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffffff';
        [[50, 44], [280, 72], [410, 34]].forEach(([x, y]) => {
          for (let i = 0; i < 5; i++) g.fillRect(x + i * 14, y + (i % 2) * 6, 30, 18);
        });
        for (let x = 0; x < w; x += 40) {
          const th = 58 + ((x * 37) % 34);
          g.fillStyle = '#5aa469';
          g.fillRect(x + 3, h - th, 34, th - 30);
          g.fillStyle = '#4a8c58';
          g.fillRect(x + 10, h - th + 12, 20, th - 44);
          g.fillStyle = '#8a5a2c';
          g.fillRect(x + 17, h - 34, 6, 14);
        }
        g.fillStyle = '#c9b48a';
        g.fillRect(0, h - 22, w, 22);
      });
      skyTex.wrapS = THREE.RepeatWrapping;
      this.skyTex = skyTex;

      const LA = Z0 - GRAY_Z;
      const LB = GRAY_Z - ZEND;
      woodTex.repeat.set(W, LA / 2);
      grayTex.repeat.set(W, LB / 1.5);
      skyTex.repeat.set(L / 8, 1);

      const fa = new THREE.Mesh(new THREE.PlaneGeometry(W, LA), new THREE.MeshLambertMaterial({ map: woodTex }));
      fa.rotation.x = -Math.PI / 2;
      fa.position.set(0, 0, (Z0 + GRAY_Z) / 2);
      this.scene.add(fa);

      const fb = new THREE.Mesh(new THREE.PlaneGeometry(W, LB), new THREE.MeshLambertMaterial({ map: grayTex }));
      fb.rotation.x = -Math.PI / 2;
      fb.position.set(0, 0, (GRAY_Z + ZEND) / 2);
      this.scene.add(fb);

      // 天井と蛍光灯
      const ce = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshLambertMaterial({ color: C.ceil }));
      ce.rotation.x = Math.PI / 2;
      ce.position.set(0, H, zm);
      this.scene.add(ce);
      for (let z = Z0 - 3; z > ZEND + 1; z -= 5) {
        LG.box(0, H - 0.03, z, 0.42, 0.05, 1.5, 0xffffff, 0);
      }

      // 掲示板ヘルパー
      const addBoard = (side, z, w, h) => {
        const s = side === 'L' ? 1 : -1;
        const x = side === 'L' ? -HW + 0.03 : HW - 0.11;
        S.box(x, 1.6, z, 0.04, h + 0.08, w + 0.08, C.frame);
        S.box(x + 0.02 * s, 1.6, z, 0.02, h, w, C.cork);
        const cols = [0xffffff, 0xffd6e0, 0xfff1a8, 0xd0f0c0, 0xcfe3ff, 0xffe0b8];
        const inks = [0xff7b6b, 0x7bd389, 0x7ab8ff, 0xffb347, 0xc39bff];
        const n = Math.max(2, Math.floor(w / 0.44));
        for (let i = 0; i < n; i++) {
          const pz = z - w / 2 + 0.24 + (i * (w - 0.48)) / (n - 1);
          const py = 1.6 + (i % 2 ? 0.2 : -0.16);
          S.box(x + 0.035 * s, py, pz, 0.012, 0.38, 0.3, pick(cols));
          S.box(x + 0.042 * s, py + 0.04, pz, 0.008, 0.14, 0.17, pick(inks));
        }
      };

      const segL = (z1, z2) => {
        const len = z1 - z2;
        if (len < 0.01) return;
        const m = (z1 + z2) / 2;
        S.box(-HW - WT / 2, H / 2, m, WT, H, len, C.wall);
        S.box(-HW + 0.01, 0.5, m, 0.02, 1, len, C.wain);
        S.box(-HW + 0.02, 1.01, m, 0.04, 0.03, len, C.sill);
        S.box(-HW + 0.015, 0.06, m, 0.03, 0.12, len, C.base);
        if (len > 4.5) addBoard('L', m, Math.min(2.4, len - 2.2), 1);
      };

      const doorWay = (dz, full) => {
        const a = dz + DW / 2, b = dz - DW / 2, nd = 1.4, nx = -HW - WT - nd / 2;
        S.box(-HW - WT / 2, (DH + H) / 2, dz, WT, H - DH, DW, C.wall);
        S.box(-HW + 0.03, DH + 0.06, dz, 0.06, 0.12, DW + 0.14, C.frame);
        S.box(-HW + 0.03, DH / 2, a + 0.04, 0.06, DH, 0.08, C.frame);
        S.box(-HW + 0.03, DH / 2, b - 0.04, 0.06, DH, 0.08, C.frame);
        if (full) return;
        S.box(nx, -0.01, dz, nd, 0.02, DW + 0.5, C.niF);
        S.box(nx - nd / 2 - 0.05, H / 2, dz, 0.1, H, DW + 0.7, C.niW);
        S.box(nx, H / 2, a + 0.3, nd + 0.1, H, 0.1, C.niW);
        S.box(nx, H / 2, b - 0.3, nd + 0.1, H, 0.1, C.niW);
        S.box(nx, H - 0.05, dz, nd + 0.1, 0.1, DW + 0.7, C.niW);
      };

      // 左側：部屋の壁とドア
      const doorZs = [];
      DATA.ROOMS.forEach(r => r.doors.forEach(z => doorZs.push(z)));
      doorZs.sort((a, b) => b - a);
      let zc = Z0;
      for (const dz of doorZs) {
        segL(zc, dz + DW / 2);
        doorWay(dz, dz === CLASS_DOOR);
        zc = dz - DW / 2;
      }
      segL(zc, SP.z0);
      this._buildSidePathAndAquarium(S, LG);
      segL(SP.z1, ZEND);

      // 部屋の境界柱＆看板プレート
      DATA.ROOMS.forEach((r, idx) => {
        if (idx > 0) S.box(-HW + 0.06, H / 2, r.z0, 0.12, H, 0.3, C.pillar);
        const pz = r.doors[0];
        S.box(-HW + 0.52, 2.58, pz, 1.06, 0.32, 0.05, 0x8a5a2c, 0);
        S.box(-HW + 0.02, 2.58, pz, 0.04, 0.12, 0.06, 0x666666, 0);
        const t = this._signTex(r.name);
        const a = this._textPlane(t, 1.0, 0.26);
        const b = this._textPlane(t, 1.0, 0.26);
        a.position.set(-HW + 0.52, 2.58, pz + 0.028);
        b.position.set(-HW + 0.52, 2.58, pz - 0.028);
        b.rotation.y = Math.PI;
        this.scene.add(a, b);
      });

      // 右側：大きな窓と空とポスター
      S.box(HW + WT / 2, 0.425, zm, WT, 0.85, L, C.wain);
      S.box(HW - 0.03, 0.87, zm, 0.14, 0.04, L, C.sill);
      S.box(HW + WT / 2, 2.775, zm, WT, 0.45, L, C.wall);
      S.box(HW + 0.1, 1.72, zm, 0.04, 0.04, L, C.mull);
      S.box(HW - 0.015, 0.06, zm, 0.03, 0.12, L, C.base);
      for (let z = Z0 - 0.75; z > ZEND; z -= 1.5) {
        S.box(HW + 0.1, 1.7, z, 0.05, 1.7, 0.05, C.mull);
      }
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(L, 1.7), new THREE.MeshBasicMaterial({ map: skyTex }));
      gl.rotation.y = -Math.PI / 2;
      gl.position.set(HW + 0.14, 1.7, zm);
      this.scene.add(gl);

      const panels = [-19.5, -46, -78, -110, -141];
      panels.forEach(z => {
        S.box(HW + 0.06, H / 2, z, 0.3, H, 2.4, C.wall);
        S.box(HW - 0.1, 0.5, z, 0.02, 1, 2.4, C.wain);
        addBoard('R', z, 2, 1);
      });
      const pk = ['walk', 'aisatsu', 'walk', 'tearai', 'walk'];
      const pt = {};
      let pi = 0;
      for (let z = Z0 - 6; z > ZEND + 3; z -= 9) {
        if (panels.some(p => Math.abs(p - z) < 2.6)) continue;
        S.box(HW + 0.05, H / 2, z, 0.3, H, 0.9, C.pillar);
        const k = pk[pi++ % pk.length];
        pt[k] = pt[k] || this._posterTex(k);
        const m = this._textPlane(pt[k], 0.62, 0.85);
        m.rotation.y = -Math.PI / 2;
        m.position.set(HW - 0.106, 1.62, z);
        this.scene.add(m);
      }

      // 後ろの壁（2年1組奥側）と消火栓
      S.box(0, H / 2, Z0 + 0.1, W + 0.6, H, 0.2, C.wall);
      S.box(0, 0.5, Z0 - 0.01, W, 1, 0.02, C.wain);
      S.box(1.3, 1.15, Z0 - 0.07, 0.55, 0.75, 0.12, 0xd63c3c);
      S.box(1.3, 1.25, Z0 - 0.14, 0.3, 0.3, 0.02, 0xf0c040, 0);

      // つきあたり：職員室の壁と看板
      const lx0 = -HW, lx1 = ENDX - DW / 2, rx0 = ENDX + DW / 2, rx1 = HW;
      S.box((lx0 + lx1) / 2, H / 2, ZEND - 0.1, lx1 - lx0, H, 0.2, C.wall);
      S.box((rx0 + rx1) / 2, H / 2, ZEND - 0.1, rx1 - rx0, H, 0.2, C.wall);
      S.box(ENDX, (DH + H) / 2, ZEND - 0.1, DW, H - DH, 0.2, C.wall);
      S.box((lx0 + lx1) / 2, 0.5, ZEND + 0.01, lx1 - lx0, 1, 0.02, C.wain);
      S.box((rx0 + rx1) / 2, 0.5, ZEND + 0.01, rx1 - rx0, 1, 0.02, C.wain);
      S.box(ENDX, DH + 0.06, ZEND + 0.03, DW + 0.14, 0.12, 0.06, C.frame);
      S.box(ENDX - DW / 2 - 0.04, DH / 2, ZEND + 0.03, 0.08, DH, 0.06, C.frame);
      S.box(ENDX + DW / 2 + 0.04, DH / 2, ZEND + 0.03, 0.08, DH, 0.06, C.frame);
      S.box(ENDX, 2.45, ZEND + 0.02, 1.32, 0.34, 0.04, 0x8a5a2c, 0);
      const et = this._textPlane(this._signTex('しょくいんしつ'), 1.26, 0.3);
      et.position.set(ENDX, 2.45, ZEND + 0.045);
      this.scene.add(et);

      // 2年1組と職員室の内装（ドア越しに見える暖かさ）
      this._buildClassroomInterior(S, LG);
      this._buildStaffInterior(S, LG);

      this.scene.add(new THREE.Mesh(S.geo(), this.MAT));
      this.scene.add(new THREE.Mesh(LG.geo(), new THREE.MeshBasicMaterial({ vertexColors: true })));

      // 開閉するドアパネルの作成
      const panelGeo = (() => {
        const g = new GB();
        g.box(0, 1, 0, 0.04, 2, 0.76, C.door);
        g.box(0, 1.42, 0, 0.05, 0.62, 0.54, C.glass, 0);
        g.box(0, 0.46, 0, 0.046, 0.5, 0.54, 0xb58852);
        g.box(0.03, 1, 0.3, 0.02, 0.14, 0.04, 0x555555, 0);
        return g.geo();
      })();
      const panelGeoX = (() => {
        const g = new GB();
        g.box(0, 1, 0, 0.76, 2, 0.04, C.door);
        g.box(0, 1.42, 0, 0.54, 0.62, 0.05, C.glass, 0);
        g.box(0, 0.46, 0, 0.54, 0.5, 0.046, 0xb58852);
        return g.geo();
      })();

      doorZs.forEach(z => {
        const a = new THREE.Mesh(panelGeo, this.MAT);
        const b = new THREE.Mesh(panelGeo, this.MAT);
        a.position.set(-HW - 0.08, 0, z + 0.375);
        b.position.set(-HW - 0.15, 0, z - 0.375);
        if (z === CLASS_DOOR) a.position.z = z + 0.375 - 0.68; // 2年1組のドアは開けておく
        this.scene.add(a, b);
        this.doors[z] = { z, a, b, o: z === CLASS_DOOR ? 0.93 : 0, end: false };
      });
      {
        const a = new THREE.Mesh(panelGeoX, this.MAT);
        const b = new THREE.Mesh(panelGeoX, this.MAT);
        a.position.set(ENDX - 0.375, 0, ZEND - 0.08);
        b.position.set(ENDX + 0.375, 0, ZEND - 0.15);
        this.scene.add(a, b);
        this.endDoor = { x: ENDX, a, b, o: 0, end: true };
      }
    }

    _buildClassroomInterior(S, LG) {
      const { x0, x1, z0, z1 } = CR;
      const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      S.box(xm, -0.01, zm, w, 0.02, d, 0xc49a62);
      S.box(xm, H + 0.05, zm, w + 0.4, 0.1, d + 0.4, C.ceil);
      S.box(xm, H / 2, z1 + 0.1, w + 0.4, H, 0.2, C.wall);
      S.box(xm, H / 2, z0 - 0.1, w + 0.4, H, 0.2, C.wall);
      S.box(x0 - 0.1, H / 2, zm, 0.2, H, d, C.wall);
      // 黒板
      S.box(-5.75, 1.55, z1 - 0.02, 3.9, 1.25, 0.04, 0x8a5a2c, 0);
      S.box(-5.75, 1.55, z1 - 0.045, 3.7, 1.1, 0.02, 0x2f5d4a, 0);
      for (let z = z1 - 1.6; z > z0; z -= 3) {
        LG.box(-5.5, H - 0.03, z, 1.4, 0.05, 0.4, 0xffffff, 0);
      }
      // 机
      for (const x of [-4.2, -5.8]) {
        for (const z of [-2.4, -5.0, -7.4]) {
          S.box(x, 0.68, z, 0.62, 0.04, 0.46, 0xd8b07a);
          S.box(x, 0.34, z, 0.56, 0.64, 0.4, 0x9a7a55);
        }
      }
    }

    _buildStaffInterior(S, LG) {
      const { x0, x1, z0, z1 } = SR;
      const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      S.box(xm, -0.01, zm, w, 0.02, d, 0xb4ab98);
      S.box(xm, H + 0.05, zm, w + 0.4, 0.1, d + 0.4, C.ceil);
      S.box(x0 - 0.1, H / 2, zm, 0.2, H, d + 0.4, C.wall);
      S.box(x1 + 0.1, H / 2, zm, 0.2, H, d + 0.4, C.wall);
      S.box(xm, H / 2, z0 - 0.1, w, H, 0.2, C.wall);
      LG.box(-1, H - 0.03, ZEND - 3, 1.4, 0.05, 0.4, 0xffffff, 0);
    }

    _buildSidePathAndAquarium(S, LG) {
      const { z0, z1, x0, zc } = SP;
      const x1 = -HW, len = x1 - x0, xm = (x0 + x1) / 2, w = z0 - z1;
      S.box(xm, -0.01, zc, len, 0.02, w, 0xb2b7bd);
      S.box(xm, H + 0.05, zc, len + 0.2, 0.1, w + 0.4, C.ceil);
      LG.box(-5.5, H - 0.03, zc, 1.4, 0.05, 0.4, 0xffffff, 0);
      S.box(-HW - WT / 2, 2.85, zc, WT, 0.3, w, C.wall);
      S.box(xm, H / 2, z0 + 0.1, len, H, 0.2, C.wall);
      S.box(xm, H / 2, z1 - 0.1, len, H, 0.2, C.wall);
      S.box(x0 - 0.1, H / 2, zc, 0.2, H, w + 0.4, C.wall);
      // 看板
      const pl = this._textPlane(this._signTex('せんせいの しょうこうぐち'), 1.8, 0.3);
      pl.rotation.y = Math.PI / 2;
      pl.position.set(x0 + 0.04, 2.5, zc);
      this.scene.add(pl);

      // 水槽台＆水槽本体
      const { x0: ax0, x1: ax1, zb, zf, y0, y1, xc, zc: azc, top } = AQ;
      const aw = ax1 - ax0, ad = zf - zb, ah = y1 - y0;
      S.box(xc, top - 0.02, SP.z1 + 0.34, aw + 0.4, 0.04, 0.68, 0xb08860);
      S.box(xc, top / 2, SP.z1 + 0.34, aw + 0.3, top - 0.04, 0.58, 0x9a7a55);
      S.box(xc, top + 0.03, azc, aw + 0.05, 0.06, ad + 0.05, 0x2a2a2a, 0);
      S.box(xc, y0 + 0.03, azc, aw - 0.01, 0.06, ad - 0.01, 0xd8c08a);
      S.box(xc, (y0 + y1) / 2, zb + 0.012, aw, ah, 0.01, 0x2f7fa8, 0);
      S.box(xc, y1 + 0.025, azc, aw + 0.05, 0.05, ad + 0.05, 0x2a2a2a, 0);
      LG.box(xc, y1 - 0.005, azc, aw * 0.7, 0.01, ad * 0.6, 0xe8f7ff, 0);

      // 水草
      [[-0.55, 0.25], [-0.1, 0.3], [0.35, 0.22], [0.7, 0.28]].forEach(([ox, hh]) => {
        S.box(xc + ox, y0 + 0.06 + hh / 2, zb + 0.14, 0.06, hh, 0.04, 0x3fa34d);
      });

      const wm = new THREE.Mesh(
        new THREE.BoxGeometry(aw - 0.02, ah - 0.06, ad - 0.02),
        new THREE.MeshBasicMaterial({ color: 0x6fc3ef, transparent: true, opacity: 0.26, depthWrite: false })
      );
      wm.position.set(xc, y0 + (ah - 0.06) / 2, azc);
      this.scene.add(wm);

      // 泳ぐ魚たち
      const fishCols = [0xff7f2a, 0xff5a36, 0xffb703, 0xff8fab, 0x4dabf7, 0xf8f9fa];
      const fishGroup = new THREE.Group();
      this.scene.add(fishGroup);
      this.fishGroup = fishGroup;

      for (let i = 0; i < 7; i++) {
        const fg = new GB();
        const col = fishCols[i % fishCols.length];
        fg.box(0, 0, 0, 0.05, 0.09, 0.17, col, 0);
        fg.box(0, 0, -0.12, 0.02, 0.1, 0.07, col, 0);
        const fm = new THREE.Mesh(fg.geo(), this.MAT);
        fm.scale.setScalar(0.85);
        fm.position.set(rand(ax0 + 0.15, ax1 - 0.15), rand(y0 + 0.14, y1 - 0.14), rand(zb + 0.1, zf - 0.1));
        fishGroup.add(fm);
        this.fish.push({
          m: fm,
          t: new V3(rand(ax0 + 0.15, ax1 - 0.15), rand(y0 + 0.14, y1 - 0.14), rand(zb + 0.1, zf - 0.1)),
          sp: rand(0.18, 0.3),
          ph: rand(0, 6)
        });
      }
      const bGeo = new THREE.BoxGeometry(0.025, 0.025, 0.025);
      const bMat = new THREE.MeshBasicMaterial({ color: 0xe8f7ff });
      for (let i = 0; i < 6; i++) {
        const bm = new THREE.Mesh(bGeo, bMat);
        bm.position.set(ax0 + 0.15, y0 + 0.15 + i * 0.06, zb + 0.1);
        fishGroup.add(bm);
        this.bubbles.push(bm);
      }
    }

    /* ============ 赤いポスト（折り返し地点） ============ */
    _buildPost() {
      this.post = new THREE.Group();
      this.post.position.set(POST_X, 0, POST_Z);

      const g = new GB();
      g.box(0, 0.05, 0, 0.66, 0.1, 0.56, 0x5a2a24);
      g.box(0, 0.64, 0, 0.58, 1.08, 0.48, 0xd8392f);
      g.box(0, 1.22, 0, 0.68, 0.1, 0.56, 0xc8322b);
      g.box(0, 1.31, 0, 0.56, 0.08, 0.44, 0xd8392f);
      g.box(0, 1.37, 0, 0.4, 0.05, 0.32, 0xd8392f);
      g.box(0, 1.06, 0.242, 0.36, 0.05, 0.02, 0x2a1a1a, 0);
      g.box(0, 0.56, 0.243, 0.48, 0.52, 0.005, 0x1c1414, 0);
      this.post.add(new THREE.Mesh(g.geo(), this.MAT));

      const postLabelTex = this._texCanvas(256, 64, (ctx, w, h) => {
        ctx.fillStyle = '#c8322b';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ffffff';
        this._fitText(ctx, 'てがみポスト', w - 20, 40);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('てがみポスト', w / 2, h / 2 + 2);
      });
      const lab = this._textPlane(postLabelTex, 0.46, 0.12);
      lab.position.set(0, 0.92, 0.246);
      this.post.add(lab);

      // 開閉する扉
      this.postDoor = new THREE.Group();
      const dg = new GB();
      dg.box(0.24, 0, 0.015, 0.48, 0.52, 0.03, 0xe04a3f);
      dg.box(0.42, 0, 0.036, 0.04, 0.12, 0.02, 0xf0d050, 0);
      this.postDoor.add(new THREE.Mesh(dg.geo(), this.MAT));
      this.postDoor.position.set(-0.24, 0.56, 0.248);
      this.post.add(this.postDoor);

      // 飛び出す封筒
      this.postEnv = new THREE.Mesh(this.ENV_GEO.n, this.MAT);
      this.postEnv.position.set(0, 0.54, 0.25);
      this.postEnv.visible = false;
      this.post.add(this.postEnv);

      // 発光グロー＆後光レイ
      this.glowMat = new THREE.SpriteMaterial({
        map: this._texCanvas(128, 128, ctx => {
          const gr = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
          gr.addColorStop(0, 'rgba(255,255,255,1)');
          gr.addColorStop(0.35, 'rgba(255,245,190,0.6)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = gr;
          ctx.fillRect(0, 0, 128, 128);
        }),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.glow = new THREE.Sprite(this.glowMat);
      this.glow.position.set(0.06, 0.58, 0.42);
      this.glow.scale.setScalar(0.3);
      this.post.add(this.glow);

      this.raysMat = new THREE.SpriteMaterial({
        map: this._texCanvas(256, 256, ctx => {
          ctx.translate(128, 128);
          for (let i = 0; i < 14; i++) {
            ctx.rotate((Math.PI * 2) / 14);
            const gr = ctx.createLinearGradient(0, 0, 0, -128);
            gr.addColorStop(0, 'rgba(255,255,255,0.95)');
            gr.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = gr;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(-15, -128);
            ctx.lineTo(15, -128);
            ctx.closePath();
            ctx.fill();
          }
        }),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.rays = new THREE.Sprite(this.raysMat);
      this.rays.position.set(0, 1.0, 0.58);
      this.rays.scale.setScalar(2.8);
      this.post.add(this.rays);

      const sh = new THREE.Mesh(this.SHADOW_GEO, this.SHADOW_MAT);
      sh.position.y = 0.012;
      this.post.add(sh);

      this.scene.add(this.post);
    }

    /* ============ すごろく3Dマス＆装飾 ============ */
    _makeTileTexture(tile) {
      const def = DATA.TILE_TYPES[tile.type];
      return this._texCanvas(256, 256, ctx => {
        // 丸角タイル背景
        ctx.clearRect(0, 0, 256, 256);
        const r = 34;
        ctx.beginPath();
        ctx.moveTo(r, 10);
        ctx.arcTo(246, 10, 246, 246, r);
        ctx.arcTo(246, 246, 10, 246, r);
        ctx.arcTo(10, 246, 10, 10, r);
        ctx.arcTo(10, 10, 246, 10, r);
        ctx.closePath();

        ctx.fillStyle = def.color;
        ctx.fill();
        ctx.lineWidth = 14;
        ctx.strokeStyle = def.border;
        ctx.stroke();

        // 内側の白いハイライト枠
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.strokeRect(24, 24, 208, 208);

        // 上部の番号バッジ
        const numText = tile.idx === 0 ? 'START / GOAL' : tile.idx === DATA.MAX_TILE ? 'POST' : String(tile.idx);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(56, 24, 144, 38, 16) : ctx.fillRect(56, 24, 144, 38);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${tile.idx === 0 ? 18 : 24}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(numText, 128, 44);

        // 中央アイコン
        ctx.font = '88px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
        ctx.fillText(def.icon, 128, 134);

        // 下部ラベル
        ctx.fillStyle = def.textColor;
        this._fitText(ctx, def.name, 200, 24);
        ctx.fillText(def.name, 128, 212);
      });
    }

    _buildBoardTiles() {
      const tileGeo = new THREE.BoxGeometry(1.56, 0.06, 1.56);
      const dotGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.02, 12);
      const dotMat = new THREE.MeshBasicMaterial({ color: 0xfff3bf });

      DATA.BOARD_TILES.forEach((tile, i) => {
        const def = DATA.TILE_TYPES[tile.type];
        const topTex = this._makeTileTexture(tile);
        const sideMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(def.border) });
        const topMat = new THREE.MeshLambertMaterial({ map: topTex });
        const mesh = new THREE.Mesh(tileGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
        mesh.position.set(tile.x, 0.03, tile.z);
        this.scene.add(mesh);
        this.tileMeshes.push({ mesh, baseY: 0.03, pulse: 0 });

        // 次のマスとの間に点線ステップを配置
        if (i < DATA.BOARD_TILES.length - 1) {
          const next = DATA.BOARD_TILES[i + 1];
          for (let s = 1; s <= 3; s++) {
            const k = s / 4;
            const d = new THREE.Mesh(dotGeo, dotMat);
            d.position.set(lerp(tile.x, next.x, k), 0.015, lerp(tile.z, next.z, k));
            this.scene.add(d);
          }
        }
      });

      // アクティブマス発光リング＆着地予想リング
      this.tileGlowRing = new THREE.Mesh(this.SHADOW_GEO, this.RING_MAT);
      this.tileGlowRing.scale.set(2.1, 1, 2.1);
      this.tileGlowRing.position.set(0, 0.07, -5);
      this.scene.add(this.tileGlowRing);

      this.targetRing = new THREE.Mesh(this.SHADOW_GEO, this.TARGET_RING_MAT);
      this.targetRing.scale.set(2.3, 1, 2.3);
      this.targetRing.visible = false;
      this.scene.add(this.targetRing);
    }

    _buildDecorations() {
      // スタート＆ゴール用のカラフルな旗ガーランド（2年1組前）
      const flagCols = [0xff6b6b, 0xffd43b, 0x51cf66, 0x339af0, 0xcc5de8, 0xff8fab];
      const fg = new GB();
      for (let i = 0; i < 9; i++) {
        const x = -1.6 + i * 0.4;
        const sag = Math.sin((i / 8) * Math.PI) * 0.22;
        fg.box(x, 2.68 - sag, -3.5, 0.24, 0.28, 0.03, flagCols[i % flagCols.length], 0);
        fg.box(x, 2.68 - sag, -153.8, 0.24, 0.28, 0.03, flagCols[(i + 2) % flagCols.length], 0);
      }
      this.scene.add(new THREE.Mesh(fg.geo(), this.MAT));

      // すずのま（マス14: z = -94）天井の3つの金のすず
      const bellGeo = (() => {
        const g = new GB();
        const rl = H - BELL_BOTTOM - 0.3;
        g.box(0, -rl / 2, 0, 0.035, rl, 0.035, 0xc0392b, 0);
        const y0 = -rl;
        g.box(0, y0 - 0.03, 0, 0.09, 0.06, 0.09, 0xd9a520);
        g.box(0, y0 - 0.12, 0, 0.18, 0.11, 0.18, 0xf2c14e);
        g.box(0, y0 - 0.23, 0, 0.26, 0.11, 0.26, 0xf2c14e);
        g.box(0, y0 - 0.31, 0, 0.32, 0.08, 0.32, 0xe0ae30);
        return g.geo();
      })();
      [[-0.65, -92.5], [0.6, -94.0], [-0.2, -95.5]].forEach(([bx, bz], i) => {
        const grp = new THREE.Group();
        grp.position.set(bx, H, bz);
        grp.add(new THREE.Mesh(bellGeo, this.MAT));
        this.scene.add(grp);
        this.bells.push({ g: grp, sw: 0, swv: 0, idx: i });
      });

      // こうちょうしつ前（マス18: z = -119.5）に校長先生を常駐配置
      this.kochoNpc = this._createVoxelPerson({
        kid: false,
        hair: 0xd0d0d0,
        style: 'gray',
        shirt: 0x2c3550,
        pants: 0x2c3550,
        glasses: true,
        tie: 0xc0392b
      });
      this.kochoNpc.g.position.set(-1.38, 0, -119.5);
      this.kochoNpc.setYaw(Math.PI / 2);
      this.scene.add(this.kochoNpc.g);

      // 2年1組の教室内に応援クラスメイトを4人配置
      const kidPresets = [
        { kid: true, hair: 0x2b1d14, style: 'short', shirt: 0x7bd389, pants: 0x3d5a80 },
        { kid: true, hair: 0x3a2416, style: 'bob', shirt: 0xffd166, skirt: 0x6a4c93 },
        { kid: true, hair: 0x20140e, style: 'pony', shirt: 0x9bb7ff, skirt: 0xc0392b },
        { kid: true, hair: 0x332211, style: 'spiky', shirt: 0xf4a261, pants: 0x264653 }
      ];
      [[-3.6, -3.8], [-3.6, -6.2], [-4.8, -4.5], [-4.8, -5.8]].forEach(([kx, kz], i) => {
        const p = this._createVoxelPerson(kidPresets[i]);
        p.g.position.set(kx, 0, kz);
        p.setYaw(Math.PI / 2);
        this.scene.add(p.g);
        this.classKids.push(p);
      });
    }

    /* ============ ボクセル人物ビルダー（プレイヤー6体＋NPC） ============ */
    _createVoxelPerson(o) {
      const k = !!o.kid;
      const legH = k ? 0.42 : 0.8;
      const legW = k ? 0.13 : 0.15;
      const legD = k ? 0.14 : 0.16;
      const tH = k ? 0.4 : 0.62;
      const tW = k ? 0.34 : 0.44;
      const tD = k ? 0.22 : 0.25;
      const hS = k ? 0.37 : 0.32;
      const aL = k ? 0.38 : 0.6;
      const aW = k ? 0.11 : 0.12;

      const B = new GB();
      const ty = legH + tH / 2;
      const hy = legH + tH + hS / 2;
      const fz = hS / 2;

      B.box(0, ty, 0, tW, tH, tD, o.shirt);
      if (o.skirt) B.box(0, legH - 0.03, 0, tW + 0.07, k ? 0.22 : 0.32, tD + 0.07, o.skirt);
      if (o.cape) B.box(0, ty - 0.02, -tD / 2 - 0.04, tW + 0.08, tH * 0.95, 0.05, o.cape, 0);
      if (o.tie) {
        B.box(0, ty + tH * 0.32, tD / 2 + 0.005, 0.16, 0.1, 0.01, 0xffffff, 0);
        B.box(0, ty + 0.04, tD / 2 + 0.009, 0.06, tH * 0.55, 0.01, o.tie, 0);
      }
      if (o.stripe) {
        B.box(0, ty + 0.02, tD / 2 + 0.006, tW * 0.9, 0.06, 0.01, 0xffffff, 0);
      }
      if (o.badge) {
        B.box(-0.08, ty + 0.08, tD / 2 + 0.007, 0.09, 0.06, 0.01, 0xffffff, 0);
      }

      // 顔
      B.box(0, hy, 0, hS, hS, hS, SKIN);
      if (o.glasses) {
        [-1, 1].forEach(s => {
          B.box(s * hS * 0.2, hy + 0.02, fz + 0.005, 0.11, 0.09, 0.008, 0x333333, 0);
          B.box(s * hS * 0.2, hy + 0.02, fz + 0.008, 0.085, 0.07, 0.008, 0xdfefff, 0);
        });
      }
      [-1, 1].forEach(s => {
        B.box(s * hS * 0.2, hy + 0.02, fz + 0.012, 0.045, 0.06, 0.01, 0x222222, 0);
        B.box(s * hS * 0.32, hy - 0.055, fz + 0.007, 0.055, 0.032, 0.008, 0xff9aa2, 0);
      });
      B.box(0, hy - 0.085, fz + 0.008, 0.08, 0.024, 0.01, 0xb84040, 0);

      // 髪・帽子・特徴アクセサリ
      const hr = o.hair;
      const top = hy + hS / 2;
      if (o.style === 'posthat') {
        // ぽすとんの赤い郵便ポスト型ハット！
        B.box(0, top + 0.04, 0, hS + 0.08, 0.08, hS + 0.08, 0xd8392f, 0);
        B.box(0, top + 0.16, 0, hS * 0.85, 0.2, hS * 0.85, 0xe5483f, 0);
        B.box(0, top + 0.27, 0, hS + 0.06, 0.06, hS + 0.06, 0xc8322b, 0);
        B.box(0, top + 0.17, hS * 0.44, 0.18, 0.04, 0.02, 0x2a1a1a, 0);
        B.box(0, top + 0.01, fz + 0.07, hS * 0.85, 0.03, 0.1, 0xc8322b, 0);
      } else if (o.style === 'gray') {
        B.box(0, top + 0.015, 0, hS * 0.7, 0.03, hS * 0.7, SKIN);
        B.box(0, hy + 0.03, -fz - 0.02, hS + 0.04, hS * 0.6, 0.05, hr);
        [-1, 1].forEach(s => B.box(s * (fz + 0.02), hy + 0.04, -0.02, 0.04, hS * 0.45, hS * 0.8, hr));
      } else {
        B.box(0, top + 0.03, 0, hS + 0.04, 0.07, hS + 0.04, hr);
        B.box(0, hy + 0.02, -fz - 0.02, hS + 0.04, hS * 0.78, 0.05, hr);
        B.box(0, top - 0.03, fz + 0.014, hS + 0.02, 0.07, 0.03, hr);
        const sh = o.style === 'bob' ? hS * 0.88 : hS * 0.5;
        [-1, 1].forEach(s => B.box(s * (fz + 0.02), top - sh / 2, -0.02, 0.04, sh, hS * 0.82, hr));
        if (o.style === 'pony') B.box(0, hy + 0.02, -fz - 0.11, 0.12, 0.24, 0.11, hr);
        if (o.style === 'spiky') {
          B.box(-0.09, top + 0.09, 0, 0.09, 0.08, 0.09, hr);
          B.box(0.08, top + 0.11, -0.04, 0.09, 0.09, 0.09, hr);
          B.box(0, top + 0.09, 0.09, 0.08, 0.07, 0.08, hr);
        }
        if (o.cap) {
          B.box(0, top + 0.06, 0, hS + 0.08, 0.1, hS + 0.08, o.cap, 0);
          B.box(0, top + 0.03, fz + 0.1, hS * 0.88, 0.03, 0.14, o.cap, 0);
        }
        if (o.ribbon) {
          B.box(-0.11, top + 0.1, 0.04, 0.14, 0.1, 0.06, o.ribbon, 0);
          B.box(0.11, top + 0.1, 0.04, 0.14, 0.1, 0.06, o.ribbon, 0);
          B.box(0, top + 0.1, 0.05, 0.07, 0.07, 0.07, 0xffd166, 0);
        }
        if (o.starPin) {
          B.box(0.14, top + 0.04, fz + 0.02, 0.09, 0.09, 0.04, 0xffd43b, 0);
        }
      }

      const A = new GB();
      A.box(0, -aL * 0.35, 0, aW, aL * 0.7, aW, o.shirt);
      if (o.armband) A.box(0, -aL * 0.22, 0, aW + 0.018, 0.08, aW + 0.018, 0xffd43b, 0);
      A.box(0, -aL * 0.85, 0, aW * 0.95, aL * 0.3, aW * 0.95, SKIN);

      const Lg = new GB();
      const lc = o.skirt ? SKIN : o.pants;
      Lg.box(0, -legH * 0.45, 0, legW, legH * 0.9, legD, lc);
      Lg.box(0, -legH + 0.05, 0.02, legW + 0.02, 0.1, legD + 0.06, 0xffffff, 0);

      const g = new THREE.Group();
      g.add(new THREE.Mesh(B.geo(), this.MAT));
      const aLMesh = new THREE.Mesh(A.geo(), this.MAT);
      const aRMesh = new THREE.Mesh(A.geo(), this.MAT);
      const lLMesh = new THREE.Mesh(Lg.geo(), this.MAT);
      const lRMesh = new THREE.Mesh(Lg.geo(), this.MAT);
      const sy = legH + tH - 0.03;
      const sx = tW / 2 + aW / 2;
      aLMesh.position.set(sx, sy, 0);
      aRMesh.position.set(-sx, sy, 0);
      lLMesh.position.set(legW * 0.6, legH, 0);
      lRMesh.position.set(-legW * 0.6, legH, 0);

      const sh = new THREE.Mesh(this.SHADOW_GEO, this.SHADOW_MAT);
      sh.scale.setScalar(k ? 0.65 : 0.8);
      sh.position.y = 0.02;

      // プレイヤーが持つ手紙メッシュ（取得後に表示）
      const heldLetter = new THREE.Mesh(this.ENV_GEO.n, this.MAT);
      heldLetter.position.set(0, legH + tH * 0.5, tD / 2 + 0.2);
      heldLetter.scale.setScalar(1.1);
      heldLetter.visible = false;

      // プレイヤー足元カラーリング
      const ringGeo = new THREE.RingGeometry(0.28, 0.37, 24).rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: o.ringColor || 0xffffff,
        transparent: true,
        opacity: o.ringColor ? 0.85 : 0,
        side: THREE.DoubleSide
      });
      const footRing = new THREE.Mesh(ringGeo, ringMat);
      footRing.position.y = 0.04;

      g.add(aLMesh, aRMesh, lLMesh, lRMesh, sh, heldLetter, footRing);
      if (o.tall) g.scale.setScalar(o.tall);

      const person = {
        g,
        aL: aLMesh,
        aR: aRMesh,
        lL: lLMesh,
        lR: lRMesh,
        heldLetter,
        footRing,
        h: (legH + tH + hS) * (o.tall || 1),
        anim: 'idle',
        at: 0,
        ph: Math.random() * 6,
        yaw: 0,
        extraY: 0,
        setYaw(a) {
          this.yaw = a;
          g.rotation.y = a;
        },
        play(a) {
          this.anim = a;
          this.at = 0;
        },
        setLetter(tier) {
          if (!tier) {
            heldLetter.visible = false;
          } else {
            heldLetter.geometry = this._envGeo ? this._envGeo[tier] : heldLetter.geometry;
            heldLetter.visible = true;
          }
        },
        update(dt, T) {
          this.at += dt;
          this.ph += dt * 4;
          let lift = 0;
          let tiltX = 0;
          if (this.anim === 'hop' || this.anim === 'walk') {
            const sw = Math.sin(this.at * 16) * 0.85;
            lLMesh.rotation.x = sw;
            lRMesh.rotation.x = -sw;
            aLMesh.rotation.set(-sw * 0.8, 0, 0.2);
            aRMesh.rotation.set(sw * 0.8, 0, -0.2);
          } else if (this.anim === 'cheer') {
            lift = Math.abs(Math.sin(this.at * 8)) * 0.28;
            aLMesh.rotation.set(0, 0, 2.5 + Math.sin(this.at * 14) * 0.3);
            aRMesh.rotation.set(0, 0, -2.5 - Math.sin(this.at * 14) * 0.3);
            lLMesh.rotation.x = lRMesh.rotation.x = 0;
          } else if (this.anim === 'hi5') {
            lift = Math.max(0, Math.sin(this.at * 9)) * 0.18;
            aLMesh.rotation.set(-2.7, 0, 0);
            aRMesh.rotation.set(-2.7, 0, 0);
          } else if (this.anim === 'wave') {
            aRMesh.rotation.set(0, 0, -2.5 + Math.sin(this.at * 12) * 0.35);
            aLMesh.rotation.set(0, 0, 0);
            lLMesh.rotation.x = lRMesh.rotation.x = 0;
          } else if (this.anim === 'bow') {
            tiltX = Math.sin(Math.min(1, this.at / 0.8) * Math.PI) * 0.35;
          } else if (this.anim === 'slip') {
            g.rotation.y += dt * 13;
            aLMesh.rotation.set(0, 0, 2.2);
            aRMesh.rotation.set(0, 0, -2.2);
            lift = Math.abs(Math.sin(this.at * 10)) * 0.2;
          } else if (this.anim === 'fly') {
            aLMesh.rotation.set(0, 0, 1.5);
            aRMesh.rotation.set(0, 0, -1.5);
            lLMesh.rotation.x = 0.4;
            lRMesh.rotation.x = 0.4;
          } else {
            // idle
            lLMesh.rotation.x = damp(lLMesh.rotation.x, 0, 10, dt);
            lRMesh.rotation.x = damp(lRMesh.rotation.x, 0, 10, dt);
            aLMesh.rotation.set(Math.sin(this.ph * 0.7) * 0.08, 0, 0.06);
            aRMesh.rotation.set(-Math.sin(this.ph * 0.7) * 0.08, 0, -0.06);
          }
          if (heldLetter.visible) {
            aLMesh.rotation.set(-0.9, 0, -0.15);
            aRMesh.rotation.set(-0.9, 0, 0.15);
            heldLetter.position.y = legH + tH * 0.52 + Math.sin(T * 5) * 0.03;
          }
          g.position.y = this.extraY + lift;
          g.rotation.x = tiltX;
        }
      };
      person._envGeo = this.ENV_GEO;
      return person;
    }

    /* ============ プレイヤー配置とオフセット計算 ============ */
    setupPlayers(playerList) {
      // 既存プレイヤー削除
      this.players.forEach(p => this.scene.remove(p.avatar.g));
      this.players = [];
      this.playerLabels.forEach(el => el.remove());
      this.playerLabels = [];

      playerList.forEach((p, idx) => {
        const ch = DATA.CHAR_BY_ID[p.charId];
        const voxelCfg = Object.assign({}, ch.voxel, { ringColor: ch.colorHex });
        const avatar = this._createVoxelPerson(voxelCfg);
        this.scene.add(avatar.g);

        // 頭上ネームラベル（HTMLオーバーレイ）
        const lbl = document.createElement('div');
        lbl.className = 'p3d-label';
        lbl.style.setProperty('--pcol', ch.color);
        lbl.innerHTML = `<span class="p3d-tag">${p.name}</span><span class="p3d-icons"></span>`;
        this.overlayEl.appendChild(lbl);
        this.playerLabels.push(lbl);

        this.players.push({
          idx,
          charId: p.charId,
          color: ch.color,
          avatar,
          label: lbl,
          tile: p.tile,
          hasLetter: false,
          letterTier: null
        });
      });

      this.syncAllPlayerPositions(playerList, true);
    }

    /**
     * 同じマスにいるプレイヤーが重ならないように綺麗に並べる座標を返す
     */
    _getSlotCoords(tileIdx, playerIdx, playerList) {
      const tile = DATA.BOARD_TILES[clamp(tileIdx, 0, DATA.MAX_TILE)];
      const same = playerList.filter(p => p.tile === tileIdx);
      const order = same.findIndex(p => p.idx === playerIdx);
      const count = same.length;
      let ox = 0, oz = 0;
      if (count === 2) {
        ox = order === 0 ? -0.48 : 0.48;
      } else if (count >= 3) {
        const offs = [[-0.55, 0.28], [0.55, 0.28], [0, -0.34]];
        const o = offs[order % 3];
        ox = o[0];
        oz = o[1];
      }
      return new V3(tile.x + ox, 0.06, tile.z + oz);
    }

    syncAllPlayerPositions(playerList, instant) {
      playerList.forEach(p => {
        const wp = this.players[p.idx];
        if (!wp) return;
        wp.tile = p.tile;
        const pos = this._getSlotCoords(p.tile, p.idx, playerList);
        const dirYaw = p.hasLetter ? 0 : Math.PI; // 行き(-Z)はMath.PI、帰り(+Z)は0
        wp.avatar.setLetter(p.hasLetter ? p.letterTier || 'n' : null);

        // 頭上アイコン更新
        const icons = [];
        if (p.hasLetter) icons.push(p.letterTier === 'r' ? '🌈✉️' : p.letterTier === 'g' ? '✨✉️' : '✉️');
        if (p.shield) icons.push('🛡️');
        wp.label.querySelector('.p3d-icons').textContent = icons.join(' ');

        if (instant) {
          wp.avatar.g.position.set(pos.x, pos.y, pos.z);
          wp.avatar.extraY = pos.y;
          wp.avatar.setYaw(dirYaw);
        } else {
          const sx = wp.avatar.g.position.x;
          const sz = wp.avatar.g.position.z;
          this.addTween(0.28, k => {
            wp.avatar.g.position.x = lerp(sx, pos.x, k);
            wp.avatar.g.position.z = lerp(sz, pos.z, k);
          });
          wp.avatar.setYaw(dirYaw);
        }
      });
    }

    /* ============ ドア・ツイン・エフェクト ============ */
    addTween(dur, onUpdate) {
      return new Promise(resolve => {
        this.tweens.push({ t: 0, d: Math.max(0.01, dur), fn: onUpdate, cb: resolve });
      });
    }

    openDoor(doorZ, on) {
      const d = doorZ === 'end' ? this.endDoor : this.doors[doorZ];
      if (!d) return;
      const from = d.o;
      const to = on ? 1 : 0;
      if (from === to) return;
      this.addTween(0.35, k => {
        d.o = lerp(from, to, easeInOut(k));
        if (d.end) d.a.position.x = d.x - 0.375 + 0.72 * d.o;
        else d.a.position.z = d.z + 0.375 - 0.72 * d.o;
      });
    }

    /* ============ 3D紙吹雪 ============ */
    _initConfetti() {
      const N = 180;
      this.ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
      this._m = new THREE.Matrix4();
      this._q = new THREE.Quaternion();
      this._e = new THREE.Euler();
      this._one = new V3(1, 1, 1);

      this.confMesh = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(0.09, 0.06),
        new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
        N
      );
      this.confMesh.frustumCulled = false;
      const cols = [0xff6b8b, 0xffd43b, 0x69db7c, 0x4dabf7, 0xcc5de8, 0xffffff, 0xff922b];
      const cc = new THREE.Color();
      for (let i = 0; i < N; i++) {
        this.confettiPool.push({ a: false, p: new V3(), v: new V3(), r: new V3(), rv: new V3(), t: 0 });
        this.confMesh.setColorAt(i, cc.set(pick(cols)));
        this.confMesh.setMatrixAt(i, this.ZERO_M);
      }
      this.scene.add(this.confMesh);
    }

    spawnConfetti(pos, count) {
      let c = 0;
      for (const f of this.confettiPool) {
        if (c >= count) break;
        if (f.a) continue;
        f.a = true;
        f.t = 0;
        f.p.set(pos.x + rand(-0.35, 0.35), pos.y, pos.z + rand(-0.35, 0.35));
        f.v.set(rand(-2.4, 2.4), rand(2.4, 5.2), rand(-2.4, 2.4));
        f.r.set(rand(0, 6), rand(0, 6), rand(0, 6));
        f.rv.set(rand(-10, 10), rand(-10, 10), rand(-10, 10));
        c++;
      }
      this.confettiDirty = true;
    }

    /* ============ 3Dサイコロ転がし演出 ============ */
    async rollDice3D(playerIdx, values, style, onBounceSfx) {
      // 古いサイコロを消す
      this.clearDice();

      const wp = this.players[playerIdx];
      const basePos = wp ? wp.avatar.g.position.clone() : new V3(0, 0, -5);
      const forwardSign = wp && wp.avatar.yaw === 0 ? 1 : -1;
      const mats = this.DICE_MATS[style || 'normal'];
      const diceGeo = new THREE.BoxGeometry(0.56, 0.56, 0.56);

      const diceList = values.map((val, i) => {
        const mesh = new THREE.Mesh(diceGeo, mats);
        const offsetX = values.length > 1 ? (i === 0 ? -0.45 : 0.45) : 0;
        const startPos = new V3(basePos.x + offsetX * 0.4, 1.55, basePos.z + forwardSign * 0.6);
        const landPos = new V3(clamp(basePos.x + offsetX, -1.35, 1.35), 0.34, clamp(basePos.z + forwardSign * 2.1, ZEND + 2, Z0 - 1.5));
        mesh.position.copy(startPos);
        this.diceGroup.add(mesh);

        const targetEuler = this._diceTargetEuler(val);
        const targetQ = new THREE.Quaternion().setFromEuler(targetEuler);
        const spinEuler = new THREE.Euler(rand(10, 15), rand(8, 14), rand(8, 14));
        return { mesh, startPos, landPos, targetQ, spinEuler, val };
      });
      this.activeDice = diceList;

      // カメラをサイコロが少し見やすい位置へ
      const midZ = diceList[0].landPos.z;
      this.setCustomCamera(
        new V3(clamp(basePos.x * 0.4, -0.7, 0.7), 2.15, basePos.z - forwardSign * 2.6),
        new V3(basePos.x * 0.3, 0.55, midZ)
      );

      let bounceCount = 0;
      const dur = 1.05;
      await this.addTween(dur, k => {
        // 3回バウンドする高さ曲線
        let h;
        if (k < 0.48) {
          const u = k / 0.48;
          h = Math.sin(u * Math.PI) * 1.45;
        } else if (k < 0.78) {
          if (bounceCount < 1) { bounceCount = 1; onBounceSfx && onBounceSfx(1); }
          const u = (k - 0.48) / 0.3;
          h = Math.sin(u * Math.PI) * 0.62;
        } else {
          if (bounceCount < 2) { bounceCount = 2; onBounceSfx && onBounceSfx(2); }
          const u = (k - 0.78) / 0.22;
          h = Math.sin(u * Math.PI) * 0.22;
        }

        diceList.forEach(d => {
          const xzT = Math.min(1, k / 0.86);
          d.mesh.position.x = lerp(d.startPos.x, d.landPos.x, easeInOut(xzT));
          d.mesh.position.z = lerp(d.startPos.z, d.landPos.z, easeInOut(xzT));
          d.mesh.position.y = d.landPos.y + h;

          if (k < 0.72) {
            d.mesh.rotation.set(d.spinEuler.x * k, d.spinEuler.y * k, d.spinEuler.z * k);
          } else {
            const blend = (k - 0.72) / 0.28;
            const curQ = new THREE.Quaternion().setFromEuler(
              new THREE.Euler(d.spinEuler.x * 0.72, d.spinEuler.y * 0.72, d.spinEuler.z * 0.72)
            );
            d.mesh.quaternion.copy(curQ).slerp(d.targetQ, easeInOut(blend));
          }
        });
      });

      // ピタッと拡大ポップ＆紙吹雪ちょっと
      diceList.forEach(d => {
        d.mesh.quaternion.copy(d.targetQ);
        d.mesh.position.y = d.landPos.y;
        this.spawnConfetti(new V3(d.landPos.x, 0.7, d.landPos.z), 16);
      });
      await this.addTween(0.24, k => {
        const s = 1 + Math.sin(k * Math.PI) * 0.28;
        diceList.forEach(d => d.mesh.scale.setScalar(s));
      });
    }

    clearDice() {
      while (this.diceGroup.children.length) {
        this.diceGroup.remove(this.diceGroup.children[0]);
      }
      this.activeDice = [];
    }

    /* ============ 1マスジャンプ移動演出 ============ */
    async movePlayerStep(playerIdx, fromTileIdx, toTileIdx, playerList, isBackward) {
      const wp = this.players[playerIdx];
      if (!wp) return;

      const startPos = wp.avatar.g.position.clone();
      const endPos = this._getSlotCoords(toTileIdx, playerIdx, playerList);
      const dz = endPos.z - startPos.z;
      const moveYaw = dz < -0.05 ? Math.PI : dz > 0.05 ? 0 : wp.avatar.yaw;
      if (!isBackward) wp.avatar.setYaw(moveYaw);
      wp.avatar.play(isBackward ? 'slip' : 'hop');

      this.setFollowPlayer(playerIdx);

      await this.addTween(0.32, k => {
        wp.avatar.g.position.x = lerp(startPos.x, endPos.x, k);
        wp.avatar.g.position.z = lerp(startPos.z, endPos.z, k);
        wp.avatar.extraY = 0.06 + Math.sin(k * Math.PI) * 0.62;
      });

      wp.avatar.extraY = 0.06;
      wp.avatar.g.position.copy(endPos);
      wp.avatar.play('idle');

      // 着地タイルをポンッと沈ませて光らせる
      const tm = this.tileMeshes[toTileIdx];
      if (tm) tm.pulse = 1;
      const tile = DATA.BOARD_TILES[toTileIdx];
      this.tileGlowRing.position.set(tile.x, 0.07, tile.z);
    }

    /* ============ ギミック3D演出群 ============ */
    async playPaperPlaneFly(playerIdx, fromTileIdx, toTileIdx, playerList) {
      const wp = this.players[playerIdx];
      if (!wp) return;
      const startPos = wp.avatar.g.position.clone();
      const endPos = this._getSlotCoords(toTileIdx, playerIdx, playerList);
      const goingPost = endPos.z < startPos.z;

      const plane = new THREE.Mesh(this.PLANE_GEO, this.MAT);
      plane.position.set(startPos.x, 0.8, startPos.z);
      plane.rotation.y = goingPost ? Math.PI : 0;
      this.scene.add(plane);

      wp.avatar.setYaw(goingPost ? Math.PI : 0);
      wp.avatar.play('fly');
      this.setFollowPlayer(playerIdx);

      await this.addTween(1.25, k => {
        const ek = easeInOut(k);
        const x = lerp(startPos.x, endPos.x, ek) + Math.sin(k * Math.PI * 3) * 0.25;
        const z = lerp(startPos.z, endPos.z, ek);
        const y = 0.06 + Math.sin(k * Math.PI) * 1.45;
        plane.position.set(x, y + 0.12, z);
        plane.rotation.z = Math.sin(k * Math.PI * 3) * 0.22;
        wp.avatar.g.position.x = x;
        wp.avatar.g.position.z = z;
        wp.avatar.extraY = y + 0.22;
        if (Math.random() < 0.45) this.spawnConfetti(new V3(x, y + 0.3, z), 2);
      });

      this.scene.remove(plane);
      wp.avatar.extraY = 0.06;
      wp.avatar.g.position.copy(endPos);
      wp.avatar.play('cheer');
      this.spawnConfetti(new V3(endPos.x, 1.0, endPos.z), 35);
      await this.addTween(0.45, () => {});
      wp.avatar.play('idle');
    }

    async playFriendHi5(tileIdx, playerIdx) {
      const tile = DATA.BOARD_TILES[tileIdx];
      const dz = tile.doorZ || tile.z;
      const wp = this.players[playerIdx];
      if (tile.doorZ) this.openDoor(tile.doorZ, true);

      const npc = this._createVoxelPerson({
        kid: true,
        hair: 0x3b2416,
        style: pick(['short', 'bob', 'pony']),
        shirt: pick([0x7bd389, 0xffd166, 0xff8fab, 0x9bb7ff]),
        pants: 0x3d5a80
      });
      npc.g.position.set(-HW - 0.7, 0, dz);
      npc.setYaw(Math.PI / 2);
      this.scene.add(npc.g);
      this.tempNpcs.push(npc);

      await this.addTween(0.45, k => {
        npc.g.position.x = lerp(-HW - 0.7, -HW + 0.65, easeOutBack(k));
      });
      npc.play('hi5');
      if (wp) wp.avatar.play('hi5');
      this.spawnConfetti(new V3(tile.x, 1.2, tile.z), 38);
      await this.addTween(0.7, () => {});

      await this.addTween(0.35, k => {
        npc.g.position.x = lerp(-HW + 0.65, -HW - 0.8, k);
      });
      this.scene.remove(npc.g);
      this.tempNpcs = this.tempNpcs.filter(n => n !== npc);
      if (tile.doorZ) this.openDoor(tile.doorZ, false);
      if (wp) wp.avatar.play('idle');
    }

    spawnTeacherNpc(tileIdx) {
      const tile = DATA.BOARD_TILES[tileIdx];
      const dz = tile.doorZ || tile.z;
      if (tile.doorZ) this.openDoor(tile.doorZ, true);

      const npc = this._createVoxelPerson({
        kid: false,
        hair: 0x2a201b,
        style: 'short',
        shirt: 0x5c85bd,
        pants: 0x383e4a,
        glasses: true
      });
      npc.g.position.set(-HW - 0.7, 0, dz);
      npc.setYaw(Math.PI / 2);
      this.scene.add(npc.g);
      this.tempNpcs.push(npc);

      const exc = new THREE.Sprite(this.EXC_MAT);
      exc.scale.set(0.55, 0.55, 0.55);
      exc.position.set(-HW + 0.65, 2.25, dz);
      this.scene.add(exc);

      this.addTween(0.4, k => {
        npc.g.position.x = lerp(-HW - 0.7, -HW + 0.65, easeOutBack(k));
      });

      // 先生とプレイヤーが見えるアングルに寄る
      this.setCustomCamera(
        new V3(1.15, 1.55, tile.z + 2.9),
        new V3(-0.7, 1.15, dz)
      );

      this._activeTeacher = { npc, exc, doorZ: tile.doorZ };
    }

    setTeacherLook(looking) {
      if (!this._activeTeacher) return;
      const { npc, exc } = this._activeTeacher;
      npc.setYaw(looking ? Math.PI / 2 : -Math.PI / 2);
      exc.visible = looking;
    }

    async dismissTeacher() {
      if (!this._activeTeacher) return;
      const { npc, exc, doorZ } = this._activeTeacher;
      this._activeTeacher = null;
      this.scene.remove(exc);
      await this.addTween(0.35, k => {
        npc.g.position.x = lerp(-HW + 0.65, -HW - 0.9, k);
      });
      this.scene.remove(npc.g);
      this.tempNpcs = this.tempNpcs.filter(n => n !== npc);
      if (doorZ) this.openDoor(doorZ, false);
    }

    async playSlipAnim(playerIdx) {
      const wp = this.players[playerIdx];
      if (!wp) return;
      wp.avatar.play('slip');
      this.camShake = 0.25;
      await this.addTween(0.65, () => {});
      wp.avatar.play('idle');
      wp.avatar.g.rotation.y = wp.avatar.yaw;
    }

    async playHazardAnim(tileIdx, sub, playerIdx, dodged) {
      const tile = DATA.BOARD_TILES[tileIdx];
      const wp = this.players[playerIdx];
      if (tile.doorZ) this.openDoor(tile.doorZ, true);

      const isBall = sub === 'ball';
      const obj = isBall
        ? new THREE.Mesh(this.BALL_GEO, this.BALL_MAT)
        : new THREE.Mesh(this.CART_GEO, this.MAT);
      const startX = -HW - 0.5;
      const z = tile.z;
      obj.position.set(startX, isBall ? 0.35 : 0, z);
      obj.rotation.y = Math.PI / 2;
      this.scene.add(obj);

      await this.addTween(0.7, k => {
        obj.position.x = lerp(startX, HW + 0.8, k);
        if (isBall) obj.position.y = 0.28 + Math.abs(Math.sin(k * Math.PI * 3)) * 0.55;
        if (wp) {
          if (dodged && k > 0.2 && k < 0.78) {
            const u = (k - 0.2) / 0.58;
            wp.avatar.extraY = 0.06 + Math.sin(u * Math.PI) * 1.1;
          } else if (!dodged && k > 0.42 && k < 0.65) {
            wp.avatar.play('slip');
            this.camShake = 0.3;
          }
        }
      });

      this.scene.remove(obj);
      if (tile.doorZ) this.openDoor(tile.doorZ, false);
      if (wp) {
        wp.avatar.extraY = 0.06;
        wp.avatar.play(dodged ? 'cheer' : 'idle');
        if (dodged) {
          this.spawnConfetti(new V3(tile.x, 1.1, tile.z), 30);
          await this.addTween(0.4, () => {});
        }
        wp.avatar.play('idle');
      }
    }

    ringBell(bellIdx, playerIdx) {
      const b = this.bells[bellIdx % this.bells.length];
      if (b) b.swv = 9;
      const wp = this.players[playerIdx];
      if (wp) {
        this.addTween(0.26, k => {
          wp.avatar.extraY = 0.06 + Math.sin(k * Math.PI) * 0.95;
        }).then(() => {
          wp.avatar.extraY = 0.06;
        });
        this.spawnConfetti(new V3(b.g.position.x, BELL_BOTTOM, b.g.position.z), 16);
      }
    }

    async playKochoGreet(playerIdx) {
      const wp = this.players[playerIdx];
      this.kochoNpc.play('bow');
      if (wp) wp.avatar.play('cheer');
      this.setCustomCamera(
        new V3(1.15, 1.5, -116.5),
        new V3(-0.6, 1.1, -119.5)
      );
      this.spawnConfetti(new V3(-0.5, 1.4, -119.5), 45);
      await this.addTween(0.95, () => {});
      this.kochoNpc.play('idle');
      if (wp) wp.avatar.play('idle');
    }

    async playAquariumFeed() {
      // カメラを横道の水槽前に寄せて魚にエサやり！
      this.setCustomCamera(
        new V3(-4.2, 1.5, -146.9),
        new V3(AQ.xc, 1.08, AQ.zc)
      );
      this.aquariumFeedTimer = 3.2;
      const fGeo = new THREE.BoxGeometry(0.03, 0.02, 0.03);
      const fMat = new THREE.MeshBasicMaterial({ color: 0xffd43b });
      for (let i = 0; i < 12; i++) {
        const m = new THREE.Mesh(fGeo, fMat);
        m.position.set(rand(AQ.x0 + 0.2, AQ.x1 - 0.2), AQ.y1 - 0.06, rand(AQ.zb + 0.1, AQ.zf - 0.1));
        this.fishGroup.add(m);
        this.foodItems.push({ m, vy: rand(0.05, 0.1), t: 0 });
      }
      this.spawnConfetti(new V3(AQ.xc, 1.5, AQ.zf + 0.2), 30);
      await this.addTween(1.3, () => {});
    }

    /* ============ ポスト開封ドキドキ演出 ============ */
    focusPostCamera() {
      this.setCustomCamera(
        new V3(POST_X - 0.35, 1.32, POST_Z + 2.45),
        new V3(POST_X, 0.85, POST_Z)
      );
    }

    async postTapStage(tapNum, tier) {
      const targetAngle = [-0.22, -0.46, -0.6][tapNum - 1] || -0.6;
      const fromAngle = this.postDoor.rotation.y;
      const glowCol = tier === 'r' ? 0xff9ad5 : tier === 'g' ? 0xffc83a : 0xfff2c0;
      this.glowMat.color.set(glowCol);
      const fromOp = this.glowMat.opacity;
      const toOp = (tapNum / 3) * (tier === 'r' ? 1 : tier === 'g' ? 0.9 : 0.65);

      await this.addTween(0.32, k => {
        this.postDoor.rotation.y = lerp(fromAngle, targetAngle, k);
        this.post.rotation.z = Math.sin(k * Math.PI * 5) * 0.045 * (1 - k);
        this.glowMat.opacity = lerp(fromOp, toOp, k);
        this.glow.scale.setScalar(0.35 + tapNum * 0.24);
      });
      this.post.rotation.z = 0;
    }

    async revealPostLetter(tier) {
      this.raysOn = true;
      this.raysRainbow = tier === 'r';
      this.raysMat.color.set(tier === 'g' ? 0xffc83a : 0xfff2c0);

      this.postEnv.geometry = this.ENV_GEO[tier];
      this.postEnv.visible = true;
      this.postEnv.position.set(0, 0.56, 0.25);

      const fromAngle = this.postDoor.rotation.y;
      await this.addTween(0.75, k => {
        this.postDoor.rotation.y = lerp(fromAngle, -1.95, easeOutBack(k));
        this.raysMat.opacity = k * 0.8;
        this.postEnv.position.set(0, 0.56 + k * 0.58, 0.25 + k * 0.45);
        this.postEnv.rotation.y = k * Math.PI * 4;
      });

      this.spawnConfetti(new V3(POST_X, 1.35, POST_Z + 0.5), tier === 'r' ? 150 : tier === 'g' ? 110 : 80);
    }

    async closePostReset() {
      const fromAngle = this.postDoor.rotation.y;
      await this.addTween(0.45, k => {
        this.postDoor.rotation.y = lerp(fromAngle, 0, k);
        this.raysMat.opacity = Math.max(0, 0.8 * (1 - k));
        this.glowMat.opacity = Math.max(0, this.glowMat.opacity * (1 - k));
      });
      this.raysOn = false;
      this.raysRainbow = false;
      this.postEnv.visible = false;
      this.postEnv.rotation.set(0, 0, 0);
    }

    /* ============ ゴール大祝福演出 ============ */
    async playGoalCelebration(winnerIdx) {
      const wp = this.players[winnerIdx];
      this.setCustomCamera(
        new V3(1.1, 1.65, -2.0),
        new V3(-0.6, 0.9, -5.2)
      );
      if (wp) {
        wp.avatar.setYaw(0.4);
        wp.avatar.play('cheer');
      }
      this.classKids.forEach((kid, i) => {
        const sx = kid.g.position.x;
        const sz = kid.g.position.z;
        const tx = -1.4 + (i % 2) * 0.55;
        const tz = -4.2 - i * 0.55;
        this.addTween(0.55, k => {
          kid.g.position.x = lerp(sx, tx, easeOutBack(k));
          kid.g.position.z = lerp(sz, tz, easeOutBack(k));
        });
        kid.play('cheer');
      });

      for (let burst = 0; burst < 3; burst++) {
        this.spawnConfetti(new V3(rand(-0.8, 0.8), 1.8, -5 + rand(-0.8, 0.8)), 70);
        await this.addTween(0.45, () => {});
      }
    }

    resetClassKids() {
      [[-3.6, -3.8], [-3.6, -6.2], [-4.8, -4.5], [-4.8, -5.8]].forEach(([kx, kz], i) => {
        const kid = this.classKids[i];
        if (!kid) return;
        kid.g.position.set(kx, 0, kz);
        kid.setYaw(Math.PI / 2);
        kid.play('idle');
      });
    }

    /* ============ カメラ制御 ============ */
    setCameraMode(mode) {
      this.camMode = mode;
    }

    setFollowPlayer(idx) {
      this.camState = 'player';
      this.camFocusPlayer = idx;
    }

    setCustomCamera(pos, look) {
      this.camState = 'custom';
      this.camTargetPos.copy(pos);
      this.camTargetLook.copy(look);
    }

    setTitleCamera() {
      this.camState = 'title';
    }

    showTargetTile(tileIdx) {
      if (tileIdx === null || tileIdx === undefined) {
        this.targetRing.visible = false;
        return;
      }
      const t = DATA.BOARD_TILES[clamp(tileIdx, 0, DATA.MAX_TILE)];
      this.targetRing.position.set(t.x, 0.08, t.z);
      this.targetRing.visible = true;
    }

    highlightTile(tileIdx) {
      const t = DATA.BOARD_TILES[clamp(tileIdx, 0, DATA.MAX_TILE)];
      this.tileGlowRing.position.set(t.x, 0.07, t.z);
    }

    resize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.fov = w < h ? 70 : 58;
      this.camera.updateProjectionMatrix();
    }

    /* ============ 毎フレーム更新 ============ */
    update(dt) {
      this.time += dt;
      const T = this.time;

      // Tween更新
      for (let i = this.tweens.length - 1; i >= 0; i--) {
        const tw = this.tweens[i];
        tw.t += dt;
        const k = Math.min(1, tw.t / tw.d);
        if (tw.fn) tw.fn(k);
        if (k >= 1) {
          this.tweens.splice(i, 1);
          if (tw.cb) tw.cb();
        }
      }

      // タイル振動＆リング回転
      this.tileMeshes.forEach(tm => {
        if (tm.pulse > 0) {
          tm.pulse = Math.max(0, tm.pulse - dt * 3.5);
          tm.mesh.position.y = tm.baseY + Math.sin(tm.pulse * Math.PI) * 0.14;
        }
      });
      this.tileGlowRing.rotation.y = T * 1.4;
      const rScale = 2.0 + Math.sin(T * 5) * 0.14;
      this.tileGlowRing.scale.set(rScale, 1, rScale);
      if (this.targetRing.visible) {
        this.targetRing.rotation.y = -T * 2.2;
      }

      // すずの物理揺れ
      this.bells.forEach(b => {
        b.swv += (-b.sw * 28 - b.swv * 1.8) * dt;
        b.sw += b.swv * dt;
        b.g.rotation.z = b.sw;
        b.g.rotation.x = b.sw * 0.45;
      });

      // 水槽の魚と泡
      for (const f of this.fish) {
        let tg = f.t;
        if (this.aquariumFeedTimer > 0 && this.foodItems.length) {
          tg = this.foodItems[0].m.position;
        }
        const dx = tg.x - f.m.position.x;
        const dy = tg.y - f.m.position.y;
        const dz = tg.z - f.m.position.z;
        const dd = Math.hypot(dx, dy, dz);
        if (dd < 0.05) {
          f.t.set(rand(AQ.x0 + 0.15, AQ.x1 - 0.15), rand(AQ.y0 + 0.14, AQ.y1 - 0.14), rand(AQ.zb + 0.1, AQ.zf - 0.1));
        } else {
          const sp = f.sp * (this.aquariumFeedTimer > 0 ? 2.2 : 1) * dt;
          f.m.position.x += (dx / dd) * Math.min(sp, dd);
          f.m.position.y += (dy / dd) * Math.min(sp, dd);
          f.m.position.z += (dz / dd) * Math.min(sp, dd);
        }
        f.m.rotation.y = angDamp(f.m.rotation.y, Math.atan2(dx, dz) + Math.sin(T * 8 + f.ph) * 0.16, 6, dt);
      }
      if (this.aquariumFeedTimer > 0) this.aquariumFeedTimer -= dt;
      for (let i = this.foodItems.length - 1; i >= 0; i--) {
        const fo = this.foodItems[i];
        fo.t += dt;
        fo.m.position.y = Math.max(AQ.y0 + 0.08, fo.m.position.y - fo.vy * dt);
        if (fo.t > 3.5) {
          this.fishGroup.remove(fo.m);
          this.foodItems.splice(i, 1);
        }
      }
      this.bubbles.forEach(m => {
        m.position.y += dt * 0.25;
        if (m.position.y > AQ.y1 - 0.08) m.position.y = AQ.y0 + 0.14;
      });

      // ポスト後光
      if (this.raysOn) {
        this.raysMat.rotation += dt * 1.1;
        if (this.raysRainbow) this.raysMat.color.setHSL((T * 0.6) % 1, 1, 0.62);
      }

      // プレイヤー＆NPC更新
      this.players.forEach(wp => wp.avatar.update(dt, T));
      this.kochoNpc.update(dt, T);
      this.classKids.forEach(k => k.update(dt, T));
      this.tempNpcs.forEach(n => n.update(dt, T));

      // 紙吹雪更新
      let anyConf = false;
      for (let i = 0; i < this.confettiPool.length; i++) {
        const f = this.confettiPool[i];
        if (!f.a) continue;
        anyConf = true;
        f.t += dt;
        f.v.y = Math.max(-1.2, f.v.y - 4.4 * dt);
        f.v.x *= 1 - 1.3 * dt;
        f.v.z *= 1 - 1.3 * dt;
        f.p.addScaledVector(f.v, dt);
        f.r.addScaledVector(f.rv, dt);
        if (f.p.y < 0.03) {
          f.p.y = 0.03;
          f.v.set(0, 0, 0);
          f.rv.set(0, 0, 0);
        }
        if (f.t > 3.0) {
          f.a = false;
          this.confMesh.setMatrixAt(i, this.ZERO_M);
          continue;
        }
        this._q.setFromEuler(this._e.set(f.r.x, f.r.y, f.r.z));
        this._m.compose(f.p, this._q, this._one);
        this.confMesh.setMatrixAt(i, this._m);
      }
      if (anyConf || this.confettiDirty) {
        this.confMesh.instanceMatrix.needsUpdate = true;
        this.confettiDirty = anyConf;
      }

      // カメラ追従
      this._updateCamera(dt, T);
      this.renderer.render(this.scene, this.camera);
      this._updatePlayerLabels();
    }

    _updateCamera(dt, T) {
      if (this.camState === 'title') {
        const z = -12 - Math.sin(T * 0.14) * 55 - 55;
        this.camPos.set(Math.sin(T * 0.3) * 0.55, 1.45, z);
        this.camLook.set(0, 1.15, z - 14);
      } else if (this.camState === 'player') {
        const wp = this.players[this.camFocusPlayer];
        if (wp) {
          const p = wp.avatar.g.position;
          const goingHome = wp.avatar.heldLetter.visible; // 手紙を持ってたら帰り(+Z方向)
          const dirZ = goingHome ? 1 : -1;

          if (this.camMode === 'first') {
            this.camTargetPos.set(p.x * 0.7, p.y + 1.08, p.z + dirZ * 0.25);
            this.camTargetLook.set(p.x * 0.4, 0.95, p.z + dirZ * 10);
          } else if (this.camMode === 'overview') {
            this.camTargetPos.set(0.6, 2.75, clamp(p.z - dirZ * 8.5, ZEND + 2, Z0 - 0.5));
            this.camTargetLook.set(0, 0.35, p.z + dirZ * 6);
          } else {
            // 標準：ワクワク3人称ダイナミック追従
            this.camTargetPos.set(
              clamp(p.x * 0.45 + 0.35, -1.25, 1.25),
              2.05,
              clamp(p.z - dirZ * 4.4, ZEND + 1.2, Z0 - 0.3)
            );
            this.camTargetLook.set(p.x * 0.4, 0.78, p.z + dirZ * 4.2);
          }
        }
        this.camPos.x = damp(this.camPos.x, this.camTargetPos.x, 5.5, dt);
        this.camPos.y = damp(this.camPos.y, this.camTargetPos.y, 5.5, dt);
        this.camPos.z = damp(this.camPos.z, this.camTargetPos.z, 5.5, dt);
        this.camLook.x = damp(this.camLook.x, this.camTargetLook.x, 6.5, dt);
        this.camLook.y = damp(this.camLook.y, this.camTargetLook.y, 6.5, dt);
        this.camLook.z = damp(this.camLook.z, this.camTargetLook.z, 6.5, dt);
      } else {
        this.camPos.x = damp(this.camPos.x, this.camTargetPos.x, 5.0, dt);
        this.camPos.y = damp(this.camPos.y, this.camTargetPos.y, 5.0, dt);
        this.camPos.z = damp(this.camPos.z, this.camTargetPos.z, 5.0, dt);
        this.camLook.x = damp(this.camLook.x, this.camTargetLook.x, 6.0, dt);
        this.camLook.y = damp(this.camLook.y, this.camTargetLook.y, 6.0, dt);
        this.camLook.z = damp(this.camLook.z, this.camTargetLook.z, 6.0, dt);
      }

      const sh = this.camShake > 0 ? this.camShake * 0.14 : 0;
      this.camShake = Math.max(0, this.camShake - dt * 1.6);
      this.camera.position.set(
        this.camPos.x + (sh ? rand(-sh, sh) : 0),
        this.camPos.y + (sh ? rand(-sh, sh) : 0),
        this.camPos.z
      );
      this.camera.lookAt(this.camLook);
    }

    _updatePlayerLabels() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const v = new V3();
      const hideAll = this.camState === 'title';

      this.players.forEach(wp => {
        if (hideAll || (this.camMode === 'first' && wp.idx === this.camFocusPlayer)) {
          wp.label.style.display = 'none';
          return;
        }
        v.copy(wp.avatar.g.position);
        v.y += wp.avatar.h + 0.36;
        v.project(this.camera);
        if (v.z > 1 || v.z < -1) {
          wp.label.style.display = 'none';
          return;
        }
        const sx = (v.x * 0.5 + 0.5) * w;
        const sy = (-v.y * 0.5 + 0.5) * h;
        wp.label.style.display = 'flex';
        wp.label.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
      });
    }
  }

  global.World3D = World3D;
})(window);
