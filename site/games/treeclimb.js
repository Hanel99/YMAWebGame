// 트리 꼭대기 별. 커다란 트리를 기어오른다. 떨어지는 장식에 맞으면 미끄러진다. 먼저 별을 잡은 사람이 이긴다.
const CLIMB = { STEPS: 38, STEP_MS: 500 };

Xmas.scenes.treeclimb = Xmas.game({
  title: '트리 꼭대기 별',
  isCounted: true,
  plan: (count, random) => ({ ...Xmas.course(count, random, { steps: CLIMB.STEPS, fall: 0.075, back: 0.9 }), finishMs: CLIMB.STEPS * CLIMB.STEP_MS }),

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, step = Math.min(CLIMB.STEPS, t / CLIMB.STEP_MS), ground = h * 0.93, top = h * 0.15, half = Math.min(w * 0.47, h * 0.62);
    Xmas.night(ctx, w, h, shown, 0.9);
    ctx.fillStyle = '#5b3d29';
    ctx.fillRect(w / 2 - w * 0.04, ground - h * 0.04, w * 0.08, h * 0.06);
    for (let i = 0; i < 6; i++) {
      const y0 = GameKit.mix(top, ground, i / 6.6), y1 = Math.min(ground, y0 + (ground - top) * 0.24), wide = half * (0.16 + 0.84 * (y1 - top) / (ground - top));
      ctx.beginPath();
      ctx.moveTo(w / 2, y0);
      ctx.lineTo(w / 2 + wide, y1);
      ctx.quadraticCurveTo(w / 2, y1 + h * 0.03, w / 2 - wide, y1);
      ctx.fillStyle = i % 2 ? '#23694a' : '#1d5a3f';
      ctx.fill();
    }
    const random = GameTools.random(31);
    for (let i = 0; i < 34; i++) { const p = 0.06 + random() * 0.9, side = random() * 2 - 1; GameTools.ball(ctx, w / 2 + side * half * p * 0.9, GameKit.mix(top, ground, p), h * 0.011, Math.sin(shown / 260 + i * 2) > 0 ? Xmas.GIFTS[i % 5] : '#ffe48a'); }
    const starR = Math.min(w, h) * 0.075;
    if (!s.isGone(plan.winner)) { GameTools.light(ctx, w / 2, top - starR * 0.4, starR * 2.6, 0.05, 0.6); Xmas.star(ctx, w / 2, top - starR * 0.4, starR, '#ffd84d', Math.sin(shown / 500) * 0.12); }

    const size = Math.min(h * 0.13, w * 0.12, Math.sqrt(w * h / (count + 4)) * 0.4), list = plan.at.map((at, seat) => {
      const p = Xmas.along(at, step), side = count > 1 ? (s.personOf(seat) + 0.5) / count * 2 - 1 : 0;
      return { seat, p, x: w / 2 + side * half * (0.05 + 0.95 * (1 - p)) * 0.92, y: GameKit.mix(ground + size * 0.25, top + size * 0.75, p), fallK: plan.falls[seat].findLast(k => k - 1 <= step) };
    }), lead = list.reduce((a, b) => b.p > a.p ? b : a);
    list.sort((a, b) => a.p - b.p);
    for (const { seat, p, x, y, fallK } of list) {
      const since = fallK === undefined ? Infinity : (step - fallK + 1) * CLIMB.STEP_MS, isHit = since < 1000;
      s.person(seat, x, y, size, { pose: s.isDone && seat === plan.winner ? 'cheer' : isHit ? 'cheer' : t > 0 && !s.isDone ? 'run' : 'ready', stride: shown / 85 + seat, isLeft: x > w / 2, turn: isHit ? Math.sin(since / 60) * 0.25 : 0 });
      if (isHit) {
        const q = since / 1000;
        GameTools.ball(ctx, x + Math.sin(seat * 5) * size * q, y - size * 1.05 + q * q * size * 3, size * 0.16, Xmas.GIFTS[seat % 5]);
        if (since < 700) GameTools.tag(ctx, '아얏!', x, y - size * 1.25, Math.max(10, size * 0.27), w, true);
      }
    }
    // 장식이 떨어지기 직전의 예고
    for (const { seat, x, y } of list) for (const k of plan.falls[seat]) { const q = step - k + 2; if (q > 0 && q < 1) GameTools.ball(ctx, x, GameKit.mix(top, y - size * 1.05, q), size * 0.16, Xmas.GIFTS[seat % 5]); }
    const isCrowded = count > 20 && lead.p > 0.55;   // 위쪽은 좁아서 앞선 사람만 이름을 쓴다
    for (const [i, { seat, x, y }] of list.entries()) if (!isCrowded || i >= count - 5) s.tag(seat, x, y + Xmas.label(size) * 0.7, Xmas.label(size), count <= 10 || seat === lead.seat);
    Xmas.flakes(ctx, w, h, shown, 30);
    Sfx.events('bump', plan.falls.flat().map(k => (k - 1) * CLIMB.STEP_MS), t);
    GameKit.ranking(ctx, w, h, [...list].reverse().map(({ seat }) => ({ name: s.name(seat), color: s.color(seat) })), { alpha: GameKit.clamp((t - 1200) / 500) });
  }
});
