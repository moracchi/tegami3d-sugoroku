/* ============================================================================
   てがみがかり 3D すごろく - 俯瞰（ふかん）校舎マップレンダラー
   常時表示ミニマップ ＆ 拡大全体マップの両方を高精細に描画
   ============================================================================ */
(function (global) {
  'use strict';

  const DATA = global.GAME_DATA;
  const FONT = '"Hiragino Maru Gothic ProN","M PLUS Rounded 1c","Kiwi Maru","Hiragino Sans","Noto Sans JP",sans-serif';

  // 校舎Z範囲（俯瞰マッピング用）
  const Z_TOP = 1.5;
  const Z_BOT = -160;

  class OverviewMap {
    constructor(miniCanvas, bigCanvas) {
      this.miniCanvas = miniCanvas;
      this.bigCanvas = bigCanvas;
      this.charImgs = {};
      this.time = 0;

      // キャラ画像を事前ロードしてマップ上の顔アイコンとして使う
      DATA.CHARACTERS.forEach(c => {
        const img = new Image();
        img.src = c.img;
        this.charImgs[c.id] = img;
      });
    }

    /**
     * 毎フレーム呼び出し：ミニマップと（開いていれば）拡大マップを描画
     */
    render(dt, state) {
      this.time += dt;
      if (this.miniCanvas && this.miniCanvas.offsetWidth > 0) {
        this._drawToCanvas(this.miniCanvas, state, false);
      }
      if (this.bigCanvas && this.bigCanvas.offsetParent !== null && this.bigCanvas.offsetWidth > 0) {
        this._drawToCanvas(this.bigCanvas, state, true);
      }
    }

    _zToY(z, padTop, mapH) {
      const ratio = (Z_TOP - z) / (Z_TOP - Z_BOT);
      return padTop + ratio * mapH;
    }

    _drawToCanvas(canvas, state, isBig) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (!cssW || !cssH) return;

      const w = Math.round(cssW * dpr);
      const h = Math.round(cssH * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.scale(dpr, dpr);

      // 背景（やさしいクリーム色の校舎図面）
      ctx.fillStyle = '#fff9eb';
      ctx.fillRect(0, 0, cssW, cssH);

      const padTop = isBig ? 26 : 16;
      const padBot = isBig ? 34 : 22;
      const mapH = cssH - padTop - padBot;

      // 左：教室エリア / 右：廊下エリア
      const roomX = isBig ? 14 : 6;
      const roomW = isBig ? cssW * 0.40 : cssW * 0.44;
      const hallX = roomX + roomW + (isBig ? 6 : 3);
      const hallW = cssW - hallX - (isBig ? 16 : 8);

      // 1. 廊下の床（木目ゾーンとグレーゾーン）
      const grayY = this._zToY(-23, padTop, mapH);
      ctx.fillStyle = '#e7c694';
      this._roundRect(ctx, hallX, padTop, hallW, grayY - padTop, 8);
      ctx.fill();

      ctx.fillStyle = '#d3d8de';
      this._roundRect(ctx, hallX, grayY, hallW, padTop + mapH - grayY, 8);
      ctx.fill();

      // 廊下の外枠＆右側の窓ライン
      ctx.strokeStyle = '#8a6a4a';
      ctx.lineWidth = isBig ? 2.5 : 1.5;
      this._roundRect(ctx, hallX, padTop, hallW, mapH, 8);
      ctx.stroke();

      ctx.strokeStyle = '#74c0fc';
      ctx.lineWidth = isBig ? 4 : 2.5;
      ctx.beginPath();
      ctx.moveTo(hallX + hallW - 1, padTop + 6);
      ctx.lineTo(hallX + hallW - 1, padTop + mapH - 6);
      ctx.stroke();

      // 2. 左側の部屋群（原作の部屋配置そのまま！）
      const roomColors = [
        '#d3f9d8', '#ffe3ec', '#fff3bf', '#e7f5ff', '#f3f0ff',
        '#ffe8cc', '#e9ecef', '#fff0db', '#e6fcf5'
      ];
      DATA.ROOMS.forEach((r, idx) => {
        const y0 = this._zToY(r.z0, padTop, mapH);
        const y1 = this._zToY(r.z1, padTop, mapH);
        const rh = Math.max(8, y1 - y0 - 2);
        ctx.fillStyle = roomColors[idx % roomColors.length];
        this._roundRect(ctx, roomX, y0 + 1, roomW, rh, 5);
        ctx.fill();
        ctx.strokeStyle = '#b08b62';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 部屋名ラベル
        ctx.fillStyle = '#4a3520';
        const fs = isBig ? Math.min(13, Math.max(9, rh * 0.45)) : Math.min(9.5, Math.max(7, rh * 0.42));
        ctx.font = `800 ${fs}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const shortName = isBig
          ? r.name
          : r.name
              .replace('7くみ じゅんびしつ', 'じゅんびしつ')
              .replace('こうちょうしつ', 'こうちょう')
              .replace('スマイルルーム', 'スマイル')
              .replace('プレイルーム', 'プレイ');
        ctx.fillText(shortName, roomX + roomW / 2, y0 + 1 + rh / 2, roomW - 4);
      });

      // すいそうの横道（左側）
      {
        const y0 = this._zToY(-145.5, padTop, mapH);
        const y1 = this._zToY(-150.5, padTop, mapH);
        const rh = Math.max(10, y1 - y0);
        ctx.fillStyle = '#96f2d7';
        this._roundRect(ctx, roomX, y0, roomW + (hallX - roomX - roomW) + 2, rh, 5);
        ctx.fill();
        ctx.strokeStyle = '#12b886';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#087f5b';
        ctx.font = `800 ${isBig ? 11 : 8}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🐠 すいそう', roomX + roomW / 2, y0 + rh / 2);
      }

      // つきあたり：しょくいんしつ＆ポストエリア
      {
        const py = padTop + mapH + 3;
        const ph = padBot - 6;
        ctx.fillStyle = '#ffe3e3';
        this._roundRect(ctx, roomX, py, cssW - roomX - (isBig ? 16 : 8), ph, 7);
        ctx.fill();
        ctx.strokeStyle = '#e03e36';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#c92a2a';
        ctx.font = `900 ${isBig ? 13 : 9.5}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('📮 しょくいんしつ・てがみポスト', cssW / 2, py + ph / 2);
      }

      // 3. マス同士を結ぶコースライン
      const tileCoords = DATA.BOARD_TILES.map(t => {
        const tx = hallX + hallW * 0.5 + (t.x / 2.2) * (hallW * 0.36);
        const ty = this._zToY(t.z, padTop, mapH);
        return { x: tx, y: ty, tile: t };
      });

      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = isBig ? 5 : 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      tileCoords.forEach((c, i) => {
        if (i === 0) ctx.moveTo(c.x, c.y);
        else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();

      // 4. 全25マスの描画
      const tileR = isBig ? 11 : 6.2;
      tileCoords.forEach(({ x, y, tile }) => {
        const def = DATA.TILE_TYPES[tile.type];
        const isSpecial = tile.idx === 0 || tile.idx === DATA.MAX_TILE;
        const r = isSpecial ? tileR * 1.25 : tileR;

        // 目標着地マスのハイライト
        if (state && state.targetTile === tile.idx) {
          const pulse = 1 + Math.sin(this.time * 9) * 0.25;
          ctx.beginPath();
          ctx.arc(x, y, r * 1.65 * pulse, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 107, 155, 0.35)';
          ctx.fill();
          ctx.strokeStyle = '#ff4d7e';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = def.color;
        ctx.fill();
        ctx.lineWidth = isBig ? 2.2 : 1.5;
        ctx.strokeStyle = def.border;
        ctx.stroke();

        if (isBig) {
          ctx.font = `${isSpecial ? 14 : 11}px "Segoe UI Emoji","Apple Color Emoji",sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(def.icon, x, y + 0.5);

          // マス番号を横に小さく表示
          ctx.fillStyle = '#4a3520';
          ctx.font = `800 9px ${FONT}`;
          ctx.textAlign = 'left';
          ctx.fillText(tile.idx === 0 ? 'G' : tile.idx === DATA.MAX_TILE ? 'P' : String(tile.idx), x + r + 3, y);
        } else if (isSpecial) {
          ctx.fillStyle = '#fff';
          ctx.font = `900 8px ${FONT}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tile.idx === 0 ? 'G' : 'P', x, y + 0.5);
        }
      });

      // 5. プレイヤーの顔アイコンピン描画！
      if (state && state.players && state.players.length) {
        // ターン中プレイヤーを最前面に描画するためソート
        const drawOrder = state.players.slice().sort((a, b) => {
          if (a.idx === state.currentIdx) return 1;
          if (b.idx === state.currentIdx) return -1;
          return a.idx - b.idx;
        });

        drawOrder.forEach(p => {
          const ch = DATA.CHAR_BY_ID[p.charId];
          const tc = tileCoords[Math.max(0, Math.min(DATA.MAX_TILE, p.tile))];
          const same = state.players.filter(o => o.tile === p.tile);
          const posIdx = same.findIndex(o => o.idx === p.idx);

          const isActive = p.idx === state.currentIdx;
          const bob = isActive ? Math.sin(this.time * 7) * (isBig ? 3.5 : 2.2) : 0;
          const spread = isBig ? 22 : 12;
          const ox = same.length > 1 ? (posIdx - (same.length - 1) / 2) * spread : 0;

          const px = tc.x + ox;
          const py = tc.y + bob;
          const pr = isBig ? (isActive ? 17 : 14) : (isActive ? 11.5 : 9);

          // ターン中プレイヤーの後光リング
          if (isActive) {
            const gPulse = 1 + Math.sin(this.time * 6) * 0.16;
            ctx.beginPath();
            ctx.arc(px, py, pr * 1.38 * gPulse, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 224, 102, 0.55)';
            ctx.fill();
          }

          // 丸アイコン描画
          ctx.save();
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fillStyle = ch.bgSoft;
          ctx.fill();
          ctx.clip();

          const img = this.charImgs[p.charId];
          if (img && img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, px - pr, py - pr, pr * 2, pr * 2);
          } else {
            ctx.fillStyle = ch.color;
            ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
          }
          ctx.restore();

          // 外枠リング
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.lineWidth = isActive ? 3 : 2;
          ctx.strokeStyle = isActive ? '#ffe066' : ch.color;
          ctx.stroke();

          // 進行方向バッジ（行き↓ / 帰り↑）
          ctx.fillStyle = p.hasLetter ? '#e5483f' : '#2f8f63';
          const dirY = p.hasLetter ? py - pr - 3 : py + pr + 3;
          ctx.beginPath();
          if (p.hasLetter) {
            ctx.moveTo(px, dirY - 5);
            ctx.lineTo(px - 4.5, dirY + 2);
            ctx.lineTo(px + 4.5, dirY + 2);
          } else {
            ctx.moveTo(px, dirY + 5);
            ctx.lineTo(px - 4.5, dirY - 2);
            ctx.lineTo(px + 4.5, dirY - 2);
          }
          ctx.closePath();
          ctx.fill();

          // 手紙所持アイコン
          if (p.hasLetter) {
            ctx.font = `${isBig ? 14 : 10}px "Segoe UI Emoji","Apple Color Emoji",sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('✉️', px + pr * 0.85, py - pr * 0.65);
          }

          // 拡大マップでは名前タグも表示
          if (isBig) {
            ctx.fillStyle = 'rgba(47, 93, 74, 0.92)';
            const label = p.name;
            ctx.font = `800 10px ${FONT}`;
            const tw = ctx.measureText(label).width + 10;
            this._roundRect(ctx, px - tw / 2, py + pr + 6, tw, 15, 7);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, px, py + pr + 13.5);
          }
        });
      }

      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }
  }

  global.OverviewMap = OverviewMap;
})(window);
