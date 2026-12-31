// 굴뚝에 선물 넣기. 산타가 던진 선물이 굴뚝에서 굴뚝으로 튀어 다닌다. 들어가는 듯하다 다시 튀어나오기도 하고, 마지막에 한 집에 쏙 들어간다.
GAMES.chimney = Xmas.game({
  title: '굴뚝에 선물 넣기',
  isCounted: false,
  plan: (count, random) => {
    const hops = [], total = count < 2 ? 2 : 24;
    let at = 900, seat = Math.floor(random() * count);
    for (let i = 0; i < total; i++) {
      const isLast = i === total - 1, late = i / total, isPeek = !isLast && i > 6 && random() < 0.16 + late * 0.2, flyMs = 330 + late * late * 620;   // isPeek: 들어갔다가 튀어나온다
      at += flyMs;
      hops.push({ seat, at, flyMs, isPeek });
      if (isPeek) at += 750 + late * 700;
      if (!isLast && count > 1) { const next = Math.floor(random() * (count - 1)); seat = next >= seat ? next + 1 : next; }
    }
    return { hops, winner: hops.at(-1).seat, finishMs: at + 1500 };
  },

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, { hops } = plan;
    Xmas.night(ctx, w, h, shown, 0.24);
    const big = Math.min(w * 0.12, h * 0.12), layout = (i, n) => { const g = GameKit.grid(i, n, w * 0.96, h * 0.77, 1.05); return { x: w * 0.02 + g.x, y: h * 0.21 + g.y + g.h * 0.32, size: Math.min(g.w * 0.86, g.h * 0.78, h * 0.32) }; };
    const spots = Array.from({ length: count }, (_, seat) => ({ seat, ...s.place(seat, layout) })), i = hops.findLastIndex(({ at }) => t >= at), now = hops[i], next = hops[i + 1], isIn = i === hops.length - 1;
    const stayMs = now?.isPeek ? next.at - next.flyMs - now.at : 0, since = now ? t - now.at : 0;
    // 산타
    const away = GameKit.smooth((t - 1200) / 1600), santaX = w * 0.16 + away * w * 1.1;
    if (away < 1) { Xmas.santa(ctx, santaX - big * 0.1, h * 0.14, big * 0.9, t > 500 ? 'cheer' : 'ready'); Xmas.sleigh(ctx, santaX, h * 0.15, big, Xmas.RED, shown); }

    const top = seat => { const { x, y, size } = spots[seat]; return Xmas.chimney(x, y, size); }, gift = () => {
      const size = Math.min(spots[0].size * 0.34, h * 0.09);
      if (isIn) return { ...top(now.seat), sink: GameKit.smooth(since / 420), size };
      if (now && since < stayMs) { const p = since / stayMs, hold = Math.sin(p * Math.PI); return { ...top(now.seat), sink: Math.min(0.75, hold * 1.3), wobble: Math.sin(shown / 25) * size * 0.06 * hold, size }; }
      const p = GameKit.clamp(1 - (next.at - t) / next.flyMs), from = now ? top(now.seat) : { x: santaX, y: h * 0.12 }, to = top(next.seat);
      return { x: GameKit.mix(from.x, to.x, p), y: GameKit.mix(from.y, to.y, p) - Math.sin(p * Math.PI) * h * 0.13, sink: 0, turn: p * Math.PI * 2, size, isFlying: true };
    }, box = t > 500 ? gift() : null;
    const drawGift = () => { ctx.save(); ctx.translate(box.x + (box.wobble || 0), box.y - box.size * (0.5 - box.sink * 1.15)); ctx.rotate(box.turn || 0); Xmas.gift(ctx, 0, 0, box.size * (1 - box.sink * 0.5), Xmas.RED); ctx.restore(); };
    for (const { seat, x, y, size } of spots) {
      const isHere = now?.seat === seat && !box?.isFlying, isWin = isIn && isHere, glow = isWin && since > 400;
      if (glow) GameTools.light(ctx, x, y - size * 0.4, size * (0.9 + Math.sin(shown / 150) * 0.05), 0.2, 0.85);
      if (isHere && box) drawGift();
      const squash = now?.seat === seat && since < 160 ? Math.sin(since / 160 * Math.PI) * 0.04 : 0;
      Xmas.house(ctx, x, y + size * squash, size, s.color(seat), !isIn || isWin || since < 400);
      s.mark(seat, x, y, size * 0.7);
      s.tag(seat, x, y + Xmas.label(size) * 0.6, Xmas.label(size), count <= 12);
    }
    for (const { seat, x, y, size } of spots) {
      if (now?.isPeek && now.seat === seat && since < stayMs + 500) GameTools.tag(ctx, since < stayMs ? '들어갔나?' : '퉤!', x, y - size * 1.25, Math.max(12, size * 0.19), w, true);
    }
    if (box?.isFlying) drawGift();
    Sfx.events('bounce', hops.slice(0, -1).map(({ at }) => at), t);
    Sfx.events('pop', hops.flatMap(({ isPeek }, j) => isPeek ? [hops[j + 1].at - hops[j + 1].flyMs] : []), t);   // 퉤!
    Sfx.events('splash', [hops.at(-1).at], t);
    if (isIn) GameKit.pop(ctx, w, h * 0.12, '쏙!', Math.min(w, h) * 0.13, since - 250, 1100);
    Xmas.flakes(ctx, w, h, shown);
  }
});
