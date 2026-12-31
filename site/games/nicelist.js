// 착한 아이 명단. 산타가 명단을 보며 이름에 줄을 긋는다. 마지막 두 명에서 멈추고, 공개하면 한 명을 지운다.
const NICE_REASONS = ['늦잠', '편식', '양치 깜빡', '방 청소 안 함', '야식', '이불 안 갬', '숙제 미룸', '간식 숨김', '울었음', '장난침', '사탕 다 먹음', '산타 의심'];

Xmas.scenes.nicelist = Xmas.game({
  title: '착한 아이 명단',
  isHeld: true,
  plan: (count, random) => ({ ...Xmas.knockout(count, random, { isHeld: true, loseMs: 1200, openMs: 2600 }), reasons: Array.from({ length: count }, () => Math.floor(random() * NICE_REASONS.length)) }),

  draw(s) {
    const { ctx, w, h, t, shown, plan } = s, isFinal = s.count > 1 && t > plan.finishMs;
    Xmas.night(ctx, w, h, shown, 0.88);
    const santa = Math.min(h * 0.34, w * 0.26), paperX = w * 0.03 + santa * 0.62, paperW = w * 0.93 - santa * 0.62, paperY = h * 0.05, paperH = h * 0.88;
    GameTools.box(ctx, paperX + 4, paperY + 5, paperW, paperH, 8, '#00000050');
    GameTools.box(ctx, paperX, paperY, paperW, paperH, 8, '#f6ead0');
    for (const y of [paperY, paperY + paperH]) GameTools.box(ctx, paperX - 7, y - h * 0.014, paperW + 14, h * 0.028, 8, '#c9a876');
    GameTools.text(ctx, '착한 아이 명단', paperX + paperW / 2, paperY + h * 0.07, Math.min(h * 0.055, paperW * 0.09), Xmas.RED);

    const listY = paperY + h * 0.12, listH = paperH - h * 0.15, layout = (i, n) => {
      const cols = n > 30 ? 4 : n > 16 ? 3 : n > 7 ? 2 : 1, rows = Math.ceil(n / cols), row = i % rows, cellH = Math.min(listH / rows, h * 0.17);
      return { x: paperX + paperW * (Math.floor(i / rows) + 0.5) / cols, y: listY + (listH - cellH * rows) / 2 + cellH * (row + 0.5), size: cellH, cols };
    };
    const list = s.slots(layout), cols = layout(0, plan.stages[Math.max(0, plan.stages.findLastIndex(({ at }) => t >= at))].seats.length).cols, cellW = paperW / cols * 0.92;
    let pen = null;
    for (const { seat, x, y, size, outMs } of list) {
      const isWinner = seat === plan.winner, line = GameKit.clamp((outMs + 250) / 250), nameW = Math.min(cellW * 0.86, GameTools.widthOf(ctx, s.name(seat)) * size * 0.5);
      if (isWinner && isFinal && t > plan.finishMs + 1500) GameTools.box(ctx, x - cellW / 2, y - size * 0.45, cellW, size * 0.9, 8, '#ffd84d');
      else if (s.left() === 2 && s.count > 1 && outMs < 0) { ctx.globalAlpha = 0.35 + Math.sin(shown / 140 + seat * 3) * 0.25; GameTools.box(ctx, x - cellW / 2, y - size * 0.45, cellW, size * 0.9, 8, '#ffd84d'); }
      ctx.globalAlpha = outMs > 0 ? 0.55 : 1;
      if (!s.isGone(seat)) GameTools.name(ctx, s.name(seat), x, y - (outMs > 0 ? size * 0.12 : 0), cellW * 0.86, size * 0.62, GameTools.INK, Math.min(34, size * 0.5));
      s.mark(seat, x, y + size * 0.4, size * 0.8);
      ctx.globalAlpha = 1;
      if (line > 0) {
        const lineY = y - (outMs > 0 ? size * 0.12 : 0);
        ctx.beginPath();
        ctx.moveTo(x - nameW / 2 - 4, lineY + size * 0.05);
        ctx.lineTo(x - nameW / 2 - 4 + (nameW + 8) * line, lineY - size * 0.05 * line);
        ctx.lineWidth = Math.max(2, size * 0.08);
        ctx.lineCap = 'round';
        ctx.strokeStyle = Xmas.RED;
        ctx.stroke();
        if (outMs > 0) GameTools.text(ctx, NICE_REASONS[plan.reasons[seat]], x, y + size * 0.3, Math.max(7, Math.min(15, size * 0.26)), '#b0483b');
      }
      // 펜은 다음에 지울 이름으로 미리 다가간다.
      if (outMs > -900 && outMs < 500) pen = { x: x - nameW / 2 + nameW * line, y, near: GameKit.smooth((outMs + 900) / 500) };
    }
    if (s.isWaiting || (s.count > 1 && !pen && t > 0 && s.left() === 2)) { const sway = Math.sin(shown / 420) * 0.5 + 0.5, [a, b] = list.filter(({ outMs }) => outMs < 0); if (b) pen = { x: GameKit.mix(a.x, b.x, sway), y: GameKit.mix(a.y, b.y, sway), near: 1 }; }
    const rest = { x: paperX - santa * 0.05, y: h * 0.72 }, tip = pen ? { x: GameKit.mix(rest.x, pen.x, pen.near), y: GameKit.mix(rest.y, pen.y, pen.near) } : rest, long = Math.min(w, h) * 0.11;
    Xmas.santa(ctx, w * 0.02 + santa * 0.28, h * 0.95, santa, s.isDone ? 'cheer' : 'ready');
    ctx.save();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(0.6 + Math.sin(shown / 80) * 0.05);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(long * 0.28, -long * 0.6, 0, -long * 1.2);
    ctx.quadraticCurveTo(-long * 0.24, -long * 0.6, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = GameTools.INK;
    ctx.stroke();
    ctx.restore();
    Sfx.events('scratch', plan.outAt.map(at => at - 250), t);
    GameKit.badge(ctx, `남은 이름 ${s.left()}개`);
  }
});
