// 게임 선정 연출. 후보가 둘 이상이면 이름이 가로로 지나가다 하나에 멈추고, "○○ 게임!"을 보여 준다.
const GamePicker = {
  SPIN_MS: 5500,
  TITLE_MS: 2000,

  spinDuration(candidates) {
    return candidates.length > 1 ? this.SPIN_MS : 0;
  },

  duration(candidates) {
    return this.spinDuration(candidates) + this.TITLE_MS;
  },

  create({ candidates, type }) {
    const count = candidates.length;
    const spinMs = this.spinDuration(candidates);
    const target = Math.ceil(36 / count) * count + candidates.indexOf(type);
    let passed = null;   // 마지막으로 가운데를 지난 이름. 바뀔 때마다 소리를 낸다
    const titleOf = id => GAMES[id]?.title || id;

    return {
      isPicker: true,
      draw(ctx, w, h, elapsed) {
        Sfx.cue('picked', elapsed - spinMs);
        if (elapsed >= spinMs) {
          const p = Math.min(1, (elapsed - spinMs) / 350);
          const text = `${titleOf(type)} 게임!`;
          const size = Math.min(56, h * 0.42, w * 0.85 / GameTools.widthOf(ctx, text)) * (0.6 + 0.4 * Math.sin(p * Math.PI * 0.62) / Math.sin(Math.PI * 0.62));
          GameTools.tag(ctx, text, w / 2, h / 2, size, w, true);
          return;
        }
        // 마지막 0.4초는 멈춘 채로 두어 결과를 읽을 수 있게 한다.
        const p = Math.min(1, elapsed / (spinMs - 400));
        const position = target * (1 - (1 - p) ** 4);
        if (passed !== null && passed !== Math.round(position)) Sfx.play('tick');
        passed = Math.round(position);
        const cardW = Math.min(190, w * 0.46), cardH = Math.min(96, h * 0.54), gap = 12;
        const first = Math.floor(position - w / cardW), last = Math.ceil(position + w / cardW);
        for (let i = first; i <= last; i++) {
          const id = candidates[((i % count) + count) % count];
          const x = w / 2 + (i - position) * (cardW + gap);
          const isCenter = Math.abs(i - position) < 0.5;
          GameTools.box(ctx, x - cardW / 2, h / 2 - cardH / 2, cardW, cardH, 12, isCenter ? '#fff' : '#a9cdc8');
          GameTools.text(ctx, titleOf(id), x, h / 2, Math.min(28, cardH * 0.5, cardW * 1.2 / titleOf(id).length), GameTools.INK);
        }
        ctx.fillStyle = '#ffd36b';
        for (const side of [-1, 1]) {
          const tip = h / 2 + side * (cardH / 2 + 6);
          ctx.beginPath();
          ctx.moveTo(w / 2, tip);
          const arrow = Math.min(18, h * 0.12);
          ctx.lineTo(w / 2 - arrow * 0.67, tip + side * arrow);
          ctx.lineTo(w / 2 + arrow * 0.67, tip + side * arrow);
          ctx.fill();
        }
      }
    };
  }
};
