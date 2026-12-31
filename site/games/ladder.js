// 사탕 사다리. 지팡이 사탕 사다리를 타고 내려간다. 인원이 많으면 조별 예선에서 선물에 닿은 사람만 결승에 오른다.
// 결승 사다리의 아래쪽은 눈구름에 가려 있고, 공개하면 걷히면서 끝까지 내려간다.
const CandyLadder = {
  GATHER_MS: 900, RUN_MS: 6500, END_MS: 1300, FINAL_MS: 8000, OPEN_MS: 3600,
  hasQualifiers: count => count > 8,
  HIDE_AT: 0.5,     // 결승에서 구름이 가리기 시작하는 높이
  ROWS: 10,
  SHAPE: 0.92,      // 사다리 한 벌의 가로/세로 비율. 화면이 넓어도 납작해지지 않고 PC와 모바일에서 같은 모양이다

  // rungs[줄] = 가로대가 이어 주는 왼쪽 기둥들. 같은 기둥 사이에 잇달아 놓지 않아 촘촘하게 뭉치지 않는다
  // 이길 자리(winner)를 따라 내려가면 닿는 곳에 선물을 둔다.
  build(seats, winner, random) {
    const n = seats.length, rungs = [];
    for (let r = 0; r < this.ROWS; r++) { const row = []; for (let c = 0; c < n - 1; c++) if (row.at(-1) !== c - 1 && !rungs[r - 1]?.includes(c) && random() < 0.58) row.push(c); rungs.push(row); }
    const target = rungs.reduce((c, row) => row.includes(c) ? c + 1 : row.includes(c - 1) ? c - 1 : c, seats.indexOf(winner));
    return { seats, rungs, target, winner };
  },

  // 조마다 그릴 칸. 비율(SHAPE)을 지키면서 가장 크게 그릴 수 있는 줄 수를 고른다. (x, y)는 칸의 가운데
  tile(i, n, w, h) {
    let best = null;
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols), tall = Math.min(h / rows, w / cols / this.SHAPE);
      if (!best || tall > best.h * 1.01) best = { cols, rows, h: tall };
    }
    const { cols, rows } = best, row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols, stepW = Math.min(w / cols, best.h * this.SHAPE * 1.12), tileH = Math.min(h / rows, best.h * 1.2);
    return { x: w / 2 + (i % cols - (inRow - 1) / 2) * stepW, y: h / 2 + (row - (rows - 1) / 2) * tileH, w: best.h * this.SHAPE, h: tileH };
  },

  // p(0~1)만큼 내려온 자리와, 거기까지 지나온 꺾인 점들. x는 기둥 번호, y는 0~1
  walk({ rungs }, i, p) {
    const points = [[i, 0]], at = p * (this.ROWS + 1);
    let c = i;
    for (let r = 0; r <= this.ROWS; r++) {
      const part = GameKit.clamp(at - r), to = r === this.ROWS ? c : rungs[r].includes(c) ? c + 1 : rungs[r].includes(c - 1) ? c - 1 : c;
      if (part <= 0) break;
      const down = to === c ? part : Math.min(1, part / 0.55), y = r + down;
      points.push([c, y / (this.ROWS + 1)]);
      if (to !== c && part > 0.55) points.push([c + (to - c) * (part - 0.55) / 0.45, y / (this.ROWS + 1)]);
      c = to;
    }
    return points;
  }
};

GAMES.ladder = Xmas.game({
  title: '사탕 사다리',
  isHeld: true,
  isCounted: CandyLadder.hasQualifiers,
  plan: count => {
    const { GATHER_MS, RUN_MS, END_MS, FINAL_MS, OPEN_MS } = CandyLadder;
    const finalAt = CandyLadder.hasQualifiers(count) ? GATHER_MS + RUN_MS + END_MS : 0;
    return { winner: 0, finalAt, finishMs: finalAt + GATHER_MS + FINAL_MS, openMs: OPEN_MS };
  },
  // 참가자 순서대로 기둥에 서므로 자리를 옮길 필요가 없다. 가로대는 당첨자와 상관없이 정해지고, 선물의 자리만 당첨자를 따른다.
  prepare: ({ plan, count, random, seatOf, winner }) => {
    const all = Array.from({ length: count }, (_, person) => seatOf(person)), best = seatOf(winner ?? 0), rounds = [];
    let seats = all;
    if (CandyLadder.hasQualifiers(count)) {
      const groups = Math.ceil(count / 7), ladders = Array.from({ length: groups }, (_, g) => {
        const group = all.filter((_, i) => Math.floor(i * groups / count) === g), lucky = group[Math.floor(random() * group.length)];
        return CandyLadder.build(group, group.includes(best) ? best : lucky, random);
      });
      rounds.push({ at: 0, ladders, runMs: CandyLadder.RUN_MS });
      seats = ladders.map(one => one.winner);
    }
    rounds.push({ at: plan.finalAt, ladders: [CandyLadder.build(seats, best, random)], runMs: CandyLadder.FINAL_MS, isFinal: true });
    return { rounds };
  },

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, { GATHER_MS, HIDE_AT } = CandyLadder;
    Xmas.night(ctx, w, h, shown, 0.93);
    const round = plan.rounds.findLast(({ at }) => t >= at), { ladders, isFinal } = round, inRound = t - round.at - GATHER_MS, n = ladders.length, topY = h * 0.1;
    const openMs = plan.finishMs + (count > 1 ? 0 : -CandyLadder.OPEN_MS), open = isFinal ? GameKit.clamp((t - openMs) / (CandyLadder.OPEN_MS - 700)) : 0;
    const p = isFinal ? GameKit.clamp(inRound / round.runMs) * HIDE_AT * 1.36 + GameKit.smooth(open) * (1 - HIDE_AT * 1.36) : GameKit.clamp(inRound / round.runMs), isEnd = p >= 1;
    if (n === 1 && w > h * 1.3) for (const [x, y] of [[0.06, 0.96], [0.14, 0.99], [0.94, 0.96], [0.86, 0.99]]) Xmas.tree(ctx, w * x, h * y, h * 0.17);
    ladders.forEach((ladder, g) => {
      const tile = CandyLadder.tile(g, n, w * 0.98, h - topY), k = ladder.seats.length, boxW = tile.w * 0.94, left = w * 0.01 + tile.x - boxW / 2, gap = boxW / k, line = Math.max(2, Math.min(gap * 0.13, h * 0.013));
      const size = Math.min(gap * 0.95, tile.h * 0.17), label = Math.max(8, Math.min(18, gap * 0.23)), y0 = topY + tile.y - tile.h * 0.5 + size + label * 2.6, y1 = topY + tile.y + tile.h * 0.5 - Math.min(gap, tile.h * 0.15), X = c => left + gap * (c + 0.5), Y = v => GameKit.mix(y0, y1, v);
      if (n > 1) GameTools.box(ctx, left - 2, topY + tile.y - tile.h * 0.49, boxW + 4, tile.h * 0.97, 8, '#ffffff14');
      const candy = (xa, ya, xb, yb) => {
        ctx.lineCap = 'round';
        ctx.setLineDash([]);
        for (const [width, color, dash] of [[line * 1.5, '#fff', []], [line * 1.5, Xmas.RED, [line * 1.4, line * 2.6]]]) {
          ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.lineWidth = width; ctx.lineCap = dash.length ? 'butt' : 'round'; ctx.strokeStyle = color; ctx.setLineDash(dash); ctx.stroke();
        }
        ctx.setLineDash([]);
      };
      for (let c = 0; c < k; c++) candy(X(c), y0, X(c), y1);
      ladder.rungs.forEach((row, r) => { for (const c of row) candy(X(c), Y((r + 1) / (CandyLadder.ROWS + 1)), X(c + 1), Y((r + 1) / (CandyLadder.ROWS + 1))); });
      const item = Math.min(gap * 0.75, tile.h * 0.12);
      // 선물의 자리는 시작하면 나타난다.
      for (let c = 0; c < k; c++) if (!s.isStarted) GameTools.text(ctx, '?', X(c), y1 + item * 0.55, item * 0.9, '#ffd84d'); else c === ladder.target ? Xmas.gift(ctx, X(c), y1 + item * 0.55, item, Xmas.RED) : Xmas.coal(ctx, X(c), y1 + item * 0.5, item * 0.4);

      const walks = ladder.seats.map((seat, i) => ({ seat, i, points: CandyLadder.walk(ladder, i, p) }));
      for (const { seat, points } of walks) {
        ctx.beginPath();
        for (const [c, v] of points) ctx.lineTo(X(c), Y(v));
        ctx.lineWidth = line * 0.9;
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.strokeStyle = s.color(seat);
        ctx.globalAlpha = 0.9;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const near = plan.rounds.length > 1 && isFinal ? GameKit.smooth((t - round.at) / 700) : 1;
      for (const { seat, i, points } of walks) {
        const [c, v] = points.at(-1), isWin = seat === ladder.winner, x = X(c), y = Y(v) + size * 0.12, isMoving = p > 0 && p < 1 && !s.isWaiting;
        const lost = isEnd && !isWin;
        ctx.save();
        ctx.globalAlpha = near < 1 ? 0.3 + near * 0.7 : 1;
        s.person(seat, x, GameKit.mix(y - size * 0.4, y, near), size, { pose: isEnd && isWin ? 'cheer' : isMoving ? 'run' : 'ready', stride: shown / 80 + i, alpha: lost ? 0.45 : 1 });
        // 이름은 출발한 곳에 두 줄로 엇갈려 쓴다.
        if (!s.isGone(seat)) GameTools.tag(ctx, s.name(seat), X(i), y0 - size - label * (i % 2 ? 1.9 : 0.8), label, w, k <= 3);
        ctx.restore();
      }
      if (isFinal && open < 1) {
        // 눈구름이 아래쪽을 가린다.
        const top = Y(HIDE_AT), away = GameKit.smooth(open * 2.2);
        ctx.globalAlpha = 1 - away;
        for (let r = 0; r < 7; r++) for (let i = 0; i < 9; i++) GameTools.ball(ctx, (i + (r % 2 ? 0.5 : 0)) / 8 * w + Math.sin(shown / 800 + i + r) * 6 + (i - 4) * away * w * 0.1, top + (h - top) * (r + 0.6) / 6, Math.max(w / 11, (h - top) * 0.14), r % 2 ? '#dfeaf2' : '#f4f9fc');
        ctx.globalAlpha = 1;
        if (count > 1) GameKit.pop(ctx, w, GameKit.mix(top, h, 0.5), '선물은 어디에?', Math.min(w, h) * 0.09, t - plan.finishMs + 1500, t > plan.finishMs ? 0 : Infinity);
      }
    });
    Sfx.step('tick', (isFinal ? 100 : 0) + Math.floor(p * (CandyLadder.ROWS + 1)));
    GameKit.badge(ctx, isFinal ? '결승' : `예선 ${n}개 조`);
  }
});
