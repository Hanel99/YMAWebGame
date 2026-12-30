// 눈밭 보물찾기. 산타가 흘린 선물을 찾아 눈밭을 판다. 상자를 파낸 사람만 다음 눈밭으로 가고, 마지막 상자들은 공개할 때 한꺼번에 연다.
const DIG = { RUN_MS: 900, DIG_MS: 2300, SHOW_MS: 1300, JUNK: ['돌멩이', '솔방울', '짝양말', '당근', '나뭇가지'] };

GAMES.dig = Xmas.game({
  title: '눈밭 보물찾기',
  isHeld: true,
  plan: (count, random) => {
    const rounds = [];
    let seats = Array.from({ length: count }, (_, i) => i), at = 0;
    for (;;) {
      const n = seats.length, isLast = n <= 4, keep = isLast ? n : Math.max(n <= 8 ? 3 : 4, Math.round(n * 0.5)), found = isLast ? seats : GameKit.shuffle([...seats], random).slice(0, keep);
      // 저마다 다 파낸 때. 마지막 눈밭에서는 모두 상자를 찾는다.
      rounds.push({ at, seats, found, isLast, digs: seats.map(seat => ({ seat, doneAt: DIG.RUN_MS + DIG.DIG_MS * (0.45 + random() * 0.55), junk: Math.floor(random() * DIG.JUNK.length) })) });
      at += DIG.RUN_MS + DIG.DIG_MS + DIG.SHOW_MS;
      if (isLast) break;
      seats = [...found].sort((a, b) => a - b);
    }
    return { rounds, winner: seats[Math.floor(random() * seats.length)], finishMs: at + 700, openMs: 2600 };
  },

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, k = plan.rounds.findLastIndex(({ at }) => t >= at), round = plan.rounds[k], inRound = t - round.at, n = round.seats.length;
    Xmas.plain(ctx, w, h, k + 3);
    for (const [x, y] of [[0.05, 0.17], [0.95, 0.2], [0.03, 0.98], [0.97, 0.99]]) Xmas.tree(ctx, w * x, h * y, h * 0.14);
    const layout = Xmas.rows(w, h, { top: 0.14, scale: 0.62, max: 0.25 }), openMs = t - plan.finishMs + (count < 2 ? 2600 : 0);
    const before = plan.rounds[k - 1], go = GameKit.smooth(inRound / DIG.RUN_MS);
    for (const [i, { seat, doneAt, junk }] of round.digs.entries()) {
      const to = layout(i, n), from = before ? layout(before.seats.indexOf(seat), before.seats.length) : s.place(seat, layout), { x, y, size } = before ? s.blend(from, to, go) : from;
      const isRunning = before && go < 1, isDug = inRound >= doneAt, since = inRound - doneAt, isFound = round.found.includes(seat), ground = y + size * 0.5, isDigging = !isRunning && !isDug && inRound > DIG.RUN_MS * (before ? 1 : 0.2);
      const isOut = isDug && !isFound, gx = to.x + to.size * 0.32, gy = to.y + to.size * 0.45, deep = GameKit.clamp((inRound - DIG.RUN_MS) / (doneAt - DIG.RUN_MS)), isWin = round.isLast && seat === plan.winner, lid = round.isLast && openMs > 1000 ? GameKit.smooth((openMs - 1000) / 350) : 0;
      // 구덩이와 옆에 쌓인 눈
      if (deep > 0) {
        for (const [d, r] of [[0.33, 0.13], [0.46, 0.09]]) GameTools.ball(ctx, gx + to.size * d * 0.9, gy, to.size * r * deep, '#fff');
        ctx.beginPath();
        ctx.ellipse(gx, gy, to.size * 0.24 * deep, to.size * 0.1 * deep, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#6f8ea6';
        ctx.fill();
      }
      const alpha = isOut ? GameKit.clamp(1 - (since - 700) / 700) * 0.6 : 1, strike = isDigging ? Math.sin(shown / 85 + i) : 0;
      s.person(seat, x - (isRunning ? 0 : size * 0.12), ground, size * 0.85, { alpha, pose: isRunning ? 'run' : isDug && isFound && since < 700 || (isWin && lid > 0) ? 'cheer' : 'ready', stride: shown / 75 + i, isLeft: isRunning && to.x < from.x, turn: strike * 0.1 + (isDigging ? 0.12 : 0), color: isOut ? '#5c6672' : undefined });
      if (isDigging) {
        // 삽과 튀는 눈
        ctx.beginPath();
        ctx.moveTo(x, ground - size * 0.42 + strike * size * 0.05);
        ctx.lineTo(gx - size * 0.05, gy - size * 0.05 + strike * size * 0.08);
        ctx.lineWidth = Math.max(2, size * 0.05);
        ctx.strokeStyle = '#8a5a34';
        ctx.stroke();
        GameTools.ball(ctx, gx - size * 0.04, gy - size * 0.03 + strike * size * 0.08, size * 0.07, '#8b98a5');
        for (let j = 0; j < 4; j++) { const f = (shown / 520 + j * 0.25 + i * 0.13) % 1; GameTools.ball(ctx, gx + f * size * (0.2 + j * 0.06), gy - Math.sin(f * Math.PI) * size * 0.45, size * 0.035, '#fff'); }
      }
      ctx.globalAlpha = alpha > 0 ? Math.min(1, alpha * 1.4) : 0;
      if (isDug) {
        const up = GameKit.smooth(since / 260), py = gy - up * size * 0.25, shake = round.isLast && ((openMs > 0 && openMs < 1000) || s.isWaiting) ? Math.sin(shown / 24 + i) * size * (openMs > 0 ? 0.03 : 0.012) : 0;
        if (isFound) {
          if (lid > 0 && isWin) GameTools.light(ctx, gx, py - size * 0.1, size * 0.8 * lid, 0.15, 0.55);
          Xmas.gift(ctx, gx + shake, py, size * 0.42, Xmas.GIFTS[seat % 5], lid);
          if (lid > 0) { if (isWin) Xmas.star(ctx, gx, py - size * 0.45 * lid, size * 0.17, '#ffd84d', shown / 500); else Xmas.coal(ctx, gx, py - size * 0.32 * lid, size * 0.13); }
        } else GameTools.tag(ctx, DIG.JUNK[junk], gx - size * 0.15, py - size * 0.35, Math.max(9, size * 0.2), w, true);
      }
      s.tag(seat, x, ground + Xmas.label(size) * 0.75, Xmas.label(size), n <= 12);
      ctx.globalAlpha = 1;
    }
    Xmas.flakes(ctx, w, h, shown, 26);
    GameKit.badge(ctx, round.isLast ? `마지막 상자 ${n}개` : `남은 사람 ${inRound >= DIG.RUN_MS + DIG.DIG_MS ? round.found.length : n}명`);
    if (round.isLast && count > 1) GameKit.pop(ctx, w, h * 0.08, '진짜 선물은 하나!', Math.min(w, h) * 0.085, t - plan.finishMs + 1500, t > plan.finishMs ? 0 : Infinity);
  }
});
