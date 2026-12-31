// 선물 공개. 모집하기 전에 선물 상자가 덜컹거리며 기다리다가, 관리자가 공개하면 상자가 열리고 경품이 나온다.
const Gift = {
  BURST_MS: 1500,    // 공개를 누른 뒤 상자가 열리기까지. 이때부터 경품 이름이 보인다
  END_MS: 2700,      // 빛이 잦아들 때까지. 그 뒤에 모집할 수 있다
  PARTY_MS: 9000,    // 색종이를 뿌리는 시간

  // getRound: 지금 라운드. 공개한 뒤에 경품을 고쳐도 바로 반영되도록 그릴 때마다 묻는다
  // draw의 ms: 공개를 누른 뒤 지난 시간. 아직이면 0
  create(getRound) {
    const clamp = v => Math.max(0, Math.min(1, v)), smooth = v => v * v * (3 - 2 * v);
    return {
      draw(ctx, w, h, ms) {
        const round = getRound(), size = Math.min(h * 0.44, w * 0.5, 220);
        if (!round) return;
        if (ms <= 0) { Gift.drawWaiting(ctx, w, h, size, performance.now()); return; }
        Sfx.cue('rattle', ms);
        const isOpen = ms >= Gift.BURST_MS, p = smooth(clamp((ms - Gift.BURST_MS) / 600));
        // 열리면 상자가 조금 작아지며 내려가고, 그 위로 경품 이름이 튀어나온다.
        GameTools.burst(ctx, w, h, ms, {
          x: w / 2, y: h * (0.55 + 0.19 * p), size, burst: Gift.BURST_MS, end: Gift.END_MS,
          item: (_, moveTo) => { moveTo(); Xmas.gift(ctx, 0, 0, size * (1 - 0.25 * p), Xmas.RED, p); }
        });
        if (!isOpen) return;
        Gift.drawPrize(ctx, w, h, round, ms - Gift.BURST_MS);
        const left = Gift.PARTY_MS - ms;
        if (left > 0) {
          ctx.globalAlpha = clamp(left / 1200);
          GameTools.confetti(ctx, w, h, ms - Gift.BURST_MS);
          ctx.globalAlpha = 1;
        }
        GameTools.popper(ctx, w, h, ms - Gift.BURST_MS, 'gift');
      }
    };
  },

  // 가끔 덜컹거리는 상자와 둘레에 떠다니는 물음표
  drawWaiting(ctx, w, h, size, now) {
    const x = w / 2, y = h * 0.55, beat = now % 2400, shake = beat < 600 ? Math.sin(beat / 600 * Math.PI) : 0;
    GameTools.rays(ctx, x, y, Math.hypot(w, h) / 2, now / 9000, 0.22);
    [[-0.95, -0.35, 0.2], [0.95, -0.45, 0.26], [-0.7, -0.95, 0.27], [0.62, -1, 0.19]].forEach(([dx, dy, scale], i) => {
      ctx.globalAlpha = 0.65 + 0.3 * Math.sin(now / 600 + i * 1.7);
      GameTools.tag(ctx, '?', x + dx * size, y + dy * size + Math.sin(now / 700 + i * 2) * size * 0.05, size * scale, w, true, 0.15);
    });
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(x + Math.sin(now / 22) * size * 0.025 * shake, y - Math.abs(Math.sin(beat / 100)) * size * 0.05 * shake);
    ctx.rotate(Math.sin(now / 28) * 0.06 * shake);
    Xmas.gift(ctx, 0, 0, size, Xmas.RED);
    ctx.restore();
  },

  drawPrize(ctx, w, h, { prize, provider, count }, ms) {
    const maxW = w * 0.92, maxH = h * 0.3;
    let size = Math.min(52, h * 0.13) + 1, lines;
    do lines = GameTools.wrap(ctx, prize, maxW / --size); while (size > 14 && lines.length * size * 1.2 > maxH);
    const p = Math.min(1, ms / 380), pop = 0.3 + 0.7 * Math.sin(p * Math.PI * 0.62) / Math.sin(Math.PI * 0.62);
    const note = [provider && `${provider} 제공`, count > 1 && `당첨자 ${count}명`].filter(Boolean).join(', ');
    ctx.save();
    ctx.translate(w / 2, h * 0.25);
    ctx.scale(pop, pop);
    lines.forEach((line, i) => GameTools.tag(ctx, line, 0, (i - (lines.length - 1) / 2) * size * 1.2, size, Infinity, true, 0.16));
    if (note) GameTools.tag(ctx, note, 0, lines.length * size * 0.6 + 16, Math.min(18, maxW / GameTools.widthOf(ctx, note)), Infinity, true, 0.25);
    ctx.restore();
  }
};
