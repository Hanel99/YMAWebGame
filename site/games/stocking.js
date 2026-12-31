// 양말 속 선물. 벽난로에 걸린 양말을 하나씩 뒤집는다. 석탄이 나오면 탈락이고, 마지막 두 개는 공개할 때 함께 뒤집는다.
Xmas.scenes.stocking = Xmas.game({
  title: '양말 속 선물',
  isHeld: true,
  plan: (count, random) => Xmas.knockout(count, random, { isHeld: true, loseMs: 1100, openMs: 2400 }),

  draw(s) {
    const { ctx, w, h, t, shown, plan } = s;
    // 벽돌 벽과 벽난로 불빛
    ctx.fillStyle = '#6e3b34';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7d463d';
    const brick = Math.max(34, w / 14);
    for (let y = 0, row = 0; y < h; y += brick * 0.45, row++) for (let x = row % 2 ? -brick / 2 : 0; x < w; x += brick) ctx.fillRect(x + 1.5, y + 1.5, brick - 3, brick * 0.45 - 3);
    GameTools.light(ctx, w / 2, h * 1.05, Math.min(w, h) * (0.75 + Math.sin(shown / 130) * 0.03), 0.02, 0.55);

    const layout = Xmas.rows(w, h, { top: 0.12, scale: 0.66, max: 0.4 }), list = s.slots(layout), isFinal = s.count > 1 && t > plan.finishMs;
    for (const y of new Set(list.map(({ y, size }) => Math.round(y - size * 0.62)))) {
      ctx.fillStyle = '#4a2c20';
      ctx.fillRect(0, y - 3, w, 6);
    }
    for (const { seat, x, y, size, outMs } of list) {
      const isWinner = seat === plan.winner, openMs = isWinner && isFinal ? t - plan.finishMs - 1100 : outMs, isLast = plan.outAt[seat] >= plan.finishMs;
      if (openMs > 1100 && !isLast) continue;
      const flip = GameKit.smooth(openMs / 220), warn = GameKit.clamp(1 + openMs / (isLast ? 1100 : 450));
      const shake = openMs < 0 ? Math.sin(shown / 22) * warn * 0.14 : 0, swing = s.isWaiting ? Math.sin(shown / 60) * 0.05 : 0;
      ctx.save();
      ctx.globalAlpha = isLast ? 1 : GameKit.clamp((1100 - openMs) / 300);
      ctx.save();
      ctx.translate(x, y - size * 0.6);
      ctx.rotate(Math.sin(shown / 700 + s.personOf(seat)) * 0.04 + shake + swing);
      ctx.translate(0, size * 0.42 * flip);
      ctx.scale(1, 1 - 1.55 * flip);
      Xmas.sock(ctx, size * 0.9, isLast && openMs > 0 && isWinner ? Xmas.GOLD : s.color(seat));
      ctx.restore();
      if (openMs > 0) {
        const drop = GameKit.smooth(openMs / 350) * size * 0.42;
        if (isWinner) { GameTools.light(ctx, x, y + drop * 0.6, size * 0.7, 0.2, 0.8); Xmas.gift(ctx, x, y + drop * 0.6, size * 0.42, Xmas.RED); }
        else Xmas.coal(ctx, x, y + drop * 0.6, size * 0.16);
      }
      ctx.restore();
      s.mark(seat, x, y + size * 0.4, size * 0.8);
      if (openMs < 700 || isLast) s.tag(seat, x, y + size * (isLast && s.left() <= 2 ? 0.6 : 0.52), Xmas.label(size * 1.1), list.length <= 12);
    }
    Sfx.events('out', plan.outAt, t);
    GameKit.badge(ctx, `남은 양말 ${s.left()}개`);
    if (s.count > 1) GameKit.pop(ctx, w, h * 0.1, '마지막 두 개!', Math.min(w, h) * 0.09, t - plan.finishMs + 2300, t > plan.finishMs ? 0 : Infinity);
  }
});
