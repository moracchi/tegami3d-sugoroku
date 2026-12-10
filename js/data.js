/* ============================================================================
   てがみがかり 3D すごろく - ゲームデータ・マスタ定義
   原作「てがみがかり 3D」の校舎レイアウトと世界観をベースに設計
   ============================================================================ */
(function (global) {
  'use strict';

  /**
   * 選択可能キャラクター定義（6体）
   * 公平なバランスを保ちつつ、ラッキーナンバー・3D見た目・声・セリフで個性を演出
   */
  const CHARACTERS = [
    {
      id: 'ken',
      name: 'けんちゃん',
      subtitle: 'げんきな てがみがかり',
      img: 'assets/char_ken.jpg',
      color: '#3aa0e8',
      colorHex: 0x3aa0e8,
      bgSoft: '#dff3ff',
      luckyNum: 1,
      luckyDesc: '「1」が でると スター+3！',
      pitch: 1.32,
      // 3Dボクセルモデル設定
      voxel: {
        kid: true,
        hair: 0x2b1d14,
        style: 'short',
        shirt: 0x4fb0e8,
        pants: 0x2d4a7a,
        cap: 0xffd23f,
        badge: true
      },
      lines: {
        start: 'いってきます！ ぜったい とどけるぞ！',
        roll: 'いくぞー！ えいっ！',
        lucky: 'ラッキーナンバー！ やったー！',
        letter: 'てがみ ゲット！ 2ねん1くみへ いくぞ！',
        goal: 'とどけたよー！ みんな よろこんでくれた！'
      }
    },
    {
      id: 'mirai',
      name: 'みらいちゃん',
      subtitle: 'えがおの リボンむすめ',
      img: 'assets/char_mirai.jpg',
      color: '#ff6f9b',
      colorHex: 0xff6f9b,
      bgSoft: '#ffe4ee',
      luckyNum: 2,
      luckyDesc: '「2」が でると スター+3！',
      pitch: 1.48,
      voxel: {
        kid: true,
        hair: 0x4a2c1a,
        style: 'bob',
        shirt: 0xff8fab,
        skirt: 0x7b52ab,
        ribbon: 0xff3b7f,
        badge: true
      },
      lines: {
        start: 'わくわく！ てがみがかり がんばるよ！',
        roll: 'いい め、でてね〜！',
        lucky: 'わあ！ ラッキーナンバーだぁ♪',
        letter: 'やったあ！ 大事に もってかえろう！',
        goal: 'いちばん のり〜！ とっても たのしかった！'
      }
    },
    {
      id: 'senpai',
      name: 'きくつぎせんぱい',
      subtitle: 'たよりになる せんぱい',
      img: 'assets/char_senpai.jpg',
      color: '#2fa87c',
      colorHex: 0x2fa87c,
      bgSoft: '#dcf7eb',
      luckyNum: 3,
      luckyDesc: '「3」が でると スター+3！',
      pitch: 1.12,
      voxel: {
        kid: true,
        tall: 1.14,
        hair: 0x2a1a10,
        style: 'short',
        shirt: 0x3b78d8,
        pants: 0x25355a,
        glasses: true,
        armband: true,
        badge: true
      },
      lines: {
        start: 'よし、みんなで たのしく いこう！',
        roll: 'おちついて ころがすよ！',
        lucky: 'おおっ！ ラッキーナンバー！',
        letter: 'てがみ だね！ ころばないように かえろう！',
        goal: 'ばっちり とどけたよ！ みんな ナイスラン！'
      }
    },
    {
      id: 'sora',
      name: 'そらくん',
      subtitle: 'スピードだいすき ボーイ',
      img: 'assets/char_sora.jpg',
      color: '#f58220',
      colorHex: 0xf58220,
      bgSoft: '#fff0db',
      luckyNum: 4,
      luckyDesc: '「4」が でると スター+3！',
      pitch: 1.24,
      voxel: {
        kid: true,
        hair: 0x523118,
        style: 'spiky',
        shirt: 0xff8533,
        pants: 0x2d4356,
        stripe: true,
        badge: true
      },
      lines: {
        start: 'びゅーんっと ポストまで いくぜ！',
        roll: 'おおきい め、こーい！！',
        lucky: 'イエーイ！ ラッキーナンバー最高！',
        letter: 'てがみ ゲットだぜ！ ラストスパート！',
        goal: 'ゴーーーール！！ さいきょう だぜ！'
      }
    },
    {
      id: 'aoi',
      name: 'あおいちゃん',
      subtitle: 'ほしと さかなが すき',
      img: 'assets/char_aoi.jpg',
      color: '#7c6bf0',
      colorHex: 0x7c6bf0,
      bgSoft: '#ebe8ff',
      luckyNum: 5,
      luckyDesc: '「5」が でると スター+3！',
      pitch: 1.4,
      voxel: {
        kid: true,
        hair: 0x221b2b,
        style: 'pony',
        shirt: 0x6ec3f5,
        skirt: 0x55a8e0,
        starPin: true,
        badge: true
      },
      lines: {
        start: 'すいそうの さかなにも あえるかな♪',
        roll: 'くるくる サイコロ、おねがいっ！',
        lucky: 'きらきら ラッキーナンバー♪',
        letter: 'すてきな てがみ！ そっと はこぶね',
        goal: 'ぶじに とどいたよ！ ありがとう♪'
      }
    },
    {
      id: 'poston',
      name: 'ぽすとん',
      subtitle: 'ポストの ようせい',
      img: 'assets/char_poston.jpg',
      color: '#e5483f',
      colorHex: 0xe5483f,
      bgSoft: '#ffe5e3',
      luckyNum: 6,
      luckyDesc: '「6」が でると スター+3！',
      pitch: 1.56,
      voxel: {
        kid: true,
        hair: 0xd8392f,
        style: 'posthat',
        shirt: 0xe5483f,
        pants: 0x5a2a24,
        cape: 0xffd23f,
        badge: false
      },
      lines: {
        start: 'ぽすぽす〜！ おてがみ とどけるぽす！',
        roll: 'ぽすっと ころがすぽす〜！',
        lucky: 'きらりんぽす！ ラッキーナンバーぽす！',
        letter: 'おてがみ はっけんぽす！ 2-1へ ゴーぽす！',
        goal: 'はいたつ かんりょうぽす〜！！'
      }
    }
  ];

  const CHAR_BY_ID = Object.fromEntries(CHARACTERS.map(c => [c.id, c]));

  /**
   * プレイヤー枠ごとのアクセントカラー（リング・マーカー）
   */
  const PLAYER_SLOTS = [
    { label: '1P', badgeBg: '#3aa0e8' },
    { label: '2P', badgeBg: '#ff6f9b' },
    { label: '3P', badgeBg: '#2fa87c' }
  ];

  /**
   * おたすけアイテム定義（最大2個所持、サイコロ前に1個使用可）
   */
  const ITEMS = {
    dash: {
      id: 'dash',
      name: 'ダッシュシューズ',
      icon: '⚡',
      short: 'サイコロ2こ',
      desc: 'サイコロを 2こ ふって どーんと すすむ！（2〜12マス）',
      color: '#ff922b'
    },
    kiraDice: {
      id: 'kiraDice',
      name: 'キラキラサイコロ',
      icon: '✨',
      short: '4・5・6だけ',
      desc: '4・5・6 しか でない ラッキーサイコロ！',
      color: '#fcc419'
    },
    exact: {
      id: 'exact',
      name: 'ぴったりサイコロ',
      icon: '🎯',
      short: 'すきな め',
      desc: '1〜6 の なかから すきな めを えらべる！',
      color: '#5c7cfa'
    },
    shield: {
      id: 'shield',
      name: 'あんぜんおまもり',
      icon: '🛡️',
      short: 'ハプニングぼうぎょ',
      desc: 'つぎの マイナス ギミックを 1かい ふせぐよ！',
      color: '#20c997'
    },
    rocket: {
      id: 'rocket',
      name: 'おいつけロケット',
      icon: '🚀',
      short: '+4マス びゅん',
      desc: 'サイコロを ふる まえに 一気に 4マス すすむ！',
      color: '#f06595'
    }
  };

  const ITEM_IDS = Object.keys(ITEMS);

  /**
   * マス種別の定義（色・アイコン・表示名）
   */
  const TILE_TYPES = {
    start: {
      name: '2ねん1くみ',
      icon: '🏫',
      color: '#2f8f63',
      border: '#ffe066',
      textColor: '#ffffff',
      desc: 'スタート ＆ てがみを とどける ゴール！'
    },
    post: {
      name: 'てがみポスト',
      icon: '📮',
      color: '#e03e36',
      border: '#ffe066',
      textColor: '#ffffff',
      desc: 'ポストを あけて てがみを ゲット！ 2ねん1くみへ おりかえし！'
    },
    star: {
      name: 'スターマス',
      icon: '⭐',
      color: '#ffd43b',
      border: '#ff922b',
      textColor: '#5c3b09',
      desc: 'きらきらスター ゲット！ おたすけアイテムも もらえるかも！'
    },
    friend: {
      name: 'ともだちマス',
      icon: '👋',
      color: '#ff8fab',
      border: '#ff4d7e',
      textColor: '#ffffff',
      desc: 'ともだちと ハイタッチ！ +2マス すすむよ！'
    },
    plane: {
      name: 'かみひこうき',
      icon: '✈️',
      color: '#4dabf7',
      border: '#1c7ed6',
      textColor: '#ffffff',
      desc: 'かみひこうきに のって 一気に +3マス びゅーんと ワープ！'
    },
    bell: {
      name: 'すずのま',
      icon: '🔔',
      color: '#ffa94d',
      border: '#e8590c',
      textColor: '#ffffff',
      desc: 'ジャンプ チャレンジ！ ならした すずの かずだけ すすむ！'
    },
    teacher: {
      name: 'せんせいマス',
      icon: '👀',
      color: '#ff6b6b',
      border: '#c92a2a',
      textColor: '#ffffff',
      desc: 'だるまさんが ころんだ！ よそみで とめれば +1マス、みられると 2マスもどる！'
    },
    wet: {
      name: 'みずたまり',
      icon: '💧',
      color: '#66d9e8',
      border: '#0c8599',
      textColor: '#0b4754',
      desc: 'つるっと すべる！？ 2マスもどる… けど たまに +2マス まえに すべる！'
    },
    cart: {
      name: 'ハプニング',
      icon: '⚽',
      color: '#b197fc',
      border: '#7048e8',
      textColor: '#ffffff',
      desc: 'ボールや だいしゃを ジャンプで よけよう！ せいこうで +2マス！'
    },
    kocho: {
      name: 'こうちょうせんせい',
      icon: '🎩',
      color: '#f59f00',
      border: '#fff3bf',
      textColor: '#ffffff',
      desc: 'ごあいさつ ボーナス！ もう1かい サイコロが ふれる！'
    },
    aquarium: {
      name: 'すいそう',
      icon: '🐠',
      color: '#20c997',
      border: '#087f5b',
      textColor: '#ffffff',
      desc: 'さかなに えさやり♪ アイテム ゲット＆+1マス すすむ！'
    },
    broadcast: {
      name: 'こうないほうそう',
      icon: '📢',
      color: '#cc5de8',
      border: '#ffe066',
      textColor: '#ffffff',
      desc: 'ピンポンパンポーン！ みんなを まきこむ ドキドキ イベント！'
    }
  };

  /**
   * 原作「てがみがかり 3D」の部屋配置（3D校舎＆俯瞰マップ両方で共有）
   */
  const ROOMS = [
    { id: 'ni1',   name: '2ねん1くみ',         z0: 1.5,  z1: -10,  doors: [-5] },
    { id: 'smile', name: 'スマイルルーム',     z0: -10,  z1: -23,  doors: [-16.5] },
    { id: 'play',  name: 'プレイルーム',       z0: -23,  z1: -49,  doors: [-28.5, -43.5] },
    { id: 'k7',    name: '7くみ',             z0: -49,  z1: -75,  doors: [-54.5, -69.5] },
    { id: 'junbi', name: '7くみ じゅんびしつ', z0: -75,  z1: -87,  doors: [-81] },
    { id: 'suzu',  name: 'すずのま',           z0: -87,  z1: -101, doors: [-94] },
    { id: 'souko', name: 'Aそうこ',            z0: -101, z1: -113, doors: [-107] },
    { id: 'kocho', name: 'こうちょうしつ',     z0: -113, z1: -127, doors: [-120] },
    { id: 'jimu',  name: 'じむしつ',           z0: -127, z1: -145, doors: [-134] }
  ];

  /**
   * 全25マス（インデックス 0〜24）の盤面配置
   * 行き：0 → 24、帰り：24 → 0
   * プラス系・アクション系・ハプニング系・全体イベント系をバランス良く交互に配置！
   */
  const BOARD_TILES = [
    { idx: 0,  z: -5.0,   x: 0,    room: '2ねん1くみ',         type: 'start',     doorZ: -5 },
    { idx: 1,  z: -11.0,  x: 0.25, room: '2ねん1くみ まえ',     type: 'star' },
    { idx: 2,  z: -17.0,  x: -0.2, room: 'スマイルルーム',     type: 'friend',    doorZ: -16.5 },
    { idx: 3,  z: -23.0,  x: 0.2,  room: 'プレイルーム いりぐち', type: 'wet' },
    { idx: 4,  z: -29.5,  x: -0.2, room: 'プレイルーム',       type: 'cart',      doorZ: -28.5, sub: 'ball' },
    { idx: 5,  z: -36.0,  x: 0.25, room: 'プレイルーム まえ',   type: 'broadcast' },
    { idx: 6,  z: -42.5,  x: -0.2, room: 'プレイルーム おく',   type: 'star',      doorZ: -43.5 },
    { idx: 7,  z: -49.0,  x: 0.2,  room: '7くみ いりぐち',     type: 'teacher',   doorZ: -54.5 },
    { idx: 8,  z: -55.5,  x: -0.2, room: '7くみ',             type: 'plane',     doorZ: -54.5 },
    { idx: 9,  z: -62.0,  x: 0.25, room: '7くみ まえ',         type: 'star' },
    { idx: 10, z: -68.5,  x: -0.2, room: '7くみ おく',         type: 'friend',    doorZ: -69.5 },
    { idx: 11, z: -75.0,  x: 0.2,  room: 'じゅんびしつ まえ',   type: 'wet' },
    { idx: 12, z: -81.5,  x: -0.2, room: '7くみ じゅんびしつ', type: 'broadcast', doorZ: -81 },
    { idx: 13, z: -88.0,  x: 0.2,  room: 'すずのま てまえ',     type: 'star' },
    { idx: 14, z: -94.0,  x: 0,    room: 'すずのま',           type: 'bell',      doorZ: -94 },
    { idx: 15, z: -100.0, x: -0.2, room: 'すずのま おく',       type: 'teacher',   doorZ: -94 },
    { idx: 16, z: -106.5, x: 0.2,  room: 'Aそうこ',            type: 'cart',      doorZ: -107, sub: 'cart' },
    { idx: 17, z: -112.5, x: -0.2, room: 'こうちょうしつ てまえ', type: 'star' },
    { idx: 18, z: -119.5, x: 0,    room: 'こうちょうしつ',     type: 'kocho',     doorZ: -120 },
    { idx: 19, z: -126.0, x: 0.2,  room: 'じむしつ てまえ',     type: 'broadcast' },
    { idx: 20, z: -133.5, x: -0.2, room: 'じむしつ',           type: 'plane',     doorZ: -134 },
    { idx: 21, z: -139.0, x: 0.25, room: 'じむしつ おく',       type: 'wet' },
    { idx: 22, z: -144.0, x: -0.2, room: 'すいそう てまえ',     type: 'teacher',   doorZ: -134 },
    { idx: 23, z: -148.5, x: -0.25,room: 'すいそうの よこみち', type: 'aquarium' },
    { idx: 24, z: -155.2, x: 0.15, room: 'しょくいんしつ ポスト', type: 'post' }
  ];

  const MAX_TILE = BOARD_TILES.length - 1; // 24

  /**
   * 校内放送イベント一覧（ハテナマスで発生）
   * weightFn により順位に応じたマイルドな逆転バランス調整を行う
   */
  const BROADCAST_EVENTS = [
    {
      id: 'yasumi',
      title: 'やすみじかん！',
      icon: '🎉',
      text: 'ピンポンパンポーン！ やすみじかんだよ！\nみんな ウキウキで +2マス すすむよ！',
      kind: 'all_forward',
      amount: 2
    },
    {
      id: 'senpai_cheer',
      title: 'きくつぎせんぱいの おうえん！',
      icon: '📣',
      text: 'うしろの ひと がんばれ〜！\nいちばん うしろの ひとに +3マス＆アイテム！',
      kind: 'catchup'
    },
    {
      id: 'lost_item',
      title: 'おとしもの はっけん！',
      icon: '🎒',
      text: 'きいろい ぼうしを みつけたよ！\nえらいね！ +3マス すすんで アイテム ゲット！',
      kind: 'self_boost',
      amount: 3,
      giveItem: true
    },
    {
      id: 'lucky_chime',
      title: 'ラッキーチャイム！',
      icon: '⏰',
      text: 'キーンコーンカーンコーン♪\nラッキー！ もう1かい サイコロが ふれるよ！',
      kind: 'extra_turn'
    },
    {
      id: 'jimu_wind',
      title: 'しりょうが とんじゃった！',
      icon: '📄',
      text: 'わあ！ じむしつの しりょうが ひらひら！\n1いの ひとが おてつだいで 2マス もどる＆スター+5！',
      kind: 'leader_help'
    },
    {
      id: 'boo_friend',
      title: 'びっくり ともだち！',
      icon: '😆',
      text: 'ドアから「ばあ！」って ともだちが とびだした！\nびっくりして ピョーンと +2マス！',
      kind: 'self_boost',
      amount: 2,
      giveItem: false
    },
    {
      id: 'star_rain',
      title: 'きらきらスター たいむ！',
      icon: '🌟',
      text: 'ろうかに スターが たくさん ふってきた！\nみんな スター+4＆いまの ひとに アイテム！',
      kind: 'star_rain'
    }
  ];

  /**
   * ポストの手紙レア度定義（すごろくでは必ず手紙をゲットして折り返せる！）
   */
  const LETTER_TIERS = {
    n: {
      id: 'n',
      name: 'てがみ',
      stars: 3,
      pts: 10,
      bonusText: 'さあ、2ねん1くみへ とどけよう！',
      boostTurns: 0,
      shield: false
    },
    g: {
      id: 'g',
      name: 'きんの てがみ',
      stars: 4,
      pts: 20,
      bonusText: 'すごい！ かえりみちで つかえる キラキラサイコロ ゲット！',
      giveItem: 'kiraDice'
    },
    r: {
      id: 'r',
      name: 'にじいろの てがみ',
      stars: 5,
      pts: 35,
      bonusText: 'ミラクル！！ ダッシュシューズ＆おまもり ダブルゲット！',
      giveItem: 'dash',
      shield: true
    }
  };

  /**
   * 音声読み上げ用の読み方補正辞書（画面表示はひらがなのまま自然に発音させる）
   */
  const YOMI = [
    ['こうちょうせんせい', '校長先生'],
    ['しょくいんしつ', '職員室'],
    ['こうちょうしつ', '校長室'],
    ['しょうこうぐち', '昇降口'],
    ['てがみがかり', '手紙係'],
    ['こうないほうそう', '校内放送'],
    ['かみひこうき', '紙飛行機'],
    ['2ねん1くみ', 'にねんいちくみ'],
    ['じゅんびしつ', '準備室'],
    ['おとしもの', '落とし物'],
    ['おてつだい', 'お手伝い'],
    ['みずたまり', '水たまり'],
    ['すいそう', '水槽'],
    ['せんぱい', '先輩'],
    ['せんせい', '先生'],
    ['じむしつ', '事務室'],
    ['すずのま', '鈴の間'],
    ['あいさつ', '挨拶'],
    ['だいしゃ', '台車'],
    ['しりょう', '資料'],
    ['にじいろ', '虹色'],
    ['きんいろ', '金色'],
    ['ともだち', '友達'],
    ['おまもり', 'お守り'],
    ['てがみ', '手紙'],
    ['ろうか', '廊下'],
    ['ぼうし', '帽子'],
    ['7くみ', 'ななくみ'],
    ['さかな', '魚'],
    ['すごろく', '双六']
  ];

  /**
   * イベント・演出用生成画像マップ
   */
  const EVENT_IMAGES = {
    hero: 'assets/hero_banner.jpg',
    post: 'assets/ev_post_letter.jpg',
    goal: 'assets/ev_goal_trophy.jpg',
    broadcast: 'assets/ev_broadcast.jpg',
    plane: 'assets/ev_plane.jpg',
    bell: 'assets/ev_bell.jpg',
    teacher: 'assets/ev_teacher.svg',
    aquarium: 'assets/ev_aquarium.jpg'
  };

  global.GAME_DATA = {
    CHARACTERS,
    CHAR_BY_ID,
    PLAYER_SLOTS,
    ITEMS,
    ITEM_IDS,
    TILE_TYPES,
    ROOMS,
    BOARD_TILES,
    MAX_TILE,
    BROADCAST_EVENTS,
    LETTER_TIERS,
    EVENT_IMAGES,
    YOMI
  };
})(window);
