// 카드 뽑기 게임. 닉네임 카드를 뒤집어 섞은 뒤 한 장을 뽑는다.
// 공개하면 카드가 흔들리며 빛나다가 빛이 터지고, 빛이 잦아들면서 당첨자가 보인다.
GAMES.cards = {
  title: '카드 뽑기',
  durationMs: 8000,
  revealMs: 3400,

  create({ participants, winner, seed }) {
    const FLIP_START = 700, FLIP_END = 1200, SHUFFLE_END = 6000, PICK_END = 7200, SHUFFLES = 12;
    const BURST = 1700, LIGHT_END = 3400;   // 공개한 뒤 빛이 터지는 때, 빛이 다 사라지는 때
    const RATIO = 1.4;   // 뽑힌 카드의 세로 비율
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

    // ratio: 카드의 가로에 대한 세로의 비율
    function card(ctx, x, y, cw, ratio, i, face, squeeze) {
      const ch = cw * ratio, shown = Math.max(1, cw * squeeze);
      GameTools.box(ctx, x - shown / 2, y - ch / 2, shown, ch, Math.min(shown / 2, cw * 0.1), face ? '#fff' : '#f4b942');
      if (squeeze < 0.5) return;
      if (face) GameTools.name(ctx, participants[i].name, x, y, cw * 0.92, ch * 0.84, GameTools.INK, cw * 0.36);
      else GameTools.box(ctx, x - shown * 0.4, y - ch / 2 + cw * 0.1, shown * 0.8, ch - cw * 0.2, cw * 0.06, '#d9962a');
    }

    // 말풍선을 달 카드 위쪽 자리를 돌려준다.
    function drawReveal(ctx, w, h, ms, cw) {
      // 빛이 터진 뒤 카드가 조금 내려와, 위에 말풍선이 들어갈 자리를 만든다.
      const down = smooth(clamp((ms - BURST - 500) / 900)), size = cw * (1 - 0.12 * down), y = h * (0.5 + 0.12 * down);
      GameTools.burst(ctx, w, h, ms, {
        x: w / 2, y, size, burst: BURST, end: LIGHT_END,
        item(isOpen, moveTo) {
          moveTo();
          if (!isOpen) { card(ctx, 0, 0, size, RATIO, winner, false, 1); return; }
          // 카드 속 당첨자가 폴짝폴짝 뛴다.
          const ch = size * RATIO, { jump, sway } = GameTools.joy(ms - BURST);
          GameTools.box(ctx, -size / 2, -ch / 2, size, ch, size * 0.1, '#fff');
          GameTools.box(ctx, -size * 0.44, -ch / 2 + size * 0.06, size * 0.88, ch * 0.62, size * 0.06, '#1f5c57');
          ctx.save();
          ctx.translate(0, ch * 0.14 - jump * size * 0.6);
          ctx.rotate(sway);
          GameTools.person(ctx, 0, 0, ch * 0.5, GameTools.personColor(winner), 0, 'cheer', Math.max(1.5, ch * 0.009));
          GameTools.smile(ctx, ch * 0.5);
          if (GameTools.isXmas) Xmas.gift(ctx, ch * 0.21, -ch * 0.07, ch * 0.14);
          ctx.restore();
          GameTools.name(ctx, participants[winner].name, 0, ch * 0.33, size * 0.9, ch * 0.28, GameTools.INK, size * 0.24);
        }
      });
      GameTools.confetti(ctx, w, h, ms - BURST - 500);
      GameTools.popper(ctx, w, h, ms - BURST);
      return { x: w / 2, y: y - size * RATIO / 2 };
    }

    return {
      draw(ctx, w, h, elapsed, isRevealed, revealedMs) {
        // 화면 비율에 맞춰 카드가 가장 커지는 열 수를 찾는다. 카드가 작으면 닉네임이 한 줄로 들어가게 옆으로 넓힌다.
        let cols = 1, cellW = 0, ratio = 0;
        for (const shape of [RATIO, 0.68]) {
          if (cellW >= 130) break;
          cellW = 0;
          ratio = shape;
          for (let c = 1; c <= count; c++) {
            const size = Math.min(w / c, h / Math.ceil(count / c) / ratio, w * 0.26);
            if (size > cellW + 0.01) { cellW = size; cols = c; }
          }
        }
        const rows = Math.ceil(count / cols), cw = cellW * 0.88, cellH = cellW * ratio;
        const slot = s => {
          const row = Math.floor(s / cols), inRow = row === rows - 1 ? count - row * cols : cols;
          return { x: w / 2 + (s % cols - (inRow - 1) / 2) * cellW, y: h / 2 + (row - (rows - 1) / 2) * cellH };
        };
        const flip = clamp((elapsed - FLIP_START) / (FLIP_END - FLIP_START));
        const turn = clamp((elapsed - FLIP_END) / (SHUFFLE_END - FLIP_END)) * SHUFFLES;
        const k = Math.min(SHUFFLES - 1, Math.floor(turn)), part = smooth(turn - k);
        Sfx.step('flip', elapsed < FLIP_START ? 0 : 1 + Math.floor(turn));
        Sfx.events('throw', [SHUFFLE_END], elapsed);
        const pick = smooth(clamp((elapsed - SHUFFLE_END) / (PICK_END - SHUFFLE_END)));
        const place = i => {
          const a = slot(orders[k][i]), b = slot(orders[k + 1][i]);
          return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
        };

        ctx.globalAlpha = 1 - 0.75 * pick;
        for (let i = 0; i < count; i++) {
          if (i === winner && pick > 0) continue;
          const { x, y } = place(i);
          card(ctx, x, y, cw, ratio, i, flip < 0.5, Math.abs(1 - flip * 2));
        }
        ctx.globalAlpha = 1;
        if (pick === 0) return;
        const from = place(winner), big = Math.min(h * 0.45, w * 0.5);
        if (isRevealed) return drawReveal(ctx, w, h, revealedMs, big);
        card(ctx, from.x + (w / 2 - from.x) * pick, from.y + (h / 2 - from.y) * pick, cw + (big - cw) * pick, ratio + (RATIO - ratio) * pick, winner, false, 1);
      }
    };
  }
};
