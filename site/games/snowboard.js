// 스노보드. 눈 덮인 산을 내려온다. 나무나 눈사람에 부딪히면 넘어져 늦어진다. 먼저 결승선을 지나면 이긴다. 나머지도 멈추지 않고 끝까지 내려간다.
const BOARD = { STEPS: 38, STEP_MS: 480, VIEW: 0.3 };   // VIEW: 화면에 보이는 길이(전체를 1로 본다)

Xmas.scenes.snowboard = Xmas.game({
  title: '스노보드',
  isCounted: true,
  plan: (count, random) => ({ ...Xmas.course(count, random, { steps: BOARD.STEPS, fall: 0.07, back: 0 }), finishMs: BOARD.STEPS * BOARD.STEP_MS }),

  draw(s) {
    const { ctx, w, h, shown, plan, count } = s, t = Math.max(0, shown - s.startMs), after = Math.max(0, t - plan.finishMs), step = Math.min(BOARD.STEPS, t / BOARD.STEP_MS), at = plan.at.map(list => Xmas.along(list, step)), lead = at.reduce((a, p, i) => p > at[a] ? i : a, 0);
    // t는 공개하는 동안에도 흐르는 시간, after는 1등이 들어온 뒤 지난 시간이다.
    // 앞선 사람이 화면 아래쪽에 오도록 따라간다.
    const camera = GameKit.mix(BOARD.VIEW * -0.3, at[lead] - BOARD.VIEW * 0.72, GameKit.smooth(at[lead] / 0.24)), brake = GameKit.clamp(after / 1000), Y = p => (p - camera) / BOARD.VIEW * h, size = Math.min(h * 0.13, w * 0.11, Math.sqrt(w * h / (count + 4)) * 0.4);
    ctx.fillStyle = '#e3eef6';
    ctx.fillRect(0, 0, w, h);
    const cells = 90;
    for (let i = Math.floor((camera - 0.03) * cells); i < (camera + BOARD.VIEW + 0.06) * cells; i++) {
      const random = GameTools.random(i * 97 + 5000), x = random() * w, y = Y((i + random()) / cells);
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.05, h * 0.008, 0.1, 0, Math.PI * 2);
      ctx.fillStyle = '#cfe0ec';
      ctx.fill();
      if (i % 2) for (const side of [0, 1]) Xmas.tree(ctx, side ? w * (0.955 + random() * 0.05) : w * (random() * 0.05), y, h * 0.15);
    }
    const goalY = Y(1), cell = w / 40;
    if (goalY < h + 30) for (let c = 0; c < 40; c++) for (let r = 0; r < 2; r++) { ctx.fillStyle = (c + r) % 2 ? '#fff' : GameTools.INK; ctx.fillRect(c * cell, goalY + (r - 1) * h * 0.016, cell, h * 0.016); }
    const lane = seat => (w - GameKit.rankingRoom(w)) * (0.1 + 0.8 * (s.personOf(seat) + 0.5) / count), phase = seat => s.personOf(seat) * 2.1, list = at.map((reached, seat) => {
      // 1등은 결승선을 지나 미끄러지다 서고, 나머지는 그대로 달려 화면 아래로 내려간다.
      const p = reached + (seat === plan.winner ? 0.045 * (1 - (1 - brake) ** 2) : after / BOARD.STEP_MS / BOARD.STEPS * (1.3 + seat % 4 * 0.12));
      const swayAt = seat === plan.winner ? Math.min(t, plan.finishMs) + 500 * (1 - (1 - brake) ** 2) : t, weave = Math.sin(swayAt / 520 + phase(seat)) * w * 0.022, fallK = plan.falls[seat].findLast(k => k - 1 <= step), since = fallK === undefined ? Infinity : t - (fallK - 1) * BOARD.STEP_MS;
      const y = Y(p) + size * 0.3 + (1 - Math.min(1, t / 900)) * (s.personOf(seat) % 2) * size * 0.35;
      return { seat, p, x: lane(seat) + (t > 0 ? weave * Math.min(1, t / 800) : 0), y, since, isLeft: Math.cos(t / 520 + phase(seat)) < 0 };
    });
    // 부딪힐 나무와 눈사람은 넘어질 곳에 미리 서 있다.
    plan.falls.forEach((falls, seat) => falls.forEach(k => {
      const y = Y(plan.at[seat][k - 1]) + size * 0.55, x = lane(seat) + Math.sin((k - 1) * BOARD.STEP_MS / 520 + phase(seat)) * w * 0.022;
      if (y < -h * 0.05 || y > h * 1.2) return;
      if ((seat + k) % 3) Xmas.tree(ctx, x, y + size * 0.1, size * 1.1); else Xmas.snowman(ctx, x, y, size * 0.8);
    }));
    list.sort((a, b) => a.p - b.p);
    for (const spot of list) {
      const { seat, x, y, since, isLeft } = spot, isDown = since < BOARD.STEP_MS * 2, isWin = after > 0 && seat === plan.winner;
      s.mark(seat, x, y, size);
      if (y < size * 0.4) { spot.isBehind = true; continue; }
      if (y > h + size * 1.6) continue;
      if (t > 0 && !isDown && !isWin) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - (isLeft ? -1 : 1) * size * 0.25, y - size * 0.5, x - (isLeft ? -1 : 1) * size * 0.1, y - size * 1.1);
        ctx.lineWidth = size * 0.1;
        ctx.strokeStyle = '#b8cfdf';
        ctx.stroke();
      }
      if (!s.isGone(seat)) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(isDown ? Math.sin(since / 90) * 0.7 : t > 0 && !isWin ? (isLeft ? 0.22 : -0.22) : 0);
        GameTools.box(ctx, -size * 0.36, -size * 0.03, size * 0.72, size * 0.1, size * 0.05, GameTools.INK);
        GameTools.box(ctx, -size * 0.33, -size * 0.015, size * 0.66, size * 0.065, size * 0.03, Xmas.GIFTS[s.personOf(seat) % 5]);
        ctx.restore();
      }
      s.person(seat, x, y, size, { pose: isWin || isDown ? 'cheer' : 'ready', turn: isDown ? Math.sin(Math.min(1, since / 700) * Math.PI) * 1.5 : isWin ? 0 : isLeft ? 0.14 : -0.14 });
      if (isDown) for (let i = 0; i < 6; i++) { const q = GameKit.clamp(since / 600); ctx.globalAlpha = 1 - q; GameTools.ball(ctx, x + Math.cos(i) * size * q, y - size * 0.3 + Math.sin(i) * size * q * 0.7, size * 0.12, '#fff'); ctx.globalAlpha = 1; }
      if (since < 650) GameTools.tag(ctx, '쿵!', x, y - size * 1.2, Math.max(12, size * 0.3), w, true);
    }
    const behind = list.filter(({ isBehind }) => isBehind).length;
    for (const { seat, x, y, isBehind } of list) if (!isBehind) s.tag(seat, x, y + Xmas.label(size) * 0.95, Xmas.label(size), count <= 10 || seat === lead);
    Xmas.flakes(ctx, w, h, shown + Math.min(t, plan.finishMs) * 2, 40);
    Sfx.events('bump', plan.falls.flat().map(k => (k - 1) * BOARD.STEP_MS), Math.min(t, plan.finishMs));
    if (behind) GameKit.badge(ctx, `뒤처진 사람 ${behind}명`);
    const isFirst = seat => after > 0 && seat === plan.winner, ranking = at.map((p, seat) => ({ seat, p })).sort((a, b) => isFirst(b.seat) - isFirst(a.seat) || b.p - a.p);
    GameKit.ranking(ctx, w, h, ranking.map(({ seat }) => ({ name: s.name(seat), color: s.color(seat) })), { alpha: GameKit.clamp((t - 1200) / 500) });
  }
});
