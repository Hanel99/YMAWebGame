// 카드 뽑기 게임. 닉네임 카드를 뒤집어 섞은 뒤 한 장을 뽑는다.
GAMES.cards = {
  title: '카드 뽑기',
  durationMs: 8000,

  create({ participants, winner, seed }) {
    const FLIP_START = 700, FLIP_END = 1200, SHUFFLE_END = 6000, PICK_END = 7200, SHUFFLES = 12;
    const count = participants.length;
    const random = GameTools.random(seed);
    // orders[k][i]: k번 섞은 뒤 i번 카드가 놓인 자리
    const orders = [participants.map((_, i) => i)];
    for (let k = 0; k < SHUFFLES; k++) {
      const next = [...orders[k]];
      for (let i = count - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      orders.push(next);
    }
    const clamp = v => Math.max(0, Math.min(1, v));
    const smooth = v => v * v * (3 - 2 * v);

    function card(ctx, x, y, cw, i, face, squeeze) {
      const ch = cw * 1.4, shown = Math.max(1, cw * squeeze);
      GameTools.box(ctx, x - shown / 2, y - ch / 2, shown, ch, Math.min(shown / 2, cw * 0.12), face ? '#fff' : '#f4b942');
      if (squeeze < 0.5) return;
      if (face) GameTools.name(ctx, participants[i].name, x, y, cw * 0.86, ch * 0.8, GameTools.INK, cw * 0.36);
      else GameTools.box(ctx, x - shown * 0.38, y - ch * 0.4, shown * 0.76, ch * 0.8, cw * 0.08, '#d9962a');
    }

    return {
      draw(ctx, w, h, elapsed, isRevealed) {
        // 화면 비율에 맞춰 카드가 가장 커지는 열 수를 찾는다.
        let cols = 1, cellW = 0;
        for (let c = 1; c <= count; c++) {
          const size = Math.min(w / c, h / Math.ceil(count / c) / 1.4, w * 0.26);
          if (size > cellW + 0.01) { cellW = size; cols = c; }
        }
        const rows = Math.ceil(count / cols), cw = cellW * 0.82, cellH = cellW * 1.4;
        const slot = s => {
          const row = Math.floor(s / cols), inRow = row === rows - 1 ? count - row * cols : cols;
          return { x: w / 2 + (s % cols - (inRow - 1) / 2) * cellW, y: h / 2 + (row - (rows - 1) / 2) * cellH };
        };
        const flip = clamp((elapsed - FLIP_START) / (FLIP_END - FLIP_START));
        const turn = clamp((elapsed - FLIP_END) / (SHUFFLE_END - FLIP_END)) * SHUFFLES;
        const k = Math.min(SHUFFLES - 1, Math.floor(turn)), part = smooth(turn - k);
        const pick = smooth(clamp((elapsed - SHUFFLE_END) / (PICK_END - SHUFFLE_END)));
        const place = i => {
          const a = slot(orders[k][i]), b = slot(orders[k + 1][i]);
          return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
        };

        ctx.globalAlpha = 1 - 0.75 * pick;
        for (let i = 0; i < count; i++) {
          if (i === winner && pick > 0) continue;
          const { x, y } = place(i);
          card(ctx, x, y, cw, i, flip < 0.5, Math.abs(1 - flip * 2));
        }
        ctx.globalAlpha = 1;
        if (pick === 0) return;
        const from = place(winner), big = Math.min(h * 0.45, w * 0.5);
        card(ctx, from.x + (w / 2 - from.x) * pick, from.y + (h / 2 - from.y) * pick, cw + (big - cw) * pick, winner, isRevealed, 1);
      }
    };
  }
};
