// 폭죽 로켓. 저마다 로켓을 타고 솟아오른다. 연료가 떨어지면 떨어지고, 끝까지 남은 한 명이 별에 닿는다.
Xmas.scenes.rocket = Xmas.game({
  title: '폭죽 로켓',
  isCounted: true,
  plan: (count, random) => { const made = Xmas.knockout(count, random, { pace: 3500 }); return { ...made, finishMs: made.finishMs + 2200 }; },

  draw(s) {
    const { ctx, w, h, t, shown, plan } = s, { finishMs } = plan, up = Math.min(1, t / finishMs), start = GameKit.smooth(t / 1500);
    // 높이 올라갈수록 하늘이 어두워지고 별이 많아진다.
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, `hsl(222 60% ${GameKit.mix(24, 6, up)}%)`);
    sky.addColorStop(1, `hsl(212 50% ${GameKit.mix(42, 14, up)}%)`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const random = GameTools.random(8), scroll = t * h * 0.00055 * start;
    for (let i = 0; i < 90; i++) {
      const x = random() * w, y = random() * h, near = 0.3 + random() * 0.9;
      if (i > 30 + up * 60) break;
      GameTools.ball(ctx, x, (y + scroll * near) % h, near * 1.7, '#ffffffc0');
    }
    for (let i = 0; i < 7; i++) {   // 스쳐 가는 구름
      const x = random() * w, y = (random() * h * 3 + scroll * 1.6) - h * 1.2, size = w * (0.05 + random() * 0.05);
      ctx.globalAlpha = 0.35;
      for (const d of [-1, 0, 1]) GameTools.ball(ctx, x + d * size * 0.8, y, size * (d ? 0.6 : 0.85), '#fff');
      ctx.globalAlpha = 1;
    }
    const fall = scroll * 1.6;
    if (fall < h) { Xmas.field(ctx, w, h + fall, h * 0.88 + fall); for (let i = 0; i < 6; i++) Xmas.tree(ctx, w * (i + 0.5) / 6, h * 0.93 + fall, h * 0.14); }
    const goal = GameKit.smooth((t - finishMs + 2100) / 2000), starY = -h * 0.2 + goal * h * 0.36;
    if (goal > 0) { GameTools.light(ctx, w / 2, starY, h * 0.3, 0.05, 0.6); Xmas.star(ctx, w / 2, starY, Math.min(w, h) * 0.12, '#ffd84d', shown / 900); }

    const list = s.slots(Xmas.rows(w, h, { top: 0.16, bottom: 0.1, scale: 0.6, max: 0.26 }));
    for (const { seat, x: baseX, y: baseY, size, outMs } of list) {
      if (outMs > 1600) continue;
      const isOut = outMs > 0, isWinner = seat === plan.winner, sputter = outMs > -800 && !isOut;
      const reach = isWinner ? goal : 0, x = GameKit.mix(baseX + Math.sin(shown / 500 + seat * 2) * size * 0.08 * start, w / 2, reach) + (sputter ? Math.sin(shown / 20) * size * 0.04 : 0);
      const y = GameKit.mix(baseY + Math.sin(shown / 380 + seat) * size * 0.09 * start, starY + h * 0.08 + size * 0.5, reach) + (isOut ? (outMs / 1000) ** 2 * h * 0.8 : sputter ? (outMs + 800) / 800 * size * 0.15 : 0);
      ctx.save();
      ctx.translate(x, y);
      if (isOut) ctx.rotate(outMs / 260);
      // 불꽃
      if (t > 0 && !isOut && (!sputter || Math.sin(shown / 30) > 0)) for (const [k, color] of [[1, '#ff7a3d'], [0.55, '#ffe48a']]) {
        ctx.beginPath();
        ctx.moveTo(-size * 0.09 * k, size * 0.34);
        ctx.lineTo(0, size * (0.4 + (0.3 + Math.sin(shown / 35 + seat) * 0.07) * k));
        ctx.lineTo(size * 0.09 * k, size * 0.34);
        ctx.fillStyle = color;
        ctx.fill();
      }
      const color = isOut ? '#5c636c' : s.color(seat);
      ctx.beginPath();
      ctx.moveTo(-size * 0.12, size * 0.35);
      ctx.lineTo(-size * 0.24, size * 0.4);
      ctx.lineTo(-size * 0.12, size * 0.12);
      ctx.moveTo(size * 0.12, size * 0.35);
      ctx.lineTo(size * 0.24, size * 0.4);
      ctx.lineTo(size * 0.12, size * 0.12);
      ctx.fillStyle = Xmas.GREEN;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-size * 0.13, size * 0.35);
      ctx.lineTo(-size * 0.13, -size * 0.15);
      ctx.quadraticCurveTo(-size * 0.1, -size * 0.38, 0, -size * 0.5);
      ctx.quadraticCurveTo(size * 0.1, -size * 0.38, size * 0.13, -size * 0.15);
      ctx.lineTo(size * 0.13, size * 0.35);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = Math.max(1, size * 0.02);
      ctx.strokeStyle = GameTools.INK;
      ctx.stroke();
      ctx.fillStyle = '#ffffffc0';
      ctx.fillRect(-size * 0.13, size * 0.2, size * 0.26, size * 0.06);
      // 창문 안에 탄 사람
      if (!s.isGone(seat)) {
        GameTools.ball(ctx, 0, -size * 0.06, size * 0.105, GameTools.INK);
        GameTools.ball(ctx, 0, -size * 0.06, size * 0.085, '#cfe8f7');
        GameTools.ball(ctx, 0, -size * 0.04, size * 0.055, color);
        ctx.beginPath();
        ctx.moveTo(-size * 0.055, -size * 0.06);
        ctx.lineTo(size * 0.02, -size * 0.135);
        ctx.lineTo(size * 0.055, -size * 0.06);
        ctx.fillStyle = Xmas.RED;
        ctx.fill();
      }
      ctx.restore();
      if (sputter || isOut) for (let i = 0; i < 4; i++) { ctx.globalAlpha = 0.4; GameTools.ball(ctx, x + Math.sin(shown / 90 + i * 2) * size * 0.1, y + size * (0.4 - i * 0.12) * (isOut ? -1 : 1), size * 0.07, '#9aa3ad'); ctx.globalAlpha = 1; }
      s.mark(seat, x, y + size * 0.35, size * 0.8);
      if (!isOut) s.tag(seat, x, y + size * 0.62, Xmas.label(size), list.length <= 12);
    }
    Sfx.events('fall', plan.outAt, t);
    Sfx.events('rise', [finishMs - 2100], t);
    GameKit.badge(ctx, `남은 로켓 ${s.left()}대`);
    GameKit.badge(ctx, `고도 ${Math.floor(up * 9999).toLocaleString('ko-KR')}m`, 8, 40);
  }
});
