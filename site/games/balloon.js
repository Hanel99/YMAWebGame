// 풍선 불기. 저마다 풍선을 계속 분다. 터지면 탈락이고, 터지기 전에 묶은 풍선 가운데 가장 큰 것이 이긴다.
GAMES.balloon = Xmas.game({
  title: '풍선 불기',
  isCounted: true,
  plan: (count, random) => Xmas.best(20, () => {
    const seats = Array.from({ length: count }, () => ({ endAt: 4500 + random() * (count < 6 ? 15000 : 16500), rate: 0.9 + random() * 0.2, isPop: random() < 0.62 }));
    if (seats.every(one => one.isPop)) seats[Math.floor(random() * count)].isPop = false;
    const tied = seats.map((one, seat) => ({ ...one, seat, final: one.rate * one.endAt })).filter(one => !one.isPop), top = tied.reduce((a, b) => b.final > a.final ? b : a);
    const lastAt = Math.max(...seats.map(one => one.endAt)), after = seats.filter(one => one.endAt > top.endAt).length;
    // 1등이 일찍 묶고, 뒤에 부는 사람이 넘볼 듯하다 터지는 판도 좋지만 너무 길게 끌지는 않는다.
    return { seats, winner: top.seat, best: top.final, finishMs: lastAt + 700, penalty: count < 2 ? 0 : Math.max(0, 15000 - lastAt) / 1000 + Math.max(0, lastAt - top.endAt - 5000) / 1000 + (after > 6 ? 1 : 0) };
  }),

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, layout = Xmas.rows(w - GameKit.rankingRoom(w), h, { top: 0.12, bottom: 0.03, scale: 0.8, max: 0.6, ratio: 0.85 });
    Xmas.night(ctx, w, h, shown, 0.72);
    for (const x of [0.06, 0.94]) Xmas.tree(ctx, w * x, h * 0.8, h * 0.3);
    const sizeOf = ({ rate, endAt }) => rate * Math.min(t, endAt);
    // 터지지 않게 묶은 풍선만 순위에 든다.
    const ranking = plan.seats.map((one, seat) => ({ seat, size: sizeOf(one) })).filter(({ seat }) => t >= plan.seats[seat].endAt && !plan.seats[seat].isPop).sort((a, b) => b.size - a.size), lead = ranking[0]?.seat ?? -1;
    plan.seats.forEach((one, seat) => {
      const { x, y, size } = s.place(seat, layout), isOver = t >= one.endAt, since = t - one.endAt, body = size * 0.42, ground = y + size * 0.52;
      const puff = isOver ? 0 : Math.max(0, Math.sin(t / 190 + seat)) * 0.04, r = size * (0.035 + 0.29 * Math.sqrt(sizeOf(one) / 23500)) * (1 + puff);
      const danger = !isOver && since > -1500 && t > 0, tone = isOver && one.isPop;
      s.person(seat, x, ground, body, { pose: isOver && !one.isPop ? 'cheer' : 'ready', color: tone ? '#6d7683' : undefined, alpha: tone ? Math.max(0.45, 1 - since / 1500) : 1 });
      const mouthY = ground - body * 0.82, by = mouthY - r - body * 0.22;
      if (!tone && !s.isGone(seat)) {
        const bx = x + (danger ? Math.sin(shown / 18) * r * 0.06 : 0);
        ctx.beginPath();
        ctx.moveTo(x, mouthY);
        ctx.lineTo(bx, by + r);
        ctx.lineWidth = Math.max(1, size * 0.012);
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(bx, by, r * 0.92, r, 0, 0, Math.PI * 2);
        ctx.fillStyle = s.color(seat);
        ctx.fill();
        ctx.lineWidth = Math.max(1, size * 0.014);
        ctx.strokeStyle = seat === lead ? '#ffd84d' : GameTools.INK;
        if (seat === lead) ctx.lineWidth *= 3;
        ctx.stroke();
        GameTools.ball(ctx, bx - r * 0.35, by - r * 0.4, r * 0.18, '#ffffffa0');
        if (t > 0) GameTools.text(ctx, `${Math.floor(sizeOf(one) / 200)}cm`, bx, by, Math.max(8, Math.min(r * 0.62, 24)), GameTools.INK);
        if (seat === lead) Xmas.star(ctx, bx, by - r, Math.max(5, size * 0.07));
      } else if (tone && since < 650) {
        const p = since / 650;
        ctx.globalAlpha = 1 - p;
        for (let i = 0; i < 8; i++) GameTools.ball(ctx, x + Math.cos(i * 0.8) * r * (0.6 + p * 1.2), by + Math.sin(i * 0.8) * r * (0.6 + p * 1.2) + p * p * r, r * 0.16, s.color(seat));
        GameTools.tag(ctx, '펑!', x, by, Math.max(13, size * 0.24), w, true);
        ctx.globalAlpha = 1;
      }
      ctx.globalAlpha = tone ? 0.55 : 1;
      s.tag(seat, x, ground + Xmas.label(size * 0.7) * 0.6, Xmas.label(size * 0.7), count <= 12);
      ctx.globalAlpha = 1;
    });
    Sfx.events('pop', plan.seats.filter(one => one.isPop).map(one => one.endAt), t);
    Sfx.events('ding', plan.seats.filter(one => !one.isPop).map(one => one.endAt), t);
    const blowing = plan.seats.filter(one => t < one.endAt).length;
    GameKit.badge(ctx, blowing ? `부는 중 ${blowing}명` : '끝!');
    GameKit.ranking(ctx, w, h, ranking.map(({ seat, size }) => ({ name: s.name(seat), color: s.color(seat), score: `${Math.floor(size / 200)}cm` })), { total: count });
  }
});
