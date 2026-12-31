// 루돌프 썰매 경주. 썰매로 굴뚝 열 개를 지나며 선물을 넣는다. 빗나가면 다시 던지느라 늦어진다. 먼저 다 배달하고 들어온 사람이 이긴다.
const SLEIGH = { STOPS: 10, GOAL_MS: 19000 };

Xmas.scenes.sleighrace = Xmas.game({
  title: '루돌프 썰매 경주',
  isCounted: true,
  plan: (count, random) => Xmas.best(30, () => {
    const runs = Array.from({ length: count }, () => {
      const times = [0], misses = [];
      for (let k = 1; k <= SLEIGH.STOPS + 1; k++) {
        const isMiss = k <= SLEIGH.STOPS && random() < 0.17;
        misses[k] = isMiss;
        times.push(times[k - 1] + 0.75 + random() * 0.5 + (k > 1 && misses[k - 1] ? 0.55 : 0));
      }
      return { times, misses };
    });
    const total = run => run.times.at(-1), sorted = runs.map((_, i) => i).sort((a, b) => total(runs[a]) - total(runs[b])), scale = SLEIGH.GOAL_MS / total(runs[sorted[0]]);
    // 1등이 도중에 뒤처져 있던 판이 좋다.
    const half = runs.reduce((best, run, i) => run.times[8] < runs[best].times[8] ? i : best, 0), margin = count > 1 ? (total(runs[sorted[1]]) - total(runs[sorted[0]])) * scale : 0;
    for (const run of runs) run.times = run.times.map(time => time * scale);
    return { runs, winner: sorted[0], finishMs: SLEIGH.GOAL_MS, penalty: count < 2 ? 0 : (margin < 90 ? 2 : Math.max(0, margin - 800) / 400) + (half === sorted[0] ? 1 : 0) };
  }),

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, { STOPS } = SLEIGH;
    Xmas.night(ctx, w, h, shown, 1);
    GameTools.ball(ctx, w * 0.6, h * 0.08, h * 0.05, '#fdf3cf');
    const top = h * 0.13, laneH = (h - top) / count, size = Math.min(laneH * 1.05, w * 0.11, h * 0.15), big = Math.max(size, Math.min(20, h * 0.045)), left = big * 0.7, right = w - GameKit.rankingRoom(w) - big * 1.6, X = k => GameKit.mix(left, right, k / (STOPS + 1)), roof = Math.min(laneH * 0.42, big * 0.55);
    // 결승선
    const goalX = X(STOPS + 1) + big * 1.35, cell = Math.max(5, h / 60);
    for (let y = top - 6, r = 0; y < h; y += cell, r++) for (let c = 0; c < 2; c++) { ctx.fillStyle = (r + c) % 2 ? '#fff' : GameTools.INK; ctx.fillRect(goalX + c * cell - cell, y, cell, cell); }
    const list = plan.runs.map((run, seat) => {
      const done = run.times.findLastIndex(time => t >= time), k = Math.min(done, STOPS + 1), wait = run.misses[k] ? 0.35 : 0, p = k > STOPS ? 0 : (t - run.times[k]) / (run.times[k + 1] - run.times[k]);
      return { seat, k, p, wait, x: X(k + GameKit.smooth((p - wait) / (1 - wait))), lane: s.personOf(seat), since: t - run.times[k], isMiss: run.misses[k] };
    });
    const isRoomy = laneH > 26;
    for (const { seat, k, p, wait, x, lane, since, isMiss } of list) {
      const base = top + laneH * (lane + 0.97), y = base - Math.min(laneH * 0.32, roof);
      // 지붕과 굴뚝
      ctx.fillStyle = lane % 2 ? '#ffffff1c' : '#ffffff2e';
      ctx.fillRect(0, base - laneH * 0.12, w, laneH * 0.12);
      for (let c = 1; c <= STOPS; c++) {
        const isFull = c < k || (c === k && (!isMiss || p > wait)), cx = X(c), cw = Math.max(3, roof * 0.55);
        ctx.fillStyle = isFull ? '#e0503d' : '#7a4a40';
        ctx.fillRect(cx - cw / 2, base - roof, cw, roof);
        ctx.fillStyle = '#fff';
        ctx.fillRect(cx - cw * 0.65, base - roof, cw * 1.3, Math.max(1.5, roof * 0.2));
        if (isFull && isRoomy) Xmas.star(ctx, cx, base - roof * 0.42, cw * 0.32);
      }
      if (k > 0 && k <= STOPS && since < 420) {
        const q = since / 420, miss = isMiss ? 1 : 0;
        Xmas.gift(ctx, X(k) + miss * q * big * 0.7, GameKit.mix(y - big * 0.4, base - roof * 0.7, q * q), Math.max(5, big * 0.3), Xmas.GIFTS[k % 5]);
      }
      const isIn = k > STOPS;
      s.person(seat, x - big * 0.1, y - big * 0.15, big * 0.8, { pose: isIn ? 'cheer' : 'ready' });
      Xmas.sleigh(ctx, x, y, big, s.color(seat), t > 0 ? shown + seat * 300 : 0);
      if (k > 0 && isMiss && since < 700 && isRoomy) GameTools.tag(ctx, '빗나감!', x, y - big * 0.95, Math.max(10, big * 0.24), w, true);
    }
    for (const { seat, x, lane } of list) { const label = Math.max(8, Math.min(16, big * 0.3)); s.tag(seat, x - (count > 20 ? big * 0.9 : 0), top + laneH * (lane + 0.97) - label * 0.3, label, count <= 12); }
    Sfx.step('ding', Math.min(STOPS, Math.max(...list.map(({ k }) => k))));
    const isFirst = ({ seat }) => s.isDone && seat === plan.winner, ranking = [...list].sort((a, b) => isFirst(b) - isFirst(a) || b.x - a.x);
    GameKit.ranking(ctx, w, h, ranking.map(({ seat, k }) => ({ name: s.name(seat), color: s.color(seat), score: `${Math.min(STOPS, k)}개` })), { title: `배달 (${STOPS}개)`, alpha: GameKit.clamp((t - 1200) / 500) });
  }
});
