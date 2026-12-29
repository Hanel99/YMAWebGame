// 카드 뽑기 게임. 닉네임 카드를 뒤집어 섞은 뒤 한 장을 뽑는다.
// 공개하면 카드가 흔들리며 빛나다가 빛이 터지고, 빛이 잦아들면서 닉네임이 보인다.
GAMES.cards = {
  title: '카드 뽑기',
  durationMs: 8000,
  revealMs: 3200,

  create({ participants, winner, seed }) {
    const FLIP_START = 700, FLIP_END = 1200, SHUFFLE_END = 6000, PICK_END = 7200, SHUFFLES = 12;
    const BURST = 1700, LIGHT_END = 3400;   // 공개한 뒤 빛이 터지는 때, 빛이 다 사라지는 때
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

    // 가운데가 가장 밝은 둥근 빛. core: 완전히 덮는 안쪽의 비율
    function light(ctx, x, y, radius, core, alpha) {
      if (radius <= 0 || alpha <= 0) return;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, '#fffdf2');
      glow.addColorStop(core, '#fff3c4');
      glow.addColorStop(1, '#ffd36b00');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 카드 뒤에서 천천히 도는 빛줄기
    function rays(ctx, x, y, radius, turn, alpha) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, '#ffd36b');
      glow.addColorStop(1, '#ffd36b00');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = glow;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const angle = turn + i * Math.PI / 6;
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(angle - 0.12) * radius, y + Math.sin(angle - 0.12) * radius);
        ctx.lineTo(x + Math.cos(angle + 0.12) * radius, y + Math.sin(angle + 0.12) * radius);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawReveal(ctx, w, h, ms, cw) {
      const x = w / 2, y = h / 2, far = Math.hypot(w, h) / 2;
      const charge = clamp(ms / BURST), isOpen = ms >= BURST;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      if (isOpen) rays(ctx, x, y, far, ms / 2600, 0.55);
      else {
        rays(ctx, x, y, far * charge, ms / 900, 0.6 * charge);
        light(ctx, x, y, cw * (0.7 + 1.1 * charge), 0.3, 0.9 * charge);
      }
      // 점점 세게 흔들리다가, 터진 뒤에는 살짝 커졌다 제자리로 돌아온다.
      const shake = isOpen ? 0 : charge * charge;
      const pop = isOpen ? 1 + 0.18 * (1 - smooth(clamp((ms - BURST) / 900))) : 1 + 0.08 * charge;
      ctx.save();
      ctx.translate(x + Math.sin(ms / 17) * cw * 0.05 * shake, y + Math.sin(ms / 13) * cw * 0.03 * shake);
      ctx.rotate(Math.sin(ms / 23) * 0.13 * shake);
      ctx.scale(pop, pop);
      card(ctx, 0, 0, cw, winner, isOpen, 1);
      ctx.restore();
      if (isOpen) {
        // 화면을 가득 채운 빛이 가운데로 줄어들며 카드와 닉네임이 드러난다.
        const p = clamp((ms - BURST) / (LIGHT_END - BURST));
        light(ctx, x, y, far * 2.4 * (1 - p) ** 1.6, 0.55, clamp((1 - p) / 0.45));
        GameTools.confetti(ctx, w, h, ms - BURST - 500);
      } else {
        light(ctx, x, y, cw * 0.9 * charge, 0.1, 0.75 * charge * charge);
      }
      ctx.restore();
    }

    return {
      draw(ctx, w, h, elapsed, isRevealed, revealedMs) {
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
        if (isRevealed) { drawReveal(ctx, w, h, revealedMs, big); return; }
        card(ctx, from.x + (w / 2 - from.x) * pick, from.y + (h / 2 - from.y) * pick, cw + (big - cw) * pick, winner, false, 1);
      }
    };
  }
};
