/* ============================================================================
   てがみがかり 3D すごろく - メインゲームロジック＆進行エンジン
   1〜3人プレイ（人間/CPU）・名前＆キャラ設定・サイコロ・全12種ギミック・
   ミニチャレンジ・ポスト開封・ゴール表彰台までを一貫管理
   ============================================================================ */
(function () {
  'use strict';

  const DATA = window.GAME_DATA;
  const AUDIO = window.GAME_AUDIO;
  const SFX = AUDIO.SFX;
  const $ = id => document.getElementById(id);

  if (!window.THREE) {
    $('screenTitle').classList.remove('on');
    $('screenErr').classList.add('on');
    return;
  }

  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ============ ワールド＆俯瞰マップの初期化 ============ */
  const world = new window.World3D($('cv3d'), $('overlay3d'));
  const overviewMap = new window.OverviewMap($('miniMapCanvas'), $('bigMapCanvas'));

  /* ============ セットアップ状態（最大3人） ============ */
  const setupSlots = [
    { mode: 'human', charId: 'ken', name: 'けんちゃん', customName: false },
    { mode: 'human', charId: 'mirai', name: 'みらいちゃん', customName: false },
    { mode: 'cpu', charId: 'senpai', name: 'きくつぎせんぱい', customName: false }
  ];

  /* ============ ゲーム進行状態 ============ */
  let sessionId = 0; // リスタート時に古い非同期処理を安全キャンセルするためのトークン
  let paused = false;
  let gameState = 'title'; // 'title' | 'setup' | 'playing' | 'result'
  let goalRule = 'first'; // 'first' | 'all'
  let players = [];
  let currentIdx = 0;
  let finishCount = 0;
  let targetTile = null;
  let camModeIdx = 0;
  const CAM_MODES = [
    { id: 'follow', label: '📷 ふつう' },
    { id: 'first', label: '👀 めのたかさ' },
    { id: 'overview', label: '🦅 ななめうえ' }
  ];

  // アクティブな入力待ちフック（キーボード連携用）
  let pendingRollResolve = null;
  let pendingEvResolve = null;
  let pendingMiniTap = null;
  let pendingPostTap = null;

  /* ============ ユーティリティ ============ */
  function isStale(sid) {
    return sid !== sessionId || gameState !== 'playing';
  }

  function sleep(ms, sid) {
    return new Promise(resolve => {
      let elapsed = 0;
      const step = 40;
      const timer = setInterval(() => {
        if (sid !== undefined && sid !== sessionId) {
          clearInterval(timer);
          resolve(false);
          return;
        }
        if (!paused) elapsed += step;
        if (elapsed >= ms) {
          clearInterval(timer);
          resolve(true);
        }
      }, step);
    });
  }

  function playerProgress(p) {
    if (p.finished) return 1000 - p.finishOrder * 20;
    if (!p.hasLetter) return p.tile;
    return DATA.MAX_TILE + (DATA.MAX_TILE - p.tile);
  }

  function stepsRemaining(p) {
    if (p.finished) return 0;
    if (!p.hasLetter) return (DATA.MAX_TILE - p.tile) + DATA.MAX_TILE;
    return p.tile;
  }

  function getRankList() {
    return players.slice().sort((a, b) => {
      const pa = playerProgress(a);
      const pb = playerProgress(b);
      if (pb !== pa) return pb - pa;
      return b.stars - a.stars;
    });
  }

  function isLastPlace(p) {
    if (players.length <= 1) return false;
    const ranks = getRankList();
    return ranks[ranks.length - 1].idx === p.idx;
  }

  function isFirstPlace(p) {
    if (players.length <= 1) return false;
    const ranks = getRankList();
    return ranks[0].idx === p.idx;
  }

  function pickSmartItem(p) {
    if (isLastPlace(p)) {
      return pick(['dash', 'rocket', 'kiraDice', 'exact']);
    }
    return pick(DATA.ITEM_IDS);
  }

  function grantItem(p, itemId) {
    if (p.items.length >= 2) {
      p.stars += 4;
      return { given: false, bonusStars: 4 };
    }
    p.items.push(itemId);
    return { given: true, item: DATA.ITEMS[itemId] };
  }

  /* ============ オーディオボタン表示同期 ============ */
  function syncAudioButtons() {
    const { bgm, sfx, voice } = AUDIO.settings;
    const upd = (id, label, on) => {
      const el = $(id);
      if (!el) return;
      el.textContent = `${label}：${on ? 'オン' : 'オフ'}`;
      el.classList.toggle('off', !on);
    };
    upd('btnToggleBgm', '🎵 BGM', bgm);
    upd('btnPauseBgm', '🎵 BGM', bgm);
    upd('btnToggleSfx', '🔔 おと', sfx);
    upd('btnPauseSfx', '🔔 おと', sfx);
    upd('btnToggleVoice', '🗣️ こえ', voice);
    upd('btnPauseVoice', '🗣️ こえ', voice);
  }

  /* ============ 画面演出ヘルパー ============ */
  let bigPopTimer = null;
  function showBigPop(text, styleClass, durMs) {
    const el = $('bigPop');
    el.className = 'big-pop';
    el.textContent = text;
    void el.offsetWidth;
    el.className = 'big-pop on' + (styleClass ? ' ' + styleClass : '');
    if (bigPopTimer) clearTimeout(bigPopTimer);
    bigPopTimer = setTimeout(() => {
      el.className = 'big-pop';
    }, durMs || 1400);
  }

  function flashScreen(color) {
    const f = $('flash');
    f.style.background =
      color === 'rainbow'
        ? 'linear-gradient(135deg,#ff7b9c,#ffd166,#7bd389,#7ab8ff,#c39bff)'
        : color || '#ffffff';
    f.classList.add('on');
    setTimeout(() => f.classList.remove('on'), 95);
  }

  async function showTurnSplash(p, sid) {
    const ch = DATA.CHAR_BY_ID[p.charId];
    const el = $('turnSplash');
    el.style.setProperty('--pcol', ch.color);
    $('tsImg').src = ch.img;
    $('tsKicker').textContent = p.isCpu ? '🤖 CPUの ばん！' : '🎲 つぎの ばん！';
    $('tsName').textContent = `${p.name} の ばん！`;
    $('tsSub').textContent = p.hasLetter
      ? `✉️ 2ねん1くみ（ゴール）まで あと ${p.tile}マス！`
      : `📮 ポストまで あと ${DATA.MAX_TILE - p.tile}マス！`;

    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    SFX.turn();
    AUDIO.speak(`${p.name}の ばん！`, { pitch: ch.pitch });

    await sleep(1250, sid);
    el.classList.remove('on');
  }

  /**
   * ポップなイベントカットインを表示し、確認ボタン（CPUは自動）を待つ
   */
  function showEventCard({ badge, img, title, text, effect, autoCloseMs }, sid) {
    return new Promise(resolve => {
      if (isStale(sid)) {
        resolve();
        return;
      }
      $('evBadge').textContent = badge || '✨ イベント';
      if (img) {
        $('evImg').src = img;
        $('evImgWrap').classList.remove('hide');
      } else {
        $('evImgWrap').classList.add('hide');
      }
      $('evTitle').textContent = title || '';
      $('evText').textContent = text || '';
      $('evEffect').textContent = effect || '';
      $('eventModal').classList.add('on');

      let done = false;
      let autoTimer = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (autoTimer) clearTimeout(autoTimer);
        pendingEvResolve = null;
        $('eventModal').classList.remove('on');
        resolve();
      };

      pendingEvResolve = finish;
      $('btnEvOk').onclick = () => {
        SFX.click();
        finish();
      };

      if (autoCloseMs) {
        autoTimer = setTimeout(finish, autoCloseMs);
      }
    });
  }

  /* ============ プレイ中 HUD 更新 ============ */
  function renderPlayerHud() {
    const wrap = $('playerHud');
    wrap.innerHTML = players
      .map(p => {
        const ch = DATA.CHAR_BY_ID[p.charId];
        const active = p.idx === currentIdx && !p.finished;
        let statusBadge = '';
        if (p.finished) {
          statusBadge = `<span class="ph-letter done">🏆 ${p.finishOrder}い ゴール！</span>`;
        } else if (p.hasLetter) {
          const ico = p.letterTier === 'r' ? '🌈✉️' : p.letterTier === 'g' ? '✨✉️' : '✉️';
          statusBadge = `<span class="ph-letter ret">${ico} ゴールへ あと${p.tile}</span>`;
        } else {
          statusBadge = `<span class="ph-letter go">📮 ポストへ あと${DATA.MAX_TILE - p.tile}</span>`;
        }
        const shieldTag = p.shield ? ' 🛡️' : '';
        return `
          <div class="ph-card${active ? ' active' : ''}${p.finished ? ' finished' : ''}" style="--pcol:${ch.color}">
            <img class="ph-avatar" src="${ch.img}" alt="${p.name}">
            <div class="ph-info">
              <div class="ph-row1">
                <span class="ph-name">${escapeHtml(p.name)}${shieldTag}</span>
                ${p.isCpu ? '<span class="ph-cpu">CPU</span>' : ''}
              </div>
              <div class="ph-row2">
                ${statusBadge}
                <span>⭐${p.stars}</span>
              </div>
            </div>
          </div>`;
      })
      .join('');

    const cur = players[currentIdx];
    if (cur) {
      const tile = DATA.BOARD_TILES[cur.tile];
      const def = DATA.TILE_TYPES[tile.type];
      $('tbPhase').textContent = cur.hasLetter
        ? `✉️ ${cur.name}：2ねん1くみへ とどけよう！`
        : `📮 ${cur.name}：ポストを めざそう！`;
      $('tbRoom').textContent = `${def.icon} ${tile.room}（マス ${tile.idx}/${DATA.MAX_TILE}）`;
    }
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ============ メンバー・キャラ選択画面の描画 ============ */
  function renderSetupSlots() {
    const container = $('slotList');
    container.innerHTML = setupSlots
      .map((sl, idx) => {
        const slotMeta = DATA.PLAYER_SLOTS[idx];
        const ch = DATA.CHAR_BY_ID[sl.charId];
        const disabled = sl.mode === 'off';

        const modeButtons =
          idx === 0
            ? `<span class="mode-pill on">🙂 ひと</span>`
            : `
              <button class="mode-pill${sl.mode === 'human' ? ' on' : ''}" data-slot="${idx}" data-mode="human">🙂 ひと</button>
              <button class="mode-pill${sl.mode === 'cpu' ? ' on' : ''}" data-slot="${idx}" data-mode="cpu">🤖 CPU</button>
              <button class="mode-pill${sl.mode === 'off' ? ' on' : ''}" data-slot="${idx}" data-mode="off">なし</button>
            `;

        const charBtns = DATA.CHARACTERS.map(c => {
          const sel = c.id === sl.charId;
          return `
            <button class="char-opt${sel ? ' sel' : ''}" style="--pcol:${c.color}" data-slot="${idx}" data-char="${c.id}" ${disabled ? 'disabled' : ''}>
              <img src="${c.img}" alt="${c.name}">
              <span>${c.name.replace('きくつぎせんぱい', 'せんぱい')}</span>
            </button>`;
        }).join('');

        return `
          <div class="slot-card${disabled ? ' disabled' : ''}" style="--scol:${slotMeta.badgeBg}">
            <div class="slot-head">
              <span class="slot-num">${slotMeta.label}</span>
              <div class="mode-pills">${modeButtons}</div>
            </div>
            ${
              disabled
                ? `<div style="padding:36px 8px;text-align:center;font-weight:800;color:#6c757d;">さんか しない<br><small>「ひと」か「CPU」で ついかできるよ</small></div>`
                : `
                  <div class="slot-preview" style="--pcol:${ch.color}">
                    <img src="${ch.img}" alt="${ch.name}">
                    <div style="flex:1;min-width:0;">
                      <input class="slot-name-input" type="text" maxlength="10" value="${escapeHtml(sl.name)}" data-name-slot="${idx}" placeholder="なまえを いれてね">
                      <div class="slot-lucky">🎲 ${ch.luckyDesc}</div>
                    </div>
                  </div>
                  <div class="char-grid">${charBtns}</div>
                `
            }
          </div>`;
      })
      .join('');

    // イベントリスナー登録
    container.querySelectorAll('[data-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        AUDIO.initAudio();
        SFX.click();
        const i = Number(btn.dataset.slot);
        setupSlots[i].mode = btn.dataset.mode;
        renderSetupSlots();
      });
    });

    container.querySelectorAll('[data-char]').forEach(btn => {
      btn.addEventListener('click', () => {
        AUDIO.initAudio();
        SFX.click();
        const i = Number(btn.dataset.slot);
        const cid = btn.dataset.char;
        const nextChar = DATA.CHAR_BY_ID[cid];
        setupSlots[i].charId = cid;
        if (!setupSlots[i].customName) {
          setupSlots[i].name = nextChar.name;
        }
        renderSetupSlots();
      });
    });

    container.querySelectorAll('[data-name-slot]').forEach(inp => {
      inp.addEventListener('input', () => {
        const i = Number(inp.dataset.nameSlot);
        setupSlots[i].name = inp.value;
        setupSlots[i].customName = inp.value.trim().length > 0;
      });
    });
  }

  /* ============ 拡大マップ凡例の構築 ============ */
  function buildMapLegend() {
    const keys = [
      'start', 'post', 'star', 'friend', 'plane', 'bell',
      'teacher', 'wet', 'cart', 'kocho', 'aquarium', 'broadcast'
    ];
    $('mapLegend').innerHTML = keys
      .map(k => {
        const t = DATA.TILE_TYPES[k];
        return `
          <div class="leg-row">
            <span class="leg-dot" style="background:${t.color}">${t.icon}</span>
            <div>
              <div class="leg-name">${t.name}</div>
              <div class="leg-desc">${t.desc}</div>
            </div>
          </div>`;
      })
      .join('');
  }

  /* ============ ゲーム開始＆メインターンループ ============ */
  function startNewGame() {
    AUDIO.initAudio();
    AUDIO.startBgm();
    sessionId++;
    const sid = sessionId;

    paused = false;
    gameState = 'playing';
    finishCount = 0;
    targetTile = null;
    currentIdx = 0;

    const ruleEl = document.querySelector('input[name="goalRule"]:checked');
    goalRule = ruleEl ? ruleEl.value : 'first';

    // アクティブ枠からプレイヤー配列を生成
    const activeSlots = setupSlots.filter(s => s.mode !== 'off');
    players = activeSlots.map((sl, idx) => {
      const ch = DATA.CHAR_BY_ID[sl.charId];
      const finalName = (sl.name || '').trim() || ch.name;
      return {
        idx,
        name: finalName,
        charId: sl.charId,
        isCpu: sl.mode === 'cpu',
        tile: 0,
        hasLetter: false,
        letterTier: null,
        shield: false,
        items: [],
        stars: 0,
        greetings: 0,
        happenings: 0,
        finished: false,
        finishOrder: 0
      };
    });

    // UI切り替え
    document.querySelectorAll('.overlay').forEach(el => el.classList.remove('on'));
    $('eventModal').classList.remove('on');
    hideAllDockControls();
    document.body.classList.add('playing');

    world.clearDice();
    world.dismissTeacher();
    world.closePostReset();
    world.resetClassKids();
    world.setupPlayers(players);
    world.highlightTile(0);
    world.setFollowPlayer(0);
    renderPlayerHud();

    runGameLoop(sid);
  }

  function hideAllDockControls() {
    $('rollArea').classList.remove('on');
    $('itemBar').innerHTML = '';
    $('exactPicker').classList.remove('on');
    $('miniGameBox').classList.remove('on');
    $('postTapBox').classList.remove('on');
    $('activeBuffBadge').classList.remove('on');
    $('gachaStars').className = 'gacha-stars';
    $('vig').classList.remove('on');
  }

  async function runGameLoop(sid) {
    showBigPop('🏫 2ねん1くみから\nしゅっぱつ！！', 'gold', 1500);
    AUDIO.speak('2ねん1くみから しゅっぱつ！ ポストまで てがみを とりに いこう！');
    if (!(await sleep(1650, sid))) return;

    while (!isStale(sid)) {
      const p = players[currentIdx];
      if (!p.finished) {
        const extraTurn = await playOneTurn(p, sid);
        if (isStale(sid)) return;

        // 終了判定
        if (checkGameEnded()) {
          await showFinalResult(sid);
          return;
        }

        if (extraTurn && !p.finished) {
          showBigPop('🎲 もう1かい\nサイコロ チャンス！', 'gold', 1200);
          if (!(await sleep(1100, sid))) return;
          continue; // 同じプレイヤーがもう一度！
        }
      }

      // 次の未ゴールプレイヤーへ
      let guard = 0;
      do {
        currentIdx = (currentIdx + 1) % players.length;
        guard++;
      } while (players[currentIdx].finished && guard <= players.length);
    }
  }

  function checkGameEnded() {
    const finishedList = players.filter(p => p.finished);
    if (finishedList.length === 0) return false;
    if (goalRule === 'first') return true;
    return finishedList.length >= players.length;
  }

  /**
   * 1ターン実行（戻り値: true ならエクストラターン獲得）
   */
  async function playOneTurn(p, sid) {
    const ch = DATA.CHAR_BY_ID[p.charId];
    targetTile = null;
    world.showTargetTile(null);
    world.clearDice();
    world.setFollowPlayer(p.idx);
    world.highlightTile(p.tile);
    renderPlayerHud();

    await showTurnSplash(p, sid);
    if (isStale(sid)) return false;

    // 1. アイテム＆サイコロ入力フェーズ
    const turnChoice = p.isCpu
      ? await cpuDecideAction(p, sid)
      : await waitHumanRollAction(p, sid);
    if (isStale(sid)) return false;

    // ロケットアイテムを使った場合：サイコロを振る前に+4マス前進！
    if (turnChoice.rocketUsed) {
      showBigPop('🚀 おいつけロケット\nはっしゃ！！', 'pink', 1100);
      SFX.plane();
      AUDIO.speak('おいつけロケット はっしゃ！', { pitch: ch.pitch });
      const res = await movePlayerSteps(p, 4, false, sid);
      if (isStale(sid)) return false;
      if (res.reachedPost) {
        await runPostEvent(p, sid);
        return false;
      }
      if (res.reachedGoal) {
        await runGoalEvent(p, sid);
        return false;
      }
      // ロケット後にそのままサイコロも振れる！
      if (!(await sleep(350, sid))) return false;
    }

    // 2. サイコロの値決定＆3D投擲アニメーション
    const rollStyle = turnChoice.diceStyle || 'normal';
    let values = [];
    if (turnChoice.exactVal) {
      values = [turnChoice.exactVal];
    } else if (rollStyle === 'rainbow') {
      values = [randi(1, 6), randi(1, 6)];
    } else if (rollStyle === 'gold') {
      values = [pick([4, 5, 6])];
    } else {
      values = [randi(1, 6)];
    }

    const totalRoll = values.reduce((a, b) => a + b, 0);
    AUDIO.speak(ch.lines.roll, { pitch: ch.pitch });
    await world.rollDice3D(p.idx, values, rollStyle, b => SFX.diceBounce(b));
    if (isStale(sid)) return false;

    SFX.diceDecide(totalRoll);
    const hitLucky = values.includes(ch.luckyNum);
    if (hitLucky) {
      p.stars += 3;
      showBigPop(`🎲 ${totalRoll}！\n✨ ラッキーナンバー +3⭐`, 'rainbow', 1300);
      SFX.good();
      AUDIO.speak(`${totalRoll}！ ${ch.lines.lucky}`, { pitch: ch.pitch });
    } else {
      showBigPop(
        values.length > 1 ? `🎲 ${values[0]} ＋ ${values[1]} ＝ ${totalRoll}！！` : `🎲 ${totalRoll} マス すすむ！`,
        'gold',
        1050
      );
      AUDIO.speak(`${totalRoll}！`, { pitch: ch.pitch });
    }
    renderPlayerHud();
    if (!(await sleep(850, sid))) return false;
    world.clearDice();

    // 目標着地マスの計算＆マップ上ハイライト
    const rawDest = p.hasLetter ? Math.max(0, p.tile - totalRoll) : Math.min(DATA.MAX_TILE, p.tile + totalRoll);
    targetTile = rawDest;
    world.showTargetTile(rawDest);

    // 3. 1マスずつ3Dジャンプ移動！
    const moveRes = await movePlayerSteps(p, totalRoll, false, sid);
    targetTile = null;
    world.showTargetTile(null);
    if (isStale(sid)) return false;

    if (moveRes.reachedPost) {
      await runPostEvent(p, sid);
      return false;
    }
    if (moveRes.reachedGoal) {
      await runGoalEvent(p, sid);
      return false;
    }

    // 4. 止まったマスのギミック発動！
    const extraTurn = await triggerTileGimmick(p, sid);
    return extraTurn;
  }

  /* ============ 人間プレイヤーのアイテム＆サイコロ待機 ============ */
  function waitHumanRollAction(p, sid) {
    return new Promise(resolve => {
      if (isStale(sid)) {
        resolve({});
        return;
      }
      let activeDiceStyle = 'normal';
      let rocketUsed = false;
      let finished = false;

      const finish = payload => {
        if (finished) return;
        finished = true;
        pendingRollResolve = null;
        hideAllDockControls();
        resolve(payload);
      };

      const refreshBar = () => {
        // 強化バフ表示
        const buffEl = $('activeBuffBadge');
        if (activeDiceStyle === 'rainbow') {
          buffEl.textContent = '⚡ ダッシュシューズ発動中！（サイコロ2こ）';
          buffEl.classList.add('on');
        } else if (activeDiceStyle === 'gold') {
          buffEl.textContent = '✨ キラキラサイコロ発動中！（4・5・6だけ）';
          buffEl.classList.add('on');
        } else {
          buffEl.classList.remove('on');
        }

        // アイテムチップ描画
        const bar = $('itemBar');
        bar.innerHTML = p.items
          .map((itemId, idx) => {
            const it = DATA.ITEMS[itemId];
            return `
              <button class="item-chip" style="--icol:${it.color}" data-use-idx="${idx}" title="${it.desc}">
                <span class="ic-ico">${it.icon}</span>
                <span>${it.name}</span>
                <span class="ic-sub">(${it.short})</span>
              </button>`;
          })
          .join('');

        bar.querySelectorAll('[data-use-idx]').forEach(btn => {
          btn.addEventListener('click', () => {
            AUDIO.initAudio();
            const i = Number(btn.dataset.useIdx);
            const itemId = p.items[i];
            if (!itemId) return;

            if (itemId === 'shield') {
              if (p.shield) {
                showBigPop('もう おまもりが\nついてるよ！', 'pink', 900);
                return;
              }
              p.items.splice(i, 1);
              p.shield = true;
              SFX.shield();
              showBigPop('🛡️ あんぜんおまもり\nそうちゃく！', 'gold', 1000);
              world.syncAllPlayerPositions(players, true);
              renderPlayerHud();
              refreshBar();
            } else if (itemId === 'dash') {
              p.items.splice(i, 1);
              activeDiceStyle = 'rainbow';
              SFX.item();
              renderPlayerHud();
              refreshBar();
            } else if (itemId === 'kiraDice') {
              p.items.splice(i, 1);
              activeDiceStyle = 'gold';
              SFX.item();
              renderPlayerHud();
              refreshBar();
            } else if (itemId === 'rocket') {
              p.items.splice(i, 1);
              rocketUsed = true;
              SFX.item();
              renderPlayerHud();
              finish({ diceStyle: activeDiceStyle, rocketUsed: true });
            } else if (itemId === 'exact') {
              // 1〜6の好きな目を選ぶパネルを表示
              SFX.click();
              $('rollArea').classList.remove('on');
              $('exactPicker').classList.add('on');
              $('epNums').innerHTML = [1, 2, 3, 4, 5, 6]
                .map(n => `<button class="ep-num-btn" data-exact="${n}">${n}</button>`)
                .join('');
              $('epNums').querySelectorAll('[data-exact]').forEach(nb => {
                nb.addEventListener('click', () => {
                  const v = Number(nb.dataset.exact);
                  p.items.splice(i, 1);
                  SFX.item();
                  renderPlayerHud();
                  finish({ exactVal: v, diceStyle: 'rainbow', rocketUsed });
                });
              });
              $('btnExactCancel').onclick = () => {
                SFX.click();
                $('exactPicker').classList.remove('on');
                $('rollArea').classList.add('on');
              };
            }
          });
        });
      };

      $('rollArea').classList.add('on');
      refreshBar();

      const doRoll = () => {
        AUDIO.initAudio();
        SFX.click();
        finish({ diceStyle: activeDiceStyle, rocketUsed });
      };

      $('btnRoll').onclick = doRoll;
      pendingRollResolve = doRoll;
    });
  }

  /* ============ CPUの賢いアイテム＆サイコロ判断 ============ */
  async function cpuDecideAction(p, sid) {
    await sleep(550, sid);
    if (isStale(sid)) return {};

    let diceStyle = 'normal';
    let rocketUsed = false;
    let exactVal = null;

    const distToGoal = p.hasLetter ? p.tile : DATA.MAX_TILE - p.tile;

    // ぴったりサイコロがあり、ゴールまたはポストに6マス以内なら迷わず狙う！
    const exactIdx = p.items.indexOf('exact');
    if (exactIdx >= 0 && distToGoal <= 6) {
      p.items.splice(exactIdx, 1);
      exactVal = clamp(distToGoal, 1, 6);
      diceStyle = 'rainbow';
      SFX.item();
      showBigPop(`🤖 ${p.name}：\n🎯 ぴったりサイコロ！`, 'gold', 900);
      await sleep(700, sid);
      return { exactVal, diceStyle };
    }

    // おまもりがあれば装備
    const shIdx = p.items.indexOf('shield');
    if (shIdx >= 0 && !p.shield) {
      p.items.splice(shIdx, 1);
      p.shield = true;
      SFX.shield();
      world.syncAllPlayerPositions(players, true);
      renderPlayerHud();
      showBigPop(`🤖 ${p.name}：\n🛡️ おまもり つかった！`, 'gold', 850);
      await sleep(650, sid);
    }

    // ロケット・ダッシュ・キラキラサイコロを積極的に使う
    const rkIdx = p.items.indexOf('rocket');
    if (rkIdx >= 0 && distToGoal >= 5) {
      p.items.splice(rkIdx, 1);
      rocketUsed = true;
      return { diceStyle, rocketUsed };
    }

    const dashIdx = p.items.indexOf('dash');
    if (dashIdx >= 0 && distToGoal >= 5) {
      p.items.splice(dashIdx, 1);
      diceStyle = 'rainbow';
      SFX.item();
      showBigPop(`🤖 ${p.name}：\n⚡ ダッシュシューズ！`, 'gold', 850);
      await sleep(650, sid);
      return { diceStyle };
    }

    const kiraIdx = p.items.indexOf('kiraDice');
    if (kiraIdx >= 0) {
      p.items.splice(kiraIdx, 1);
      diceStyle = 'gold';
      SFX.item();
      showBigPop(`🤖 ${p.name}：\n✨ キラキラサイコロ！`, 'gold', 850);
      await sleep(650, sid);
      return { diceStyle };
    }

    return { diceStyle };
  }

  /* ============ 1マスずつ移動（すれ違いハイタッチ＆ポスト・ゴール判定） ============ */
  async function movePlayerSteps(p, count, isBackward, sid) {
    const metThisTurn = new Set();
    const forwardDir = p.hasLetter ? -1 : 1;
    const stepDir = isBackward ? -forwardDir : forwardDir;

    for (let s = 0; s < count; s++) {
      const fromTile = p.tile;
      const nextTile = clamp(fromTile + stepDir, 0, DATA.MAX_TILE);
      if (nextTile === fromTile) break;

      p.tile = nextTile;
      SFX.hop(s);
      await world.movePlayerStep(p.idx, fromTile, nextTile, players, isBackward);
      world.syncAllPlayerPositions(players, false);
      renderPlayerHud();
      if (isStale(sid)) return {};

      // 前進中に他のプレイヤーとすれ違い／合流したらハイタッチ！
      if (!isBackward) {
        const others = players.filter(o => o.idx !== p.idx && !o.finished && o.tile === nextTile && !metThisTurn.has(o.idx));
        if (others.length > 0 && nextTile !== 0 && nextTile !== DATA.MAX_TILE) {
          for (const o of others) {
            metThisTurn.add(o.idx);
            p.stars += 2;
            p.greetings++;
            o.stars += 2;
            o.greetings++;
            SFX.clap();
            const tileObj = DATA.BOARD_TILES[nextTile];
            world.spawnConfetti(new THREE.Vector3(tileObj.x, 1.2, tileObj.z), 28);
            showBigPop(`👋 ハイタッチ！\n${p.name} ＆ ${o.name} (+2⭐)`, 'pink', 950);
            renderPlayerHud();
            await sleep(420, sid);
          }
        }
      }

      // 行きでポスト（マス24）到着！
      if (!isBackward && !p.hasLetter && p.tile === DATA.MAX_TILE) {
        return { reachedPost: true };
      }
      // 帰りで2年1組（マス0）到着！
      if (!isBackward && p.hasLetter && p.tile === 0) {
        return { reachedGoal: true };
      }
    }
    return {};
  }

  /* ============ 📮 ポスト開封イベント（原作のドキドキ3回タップ！） ============ */
  async function runPostEvent(p, sid) {
    const ch = DATA.CHAR_BY_ID[p.charId];
    world.focusPostCamera();
    $('vig').classList.add('on');

    // レア度抽選（ビリのプレイヤーほど金・虹が出やすい逆転スパイス！）
    const r = Math.random();
    const isBehind = isLastPlace(p);
    const tierId = r < (isBehind ? 0.28 : 0.14) ? 'r' : r < (isBehind ? 0.65 : 0.48) ? 'g' : 'n';
    const tier = DATA.LETTER_TIERS[tierId];

    showBigPop('📮 ポストに ついた！\nあけて みよう！', 'gold', 1300);
    AUDIO.speak('ポストに ついたよ！ タップして あけてみよう！', { pitch: ch.pitch });

    // 3回タップ演出
    if (p.isCpu) {
      for (let t = 1; t <= 3; t++) {
        await sleep(550, sid);
        if (isStale(sid)) return;
        SFX.creak(t);
        SFX.heart();
        await world.postTapStage(t, tierId);
        showBigPop(['あるかな…？', 'どきどき…！', 'せーのっ！！'][t - 1], 'gold', 500);
      }
    } else {
      await waitPostTaps(tierId, sid);
      if (isStale(sid)) return;
    }

    // ドラムロール → 開封！
    SFX.drum();
    await world.revealPostLetter(tierId);
    $('vig').classList.remove('on');
    flashScreen(tierId === 'r' ? 'rainbow' : tierId === 'g' ? '#ffd43b' : '#ffffff');

    // ★ガチャ演出
    const gs = $('gachaStars');
    gs.innerHTML = '';
    gs.className = 'gacha-stars on';
    for (let i = 1; i <= tier.stars; i++) {
      const sp = document.createElement('span');
      sp.className = 'gs' + (i >= 5 ? ' r' : i >= 4 ? ' g' : '');
      sp.textContent = '★';
      gs.appendChild(sp);
      SFX.starN(i);
      await sleep(240, sid);
      if (isStale(sid)) return;
    }

    SFX.fanfare(tierId);
    const labelHead =
      tierId === 'r' ? '🌈 にじいろの てがみ！！' : tierId === 'g' ? '✨ きんの てがみ！！' : '✉️ てがみが あった！！';
    showBigPop(labelHead, tierId === 'r' ? 'rainbow' : 'gold', 1600);
    AUDIO.speak(`${tier.name}が あったよ！ ${ch.lines.letter}`, { pitch: ch.pitch });

    // 手紙＆ボーナス付与
    p.hasLetter = true;
    p.letterTier = tierId;
    p.stars += tier.pts;
    let effectLine = `⭐ +${tier.pts}`;
    if (tier.giveItem) {
      const gRes = grantItem(p, tier.giveItem);
      if (gRes.given) effectLine += ` ／ ${gRes.item.icon} ${gRes.item.name} ゲット！`;
    }
    if (tier.shield) {
      p.shield = true;
      effectLine += ' ／ 🛡️ おまもり ゲット！';
    }

    world.syncAllPlayerPositions(players, true);
    renderPlayerHud();
    await sleep(900, sid);
    gs.className = 'gacha-stars';

    await showEventCard(
      {
        badge: '📮 しょくいんしつ ポスト',
        img: DATA.EVENT_IMAGES.post,
        title: labelHead,
        text: `${p.name}、てがみを ゲットしたよ！\n${tier.bonusText}`,
        effect: effectLine,
        autoCloseMs: p.isCpu ? 2200 : null
      },
      sid
    );

    await world.closePostReset();
    world.setFollowPlayer(p.idx);
  }

  function waitPostTaps(tierId, sid) {
    return new Promise(resolve => {
      let taps = 0;
      $('postTapDots').textContent = '○○○';
      $('postTapBox').classList.add('on');

      const onTap = async () => {
        if (taps >= 3 || isStale(sid)) return;
        AUDIO.initAudio();
        taps++;
        $('postTapDots').textContent = '●'.repeat(taps) + '○'.repeat(3 - taps);
        SFX.creak(taps);
        SFX.heart();
        showBigPop(['あるかな…？', 'どきどき…！', 'せーのっ！！'][taps - 1], 'gold', 650);
        await world.postTapStage(taps, tierId);
        if (taps >= 3) {
          pendingPostTap = null;
          $('postTapBox').classList.remove('on');
          resolve();
        }
      };

      $('btnPostTap').onclick = onTap;
      pendingPostTap = onTap;
    });
  }

  /* ============ 🏫 2年1組 ゴール祝福イベント ============ */
  async function runGoalEvent(p, sid) {
    const ch = DATA.CHAR_BY_ID[p.charId];
    finishCount++;
    p.finished = true;
    p.finishOrder = finishCount;
    p.stars += finishCount === 1 ? 25 : finishCount === 2 ? 15 : 10;
    renderPlayerHud();

    flashScreen('rainbow');
    SFX.goalCheer();
    showBigPop(`🎊 ${p.name}\n2ねん1くみ ゴール！！`, 'rainbow', 2400);
    AUDIO.speak(`やったあ！ ${p.name}、${finishCount}いで ゴール！ ${ch.lines.goal}`, { pitch: ch.pitch });

    await world.playGoalCelebration(p.idx);
    if (isStale(sid)) return;

    await showEventCard(
      {
        badge: `🏫 2ねん1くみ ゴール（${finishCount}い）`,
        img: DATA.EVENT_IMAGES.goal,
        title: `🎉 おめでとう ${p.name}！！`,
        text: `クラスのみんな：「ありがとう〜！ てがみ だー！」\n${ch.lines.goal}`,
        effect: `🏆 ${finishCount}い ゴールボーナス ⭐ +${finishCount === 1 ? 25 : finishCount === 2 ? 15 : 10}`,
        autoCloseMs: p.isCpu ? 2600 : null
      },
      sid
    );
  }

  /* ============ 🎲 各ギミックマスの発動処理 ============ */
  async function triggerTileGimmick(p, sid) {
    const tile = DATA.BOARD_TILES[p.tile];
    const ch = DATA.CHAR_BY_ID[p.charId];
    const autoMs = p.isCpu ? 1850 : null;

    switch (tile.type) {
      /* ⭐ スター＆アイテムマス */
      case 'star': {
        SFX.star();
        p.stars += 3;
        const pickedId = pickSmartItem(p);
        const res = grantItem(p, pickedId);
        world.spawnConfetti(new THREE.Vector3(tile.x, 1.2, tile.z), 30);
        renderPlayerHud();
        const eff = res.given
          ? `⭐ +3 ＆ ${res.item.icon} ${res.item.name} ゲット！`
          : `もちものが いっぱい！ かわりに ⭐ +7 ゲット！`;
        AUDIO.speak('スターマス！ アイテム ゲット！', { pitch: ch.pitch });
        await showEventCard(
          {
            badge: '⭐ スターマス',
            title: 'きらきら スター はっけん！',
            text: res.given
              ? `${res.item.icon}「${res.item.name}」を もらったよ！\n${res.item.desc}`
              : 'スターを たくさん もらったよ！',
            effect: eff,
            autoCloseMs: autoMs
          },
          sid
        );
        return false;
      }

      /* 👋 ともだちハイタッチマス */
      case 'friend': {
        SFX.clap();
        p.stars += 3;
        p.greetings++;
        AUDIO.speak('ともだちと ハイタッチ！ 2マス すすむよ！', { pitch: ch.pitch });
        await world.playFriendHi5(p.tile, p.idx);
        if (isStale(sid)) return false;
        renderPlayerHud();
        await showEventCard(
          {
            badge: '👋 ともだちマス',
            title: 'いえーい！ ハイタッチ！',
            text: 'ドアから ともだちが でてきたよ！\n「てがみがかり がんばってね！」',
            effect: '⭐ +3 ＆ +2マス すすむ！',
            autoCloseMs: autoMs
          },
          sid
        );
        await chainMove(p, 2, false, sid);
        return false;
      }

      /* ✈️ かみひこうきワープマス */
      case 'plane': {
        SFX.plane();
        p.stars += 4;
        AUDIO.speak('わあ！ かみひこうきだ！ 3マス びゅーんと すすむよ！', { pitch: ch.pitch });
        await showEventCard(
          {
            badge: '✈️ かみひこうきマス',
            img: DATA.EVENT_IMAGES.plane,
            title: 'おおきな かみひこうき だ！',
            text: '7くみから かみひこうきが とんできた！\nのって びゅーーんと すすもう！',
            effect: '✈️ 一気に +3マス ひこうワープ！ ⭐ +4',
            autoCloseMs: autoMs
          },
          sid
        );
        if (isStale(sid)) return false;
        const fromTile = p.tile;
        const target = p.hasLetter ? Math.max(0, p.tile - 3) : Math.min(DATA.MAX_TILE, p.tile + 3);
        p.tile = target;
        SFX.plane();
        await world.playPaperPlaneFly(p.idx, fromTile, target, players);
        world.syncAllPlayerPositions(players, true);
        renderPlayerHud();
        if (!p.hasLetter && p.tile === DATA.MAX_TILE) await runPostEvent(p, sid);
        else if (p.hasLetter && p.tile === 0) await runGoalEvent(p, sid);
        return false;
      }

      /* 🔔 すずのま ジャンプチャレンジマス */
      case 'bell': {
        AUDIO.speak('すずのま チャレンジ！ ジャンプして すずを ならそう！', { pitch: ch.pitch });
        let rung = 0;
        if (p.isCpu) {
          rung = pick([2, 2, 3, 1, 3]);
          for (let i = 0; i < rung; i++) {
            SFX.bell(i);
            world.ringBell(i, p.idx);
            await sleep(360, sid);
            if (isStale(sid)) return false;
          }
        } else {
          rung = await runBellMiniGame(p, sid);
          if (isStale(sid)) return false;
        }
        const gainSteps = Math.max(1, rung);
        p.stars += gainSteps * 2;
        renderPlayerHud();
        await showEventCard(
          {
            badge: '🔔 すずのま チャレンジ',
            img: DATA.EVENT_IMAGES.bell,
            title: rung >= 3 ? '🎵 ぜんぶ なった！ パーフェクト！' : `🔔 ${rung}こ ならしたよ！`,
            text: rung >= 3 ? 'きれいな おとが ろうかに ひびいたよ！' : 'すずを ならして げんき いっぱい！',
            effect: `⭐ +${gainSteps * 2} ＆ +${gainSteps}マス すすむ！`,
            autoCloseMs: autoMs
          },
          sid
        );
        await chainMove(p, gainSteps, false, sid);
        return false;
      }

      /* 👀 せんせい だるまさんがころんだマス */
      case 'teacher': {
        SFX.alert();
        world.spawnTeacherNpc(p.tile);
        AUDIO.speak('あっ、せんせいだ！ よそみ している ときに ストップしよう！', { pitch: ch.pitch });

        let safe = false;
        if (p.isCpu) {
          world.setTeacherLook(true);
          await sleep(600, sid);
          safe = Math.random() < (isLastPlace(p) ? 0.7 : 0.55);
          world.setTeacherLook(!safe);
          await sleep(500, sid);
        } else {
          safe = await runTeacherMiniGame(sid);
          if (isStale(sid)) return false;
        }

        await world.dismissTeacher();
        world.setFollowPlayer(p.idx);

        if (safe) {
          SFX.good();
          p.stars += 3;
          p.greetings++;
          renderPlayerHud();
          await showEventCard(
            {
              badge: '👀 せんせいマス',
              img: DATA.EVENT_IMAGES.teacher,
              title: '◎ ゆっくり あるけたね！',
              text: 'せんせい：「こんにちは！ ろうかを きれいに あるけて えらいね♪」',
              effect: '⭐ +3 ＆ +1マス すすむ！',
              autoCloseMs: autoMs
            },
            sid
          );
          await chainMove(p, 1, false, sid);
        } else {
          p.happenings++;
          if (p.shield) {
            p.shield = false;
            SFX.shield();
            world.syncAllPlayerPositions(players, true);
            renderPlayerHud();
            await showEventCard(
              {
                badge: '🛡️ おまもり はつどう！',
                img: DATA.EVENT_IMAGES.teacher,
                title: 'あんぜんおまもりが まもった！',
                text: 'あわてて とまったよ！ おまもりのおかげで もどらずに セーフ！',
                effect: '🛡️ もどり キャンセル！',
                autoCloseMs: autoMs
              },
              sid
            );
          } else {
            SFX.scold();
            await showEventCard(
              {
                badge: '👀 せんせいマス',
                img: DATA.EVENT_IMAGES.teacher,
                title: 'あちゃ〜！ みつかっちゃった！',
                text: 'せんせい：「こらこら、ろうかは はしらないで あるこうね〜！」',
                effect: '💦 2マス もどる',
                autoCloseMs: autoMs
              },
              sid
            );
            await chainMove(p, 2, true, sid);
          }
        }
        return false;
      }

      /* 💧 そうじのみずたまりマス */
      case 'wet': {
        SFX.slip();
        await world.playSlipAnim(p.idx);
        if (isStale(sid)) return false;

        // なんとたまに勢いあまって前に+2マス滑っちゃう爆笑ミラクル！
        const miracleChance = isLastPlace(p) ? 0.45 : 0.28;
        const miracle = Math.random() < miracleChance;

        if (miracle) {
          SFX.good();
          p.stars += 3;
          renderPlayerHud();
          AUDIO.speak('わーっ、まえに すべっちゃった！ ラッキー！', { pitch: ch.pitch });
          await showEventCard(
            {
              badge: '💧 ミラクル スリップ！',
              title: 'つるーーーん！！ まえに すべった！？',
              text: 'そうじの みずたまりで ものすごい スピードで まえへ スライド！',
              effect: '😆 ラッキー！ +2マス すすむ ＆ ⭐ +3',
              autoCloseMs: autoMs
            },
            sid
          );
          await chainMove(p, 2, false, sid);
        } else {
          p.happenings++;
          if (p.shield) {
            p.shield = false;
            SFX.shield();
            world.syncAllPlayerPositions(players, true);
            renderPlayerHud();
            await showEventCard(
              {
                badge: '🛡️ おまもり はつどう！',
                title: 'すべらずに ふんばった！',
                text: 'あんぜんおまもりが つるっと すべるのを ふせいだよ！',
                effect: '🛡️ もどり キャンセル！',
                autoCloseMs: autoMs
              },
              sid
            );
          } else {
            AUDIO.speak('あわわ、みずたまりで すべっちゃった！', { pitch: ch.pitch });
            await showEventCard(
              {
                badge: '💧 みずたまりマス',
                title: 'つるっと すべった〜！',
                text: 'そうじの あとで ゆかが ぬれてたよ！',
                effect: '💦 2マス もどる',
                autoCloseMs: autoMs
              },
              sid
            );
            await chainMove(p, 2, true, sid);
          }
        }
        return false;
      }

      /* ⚽ ボール＆台車 ジャンプ回避チャレンジ */
      case 'cart': {
        const isBall = tile.sub === 'ball';
        const label = isBall ? '⚽ ボール' : '🛒 だいしゃ';
        AUDIO.speak(`${isBall ? 'ボール' : 'だいしゃ'}が とんでくる！ タイミングよく ジャンプしよう！`, { pitch: ch.pitch });

        let dodged = false;
        if (p.isCpu) {
          await sleep(450, sid);
          dodged = Math.random() < 0.65;
        } else {
          dodged = await runTimingMiniGame(label, sid);
          if (isStale(sid)) return false;
        }

        if (dodged) SFX.good();
        else SFX.bump();
        await world.playHazardAnim(p.tile, tile.sub, p.idx, dodged);
        if (isStale(sid)) return false;

        if (dodged) {
          p.stars += 4;
          renderPlayerHud();
          await showEventCard(
            {
              badge: `${label} チャレンジ`,
              title: '🌟 ナイス ジャンプ！！',
              text: `とんできた ${isBall ? 'ボール' : 'だいしゃ'}を 華麗に とびこえたよ！`,
              effect: '⭐ +4 ＆ +2マス すすむ！',
              autoCloseMs: autoMs
            },
            sid
          );
          await chainMove(p, 2, false, sid);
        } else {
          p.happenings++;
          if (p.shield) {
            p.shield = false;
            SFX.shield();
            world.syncAllPlayerPositions(players, true);
            renderPlayerHud();
            await showEventCard(
              {
                badge: '🛡️ おまもり はつどう！',
                title: 'ガード せいこう！',
                text: 'おまもりのおかげで ころばずに すんだよ！',
                effect: '🛡️ もどり キャンセル！',
                autoCloseMs: autoMs
              },
              sid
            );
          } else {
            await showEventCard(
              {
                badge: `${label} ハプニング`,
                title: 'いたた… ぶつかっちゃった！',
                text: `ころんで ちょっと もどっちゃった！ つぎは ジャンプしよう！`,
                effect: '💦 1マス もどる',
                autoCloseMs: autoMs
              },
              sid
            );
            await chainMove(p, 1, true, sid);
          }
        }
        return false;
      }

      /* 🎩 こうちょうせんせいマス（エクストラターン！） */
      case 'kocho': {
        SFX.good();
        p.stars += 5;
        p.greetings++;
        AUDIO.speak('こうちょうせんせいだ！ りっぱな てがみがかりだね！ もう1かい サイコロを ふれるよ！', { pitch: 0.88 });
        await world.playKochoGreet(p.idx);
        world.setFollowPlayer(p.idx);
        renderPlayerHud();
        await showEventCard(
          {
            badge: '🎩 こうちょうせんせいマス',
            title: '「りっぱな てがみがかりだね！」',
            text: 'こうちょうせんせいに げんきに あいさつ できたよ！\nごほうびに もう1かい サイコロが ふれる！',
            effect: '⭐ +5 ＆ 🎲 もう1かい サイコロ！',
            autoCloseMs: autoMs
          },
          sid
        );
        return true; // エクストラターン！
      }

      /* 🐠 すいそうのよこみちマス */
      case 'aquarium': {
        SFX.bubble();
        p.stars += 4;
        const itemId = pickSmartItem(p);
        const res = grantItem(p, itemId);
        AUDIO.speak('すいそうの さかなに えさを あげたよ！ ぱくぱく！', { pitch: ch.pitch });
        await world.playAquariumFeed();
        world.setFollowPlayer(p.idx);
        renderPlayerHud();
        const eff = res.given
          ? `⭐ +4 ＆ ${res.item.icon} ${res.item.name} ＆ +1マス！`
          : `⭐ +8 ＆ +1マス！`;
        await showEventCard(
          {
            badge: '🐠 すいそうの よこみち',
            img: DATA.EVENT_IMAGES.aquarium,
            title: 'さかなたちが ぱくぱく♪',
            text: 'すいそうの さかなに えさを あげたよ！\nポストは もう 目のまえ！',
            effect: eff,
            autoCloseMs: autoMs
          },
          sid
        );
        await chainMove(p, 1, false, sid);
        return false;
      }

      /* 📢 こうないほうそう（ハテナ）マス */
      case 'broadcast': {
        return await runBroadcastEvent(p, sid);
      }

      default:
        return false;
    }
  }

  /**
   * ギミックによる二次移動（ポスト・ゴール到達のみ再判定し、通常マス連鎖による無限ループは防止）
   */
  async function chainMove(p, steps, isBackward, sid) {
    const res = await movePlayerSteps(p, steps, isBackward, sid);
    if (isStale(sid)) return;
    if (res.reachedPost) await runPostEvent(p, sid);
    else if (res.reachedGoal) await runGoalEvent(p, sid);
  }

  /* ============ 📢 校内放送（全員巻き込み＆逆転調整）イベント ============ */
  async function runBroadcastEvent(p, sid) {
    SFX.broadcast();
    const ranks = getRankList();
    const gap = players.length > 1 ? playerProgress(ranks[0]) - playerProgress(ranks[ranks.length - 1]) : 0;

    // 差がついているときは逆転イベントの重みをアップして盛り上げる！
    const pool = DATA.BROADCAST_EVENTS.slice();
    if (players.length > 1 && gap >= 6) {
      pool.push(DATA.BROADCAST_EVENTS.find(e => e.id === 'senpai_cheer'));
      pool.push(DATA.BROADCAST_EVENTS.find(e => e.id === 'jimu_wind'));
    }
    // 1人プレイ時は「きくつぎせんぱいの応援」等を自分用に調整
    const ev = pick(pool);
    AUDIO.speak(`ピンポンパンポーン！ ${ev.title}`, { pitch: 1.05 });

    await showEventCard(
      {
        badge: '📢 こうないほうそう',
        img: DATA.EVENT_IMAGES.broadcast,
        title: `${ev.icon} ${ev.title}`,
        text: ev.text,
        effect: '✨ ハプニング はっせい！',
        autoCloseMs: p.isCpu ? 2100 : null
      },
      sid
    );
    if (isStale(sid)) return false;

    if (ev.kind === 'all_forward') {
      for (const pl of players) {
        if (pl.finished) continue;
        await chainMove(pl, ev.amount, false, sid);
        if (isStale(sid)) return false;
      }
      world.setFollowPlayer(p.idx);
      return false;
    }

    if (ev.kind === 'catchup') {
      const targetP = players.length > 1 ? ranks[ranks.length - 1] : p;
      const itId = pick(['dash', 'kiraDice', 'rocket']);
      grantItem(targetP, itId);
      targetP.stars += 3;
      renderPlayerHud();
      showBigPop(`📣 ${targetP.name}\n+3マス ＆ アイテム！`, 'rainbow', 1200);
      await chainMove(targetP, 3, false, sid);
      world.setFollowPlayer(p.idx);
      return false;
    }

    if (ev.kind === 'self_boost') {
      if (ev.giveItem) grantItem(p, pickSmartItem(p));
      p.stars += 3;
      renderPlayerHud();
      await chainMove(p, ev.amount, false, sid);
      return false;
    }

    if (ev.kind === 'extra_turn') {
      return true;
    }

    if (ev.kind === 'leader_help') {
      const leader = ranks[0];
      leader.stars += 5;
      leader.happenings++;
      renderPlayerHud();
      if (leader.shield) {
        leader.shield = false;
        SFX.shield();
        showBigPop(`🛡️ ${leader.name}は おまもりでセーフ！`, 'gold', 1000);
        world.syncAllPlayerPositions(players, true);
      } else {
        showBigPop(`📄 ${leader.name} おてつだい\n2マスもどる ＆ ⭐+5`, 'pink', 1100);
        await chainMove(leader, 2, true, sid);
      }
      world.setFollowPlayer(p.idx);
      return false;
    }

    if (ev.kind === 'star_rain') {
      players.forEach(pl => {
        if (!pl.finished) pl.stars += 4;
      });
      grantItem(p, pickSmartItem(p));
      SFX.star();
      const t = DATA.BOARD_TILES[p.tile];
      world.spawnConfetti(new THREE.Vector3(t.x, 1.5, t.z), 55);
      renderPlayerHud();
      return false;
    }

    return false;
  }

  /* ============ ミニチャレンジ 3種（ワンボタンで誰でも爽快！） ============ */

  /** 🔔 すずのま：2.4秒以内に最大3回ジャンプタップ！ */
  function runBellMiniGame(p, sid) {
    return new Promise(resolve => {
      const box = $('miniGameBox');
      $('mgTitle').textContent = '🔔 すずのま ジャンプチャレンジ！';
      $('mgDesc').textContent = '2びょうの あいだに 3かい タップして すずを ならそう！';
      $('mgMeterWrap').classList.remove('on');
      $('mgStatus').textContent = '🔔 0 / 3';
      $('btnMiniAction').textContent = '⬆️ ジャンプで ならす！';
      box.classList.add('on');

      let count = 0;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        pendingMiniTap = null;
        box.classList.remove('on');
        resolve(count);
      };

      const onTap = () => {
        if (done) return;
        AUDIO.initAudio();
        count++;
        SFX.bell(count - 1);
        world.ringBell(count - 1, p.idx);
        $('mgStatus').textContent = `🔔 ${count} / 3`;
        if (count >= 3) {
          setTimeout(finish, 260);
        }
      };

      $('btnMiniAction').onclick = onTap;
      pendingMiniTap = onTap;
      const timer = setTimeout(finish, 2500);
    });
  }

  /** 👀 せんせい：だるまさんがころんだストップ */
  function runTeacherMiniGame(sid) {
    return new Promise(resolve => {
      const box = $('miniGameBox');
      $('mgTitle').textContent = '👀 せんせい だるまさんがころんだ！';
      $('mgDesc').textContent = '「🙈 よそみちゅう！」の ときに おそう！';
      $('mgMeterWrap').classList.remove('on');
      $('btnMiniAction').textContent = '✋ いま すすむ！';
      box.classList.add('on');

      let looking = true;
      let done = false;
      const updateLook = () => {
        world.setTeacherLook(looking);
        $('mgStatus').textContent = looking ? '👀 せんせいが みてる！' : '🙈 よそみちゅう！ いまだ！';
        $('mgStatus').style.color = looking ? '#e03131' : '#2b8a3e';
        SFX.tick();
      };
      updateLook();

      const iv = setInterval(() => {
        if (isStale(sid)) {
          finish(true);
          return;
        }
        looking = !looking;
        updateLook();
      }, 650);

      const finish = safe => {
        if (done) return;
        done = true;
        clearInterval(iv);
        clearTimeout(timeout);
        pendingMiniTap = null;
        $('mgStatus').style.color = '';
        box.classList.remove('on');
        resolve(safe);
      };

      const onTap = () => {
        AUDIO.initAudio();
        finish(!looking);
      };

      $('btnMiniAction').onclick = onTap;
      pendingMiniTap = onTap;
      const timeout = setTimeout(() => finish(!looking), 5000);
    });
  }

  /** ⚽ ボール＆台車：タイミングバー ジャンプ回避 */
  function runTimingMiniGame(label, sid) {
    return new Promise(resolve => {
      const box = $('miniGameBox');
      $('mgTitle').textContent = `${label} ジャンプ チャレンジ！`;
      $('mgDesc').textContent = 'みどりの ゾーンで ジャンプを おそう！';
      $('mgMeterWrap').classList.add('on');
      $('mgStatus').textContent = 'ねらって…！';
      $('btnMiniAction').textContent = '⬆️ ジャンプ！！';
      box.classList.add('on');

      let pos = 0;
      let dir = 1;
      let done = false;
      let rafId = 0;
      let lastT = performance.now();

      const tick = now => {
        if (done) return;
        if (isStale(sid)) {
          finish(false);
          return;
        }
        const dt = Math.min(0.05, (now - lastT) / 1000);
        lastT = now;
        pos += dir * dt * 115;
        if (pos >= 100) { pos = 100; dir = -1; }
        if (pos <= 0) { pos = 0; dir = 1; }
        $('mgCursor').style.left = `${pos}%`;
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);

      const finish = ok => {
        if (done) return;
        done = true;
        cancelAnimationFrame(rafId);
        clearTimeout(timeout);
        pendingMiniTap = null;
        box.classList.remove('on');
        resolve(ok);
      };

      const onTap = () => {
        AUDIO.initAudio();
        const ok = pos >= 33 && pos <= 67;
        finish(ok);
      };

      $('btnMiniAction').onclick = onTap;
      pendingMiniTap = onTap;
      const timeout = setTimeout(() => finish(false), 4500);
    });
  }

  /* ============ 🏆 最終結果・表彰台画面 ============ */
  async function showFinalResult(sid) {
    if (isStale(sid)) return;
    gameState = 'result';
    hideAllDockControls();
    document.body.classList.remove('playing');

    const ranked = getRankList();
    const winner = ranked[0];
    const wChar = DATA.CHAR_BY_ID[winner.charId];

    $('resHeadline').textContent = `🏆 ゆうしょうは ${winner.name}！！`;
    $('resWinnerCard').innerHTML = `
      <img src="${wChar.img}" alt="${winner.name}">
      <div>
        <div class="rw-crown">👑 てがみがかり チャンピオン</div>
        <div class="rw-name">${escapeHtml(winner.name)}</div>
        <div class="rw-line">「${wChar.lines.goal}」</div>
      </div>`;

    const medals = ['🥇', '🥈', '🥉'];
    $('resRanking').innerHTML = ranked
      .map((p, i) => {
        const ch = DATA.CHAR_BY_ID[p.charId];
        const status = p.finished
          ? '🏫 2ねん1くみ ゴール！'
          : p.hasLetter
          ? `✉️ ゴールまで あと ${p.tile}マス`
          : `📮 ポストまで あと ${DATA.MAX_TILE - p.tile}マス`;
        return `
          <div class="rk-row${i === 0 ? ' first' : ''}">
            <span class="rk-medal">${medals[i] || `${i + 1}い`}</span>
            <img class="rk-face" src="${ch.img}" alt="${p.name}">
            <div>
              <div class="rk-name">${escapeHtml(p.name)}${p.isCpu ? ' <small>(CPU)</small>' : ''}</div>
              <div class="rk-sub">${status}</div>
            </div>
            <div class="rk-stars">⭐ ${p.stars}</div>
          </div>`;
      })
      .join('');

    // みんなで笑顔になれる特別賞！
    const starKing = players.slice().sort((a, b) => b.stars - a.stars)[0];
    const greetKing = players.slice().sort((a, b) => b.greetings - a.greetings)[0];
    const hapKing = players.slice().sort((a, b) => b.happenings - a.happenings)[0];
    const awards = [
      `🌟 スターおう：<b>${escapeHtml(starKing.name)}</b> (⭐${starKing.stars})`
    ];
    if (greetKing.greetings > 0) {
      awards.push(`👋 あいさつめいじん：<b>${escapeHtml(greetKing.name)}</b> (${greetKing.greetings}かい)`);
    }
    if (hapKing.happenings > 0) {
      awards.push(`😆 ハプニングおう：<b>${escapeHtml(hapKing.name)}</b> (${hapKing.happenings}かい)`);
    }
    $('resAwards').innerHTML = awards.map(a => `<div class="award-pill">${a}</div>`).join('');

    $('screenResult').classList.add('on');
    SFX.fanfare('r');
  }

  /* ============ 画面遷移＆イベントバインド ============ */
  function goTitle() {
    sessionId++;
    paused = false;
    gameState = 'title';
    AUDIO.hush();
    document.body.classList.remove('playing');
    document.querySelectorAll('.overlay').forEach(el => el.classList.remove('on'));
    $('eventModal').classList.remove('on');
    hideAllDockControls();
    world.clearDice();
    world.setTitleCamera();
    $('screenTitle').classList.add('on');
    syncAudioButtons();
  }

  function goSetup() {
    sessionId++;
    paused = false;
    gameState = 'setup';
    AUDIO.hush();
    document.body.classList.remove('playing');
    document.querySelectorAll('.overlay').forEach(el => el.classList.remove('on'));
    $('eventModal').classList.remove('on');
    hideAllDockControls();
    renderSetupSlots();
    $('screenSetup').classList.add('on');
  }

  $('btnToSetup').addEventListener('click', () => {
    AUDIO.initAudio();
    SFX.click();
    goSetup();
  });
  $('btnBackTitle').addEventListener('click', () => {
    SFX.click();
    goTitle();
  });
  $('btnStartGame').addEventListener('click', () => {
    SFX.good();
    startNewGame();
  });

  $('btnHow').addEventListener('click', () => {
    AUDIO.initAudio();
    SFX.click();
    $('modalHow').classList.add('on');
  });

  // カメラ視点切替
  $('btnCam').addEventListener('click', () => {
    SFX.click();
    camModeIdx = (camModeIdx + 1) % CAM_MODES.length;
    const m = CAM_MODES[camModeIdx];
    world.setCameraMode(m.id);
    $('btnCam').textContent = m.label;
  });

  // 拡大俯瞰マップ
  const openBigMap = () => {
    SFX.click();
    $('modalBigMap').classList.add('on');
  };
  $('btnBigMap').addEventListener('click', openBigMap);
  $('minimapPanel').addEventListener('click', openBigMap);
  $('btnCloseBigMap').addEventListener('click', () => {
    SFX.click();
    $('modalBigMap').classList.remove('on');
  });

  // ポーズメニュー
  $('btnPause').addEventListener('click', () => {
    SFX.click();
    paused = true;
    syncAudioButtons();
    $('modalPause').classList.add('on');
  });
  $('btnResume').addEventListener('click', () => {
    SFX.click();
    paused = false;
    $('modalPause').classList.remove('on');
  });
  $('btnPauseRestart').addEventListener('click', () => {
    SFX.click();
    startNewGame();
  });
  $('btnPauseSetup').addEventListener('click', () => {
    SFX.click();
    goSetup();
  });
  $('btnPauseTitle').addEventListener('click', () => {
    SFX.click();
    goTitle();
  });

  // 結果画面ボタン
  $('btnResReplay').addEventListener('click', () => {
    SFX.good();
    startNewGame();
  });
  $('btnResSetup').addEventListener('click', () => {
    SFX.click();
    goSetup();
  });
  $('btnResTitle').addEventListener('click', () => {
    SFX.click();
    goTitle();
  });

  // オーディオ設定トグル
  const bindAudio = (id, fn) => {
    $(id).addEventListener('click', () => {
      AUDIO.initAudio();
      fn();
      syncAudioButtons();
    });
  };
  bindAudio('btnToggleBgm', AUDIO.toggleBgm);
  bindAudio('btnPauseBgm', AUDIO.toggleBgm);
  bindAudio('btnToggleSfx', AUDIO.toggleSfx);
  bindAudio('btnPauseSfx', AUDIO.toggleSfx);
  bindAudio('btnToggleVoice', AUDIO.toggleVoice);
  bindAudio('btnPauseVoice', AUDIO.toggleVoice);

  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      SFX.click();
      btn.closest('.overlay').classList.remove('on');
    });
  });

  // キーボード操作（Space / Enter でサイコロ・決定・ミニゲーム！）
  window.addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = (e.key || '').toLowerCase();
    if (k === ' ' || k === 'enter') {
      if ($('modalBigMap').classList.contains('on')) return;
      if (pendingEvResolve) {
        e.preventDefault();
        SFX.click();
        pendingEvResolve();
      } else if (pendingPostTap) {
        e.preventDefault();
        pendingPostTap();
      } else if (pendingMiniTap) {
        e.preventDefault();
        pendingMiniTap();
      } else if (pendingRollResolve && !paused) {
        e.preventDefault();
        pendingRollResolve();
      }
    } else if (k === 'm' && gameState === 'playing') {
      $('modalBigMap').classList.toggle('on');
    } else if (k === 'escape') {
      if ($('modalBigMap').classList.contains('on')) {
        $('modalBigMap').classList.remove('on');
      } else if (gameState === 'playing') {
        paused = !paused;
        $('modalPause').classList.toggle('on', paused);
        syncAudioButtons();
      }
    }
  });

  window.addEventListener('resize', () => world.resize());

  /* ============ レンダリング＆マップ更新メインループ ============ */
  let lastTs = performance.now();
  function frame(ts) {
    requestAnimationFrame(frame);
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;

    world.update(paused ? 0 : dt);
    if (gameState === 'playing' || gameState === 'result') {
      overviewMap.render(paused ? 0 : dt, {
        players,
        currentIdx,
        targetTile
      });
    }
  }

  // 初期起動
  buildMapLegend();
  syncAudioButtons();
  world.setTitleCamera();
  requestAnimationFrame(frame);
})();
