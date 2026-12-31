// 트리 전구. 트리에 달린 전구가 하나씩 꺼진다. 마지막 두 개만 남으면 깜빡이며 기다리고, 공개하면 하나가 꺼진다.
Xmas.scenes.bulbs = Xmas.game({
  title: '트리 전구',
  isHeld: true,
  plan: (count, random) => Xmas.knockout(count, random, { isHeld: true, loseMs: 1300, openMs: 2400 }),

  draw(s) {
    const { ctx, w, h, t, shown, plan } = s, isFinal = s.count > 1 && t > plan.finishMs, treeH = h * 0.9, ground = h * 0.97, spread = Math.min(w * 0.47, h * 0.52);
    Xmas.night(ctx, w, h, shown, 0.86);
    // 전구 수에 맞춰 아래로 갈수록 넓어지는 줄에 매단다.
    const layout = (i, n) => {
      const rows = n === 2 ? 1 : Math.ceil((Math.sqrt(8 * n + 1) - 1) / 2), slots = [];
      let left = n;
      for (let r = 0; r < rows && left > 0; r++) { const take = r === rows - 1 ? left : Math.min(left, Math.max(1, Math.round(n * (r + 1) * 2 / (rows * (rows + 1))))); slots.push(take); left -= take; }
      let row = 0, col = i;
      while (col >= slots[row]) col -= slots[row++];
      const p = (row + 0.8) / (slots.length + 0.25), wide = spread * (0.16 + p * 0.84) * 0.93, inRow = slots[row];
      const cell = Math.min(wide * 2 / inRow, treeH * 0.72 / slots.length);
      return { x: w / 2 + (inRow > 1 ? (col / (inRow - 1) * 2 - 1) * (wide - cell * 0.3) : 0), y: ground - treeH * 0.93 + p * treeH * 0.8, size: Math.min(cell, h * 0.2) };
    };
    // 화면에 맞춘 넓은 트리
    ctx.fillStyle = '#5b3d29';
    ctx.fillRect(w / 2 - w * 0.035, ground - h * 0.08, w * 0.07, h * 0.08);
    for (let i = 0; i < 4; i++) {
      const top = ground - treeH + i * treeH * 0.19, bottom = top + treeH * 0.37, half = spread * (0.42 + i * 0.2);
      ctx.beginPath();
      ctx.moveTo(w / 2, top);
      ctx.lineTo(w / 2 + half, bottom);
      ctx.quadraticCurveTo(w / 2, bottom + h * 0.03, w / 2 - half, bottom);
      ctx.fillStyle = i % 2 ? '#23694a' : '#1d5a3f';
      ctx.fill();
    }
    Xmas.star(ctx, w / 2, ground - treeH, Math.min(w, h) * 0.05, '#ffd84d', Math.sin(shown / 600) * 0.15);

    const list = s.slots(layout);
    for (const { seat, x, y, size, outMs } of list) {
      const isWinner = seat === plan.winner, isLast = plan.outAt[seat] >= plan.finishMs;
      const nervous = isFinal ? !isWinner || t < plan.finishMs + 1300 : isLast ? s.left() <= 2 && s.count > 1 : outMs > -700;
      const isOn = outMs < 0 && (!nervous || Math.sin(shown / (isLast ? 95 : 45) + seat) > -0.35), r = size * 0.24;
      ctx.globalAlpha = outMs > 0 && !isLast ? Math.max(0.45, 1 - outMs / 900) : 1;
      if (isOn) {
        GameTools.light(ctx, x, y - r * 0.2, r * (isWinner && isFinal && !nervous ? 4.5 : 2.3), 0.05, 0.6);
      }
      ctx.fillStyle = '#d9c27a';
      ctx.fillRect(x - r * 0.32, y - r * 1.55, r * 0.64, r * 0.6);
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.85, r * 1.1, 0, 0, Math.PI * 2);
      ctx.fillStyle = isOn ? s.color(seat) : '#39434d';
      ctx.fill();
      ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.strokeStyle = GameTools.INK;
      ctx.stroke();
      if (isOn) GameTools.ball(ctx, x - r * 0.3, y - r * 0.4, r * 0.2, '#ffffffc0');
      s.mark(seat, x, y + size * 0.3, size * 0.6);
      if (outMs < 600 || isLast) s.tag(seat, x, y + size * 0.42, Xmas.label(size), list.length <= 6);
      ctx.globalAlpha = 1;
    }
    Xmas.flakes(ctx, w, h, shown);
    Sfx.events('off', plan.outAt, t);
    GameKit.badge(ctx, `켜진 전구 ${s.left()}개`);
    if (s.count > 1) GameKit.pop(ctx, w, h * 0.16, '마지막 두 개!', Math.min(w, h) * 0.09, t - plan.finishMs + 2300, t > plan.finishMs ? 0 : Infinity);
  }
});
