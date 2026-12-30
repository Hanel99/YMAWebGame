// 선물 의자 뺏기. 캐럴이 나오는 동안 선물 상자 둘레를 돈다. 멈추면 상자에 앉고, 앉지 못하면 탈락이다.
const GiftChairs = {
  GATHER_MS: 500, DASH_MS: 520, SHOW_MS: 1050,

  // 상자가 놓인 자리
  chair(w, h, j, k, ringSize) {
    const size = Math.min(ringSize * 0.62, h * 0.12);
    if (k === 1) return { x: w / 2, y: h * 0.58, size: Math.min(w, h) * 0.12 };
    const a = Math.PI + (j + 0.5) / k * Math.PI * 2, far = k > 14 && j % 2 ? 0.34 : 0.58;
    return { x: w / 2 + Math.cos(a) * w * 0.41 * far, y: h * 0.56 + Math.sin(a) * h * 0.33 * far, size };
  }
};

GAMES.chairs = Xmas.game({
  title: '선물 의자 뺏기',
  plan: (count, random) => {
    const rounds = [];
    let seats = Array.from({ length: count }, (_, i) => i), at = 0, turn0 = 0;
    while (seats.length > 1) {
      const n = seats.length, k = n <= 4 ? n - 1 : Math.max(3, Math.round(n * 0.55)), walkMs = (n === 2 ? 4000 : 1700) + random() * 1200, turns = walkMs * (n === 2 ? 0.00036 : 0.00017);
      const out = GameKit.shuffle([...seats], random).slice(0, n - k), stay = seats.filter(seat => !out.includes(seat)), turn = turn0 + turns, shift = Math.round(turn * k);
      rounds.push({ at, seats, stay, out, turn0, turns, walkMs, shift, k });
      at += GiftChairs.GATHER_MS + walkMs + GiftChairs.DASH_MS + GiftChairs.SHOW_MS;
      turn0 = (shift + 0.5) / k;
      seats = stay;
    }
    return { rounds, winner: seats[0], finishMs: count < 2 ? 1500 : at - 500 };
  },

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, { GATHER_MS, DASH_MS } = GiftChairs, k = plan.rounds.findLastIndex(({ at }) => t >= at), round = plan.rounds[k];
    ctx.fillStyle = '#5a2430';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.6, w * 0.48, h * 0.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7d3340';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#c99a4a';
    ctx.stroke();
    for (const x of [0.07, 0.93]) Xmas.tree(ctx, w * x, h * 0.24, h * 0.2);
    if (!round) { const size = h * 0.2; s.person(0, w / 2, h * 0.6, size, { pose: s.isDone ? 'cheer' : 'ready' }); Xmas.gift(ctx, w / 2 + size * 0.6, h * 0.57, size * 0.4); s.tag(0, w / 2, h * 0.64, 18, true); return; }
    const inRound = t - round.at, n = round.seats.length, walk = GameKit.clamp((inRound - GATHER_MS) / round.walkMs), stopMs = inRound - GATHER_MS - round.walkMs, isStop = stopMs >= 0, dash = GameKit.smooth(stopMs / DASH_MS), prev = plan.rounds[k - 1];
    const spot = seat => Xmas.ring(w, h, round.turn0 + round.seats.indexOf(seat) / n + round.turns * walk, n), sized = Xmas.ring(w, h, 0, n).size, list = [];
    for (let j = 0; j < round.k; j++) { const c = GiftChairs.chair(w, h, j, round.k, sized); list.push({ y: c.y, draw: () => Xmas.gift(ctx, c.x, c.y, c.size, Xmas.GIFTS[j % 5]) }); }
    const names = [];
    for (const [i, seat] of round.seats.entries()) {
      const ring = spot(seat), isStay = round.stay.includes(seat);
      let at = ring, isLeft = Math.sin(Math.PI + (round.turn0 + i / n + round.turns * walk) * Math.PI * 2) > 0, isRunning = t > 0 && !isStop, alpha = 1;
      if (prev && inRound < GATHER_MS) {
        const q = prev.stay.indexOf(seat), c = GiftChairs.chair(w, h, (q + prev.shift) % prev.k, prev.k, Xmas.ring(w, h, 0, prev.seats.length).size);
        at = s.blend({ x: c.x, y: c.y - c.size * 0.2, size: Xmas.ring(w, h, 0, prev.seats.length).size }, ring, GameKit.smooth(inRound / GATHER_MS));
      } else if (!prev && s.move < 1) at = s.blend(Xmas.ring(w, h, s.personOf(seat) / count, count), ring, s.move);
      if (isStop) {
        const c = GiftChairs.chair(w, h, (round.stay.indexOf(seat) + round.shift) % round.k, round.k, sized);
        if (isStay) { at = s.blend(ring, { x: c.x, y: c.y - c.size * 0.2, size: ring.size }, dash); isLeft = c.x < ring.x; }
        else { at = s.blend(ring, { x: GameKit.mix(ring.x, w / 2, 0.25), y: GameKit.mix(ring.y, h * 0.6, 0.25), size: ring.size }, dash); alpha = GameKit.clamp(1 - (stopMs - DASH_MS - 450) / 500); }
        isRunning = dash < 1;
      }
      const isOut = isStop && !isStay && dash >= 1;
      list.push({ y: at.y + 0.5, draw: () => s.person(seat, at.x, at.y, at.size, { pose: isRunning ? 'run' : isStop && isStay ? 'cheer' : 'ready', stride: shown / 75 + i, isLeft, alpha, color: isOut ? '#6a6f78' : undefined }) });
      names.push({ seat, at, alpha, isOut });
    }
    for (const one of list.sort((a, b) => a.y - b.y)) one.draw();
    for (const { seat, at, alpha, isOut } of names) {
      ctx.globalAlpha = alpha;
      s.tag(seat, at.x, at.y + Xmas.label(at.size) * 0.8, Xmas.label(at.size), n <= 10);
      if (isOut) GameTools.tag(ctx, '앗!', at.x, at.y - at.size * 1.2, Math.max(12, at.size * 0.28), w, true);
      ctx.globalAlpha = 1;
    }
    // 캐럴이 나오는 동안 떠오르는 음표
    if (t > 0 && !isStop) for (let i = 0; i < 6; i++) { const p = (shown / 1900 + i / 6) % 1; ctx.globalAlpha = Math.sin(p * Math.PI); GameTools.text(ctx, i % 2 ? '♪' : '♫', w * (0.3 + i * 0.08) + Math.sin(shown / 300 + i) * 8, h * (0.24 - p * 0.16), Math.min(w, h) * 0.06, '#ffd36b'); ctx.globalAlpha = 1; }
    GameKit.badge(ctx, `남은 사람 ${isStop && dash >= 1 ? round.k : n}명`);
    GameKit.badge(ctx, `상자 ${round.k}개`, 8, 40);
    GameKit.pop(ctx, w, h * 0.5, '멈춤!', Math.min(w, h) * 0.12, stopMs, 800);
    if (n === 2) GameKit.pop(ctx, w, h * 0.08, '마지막 상자 하나!', Math.min(w, h) * 0.09, inRound, 1700);
  }
});
