// 눈사람 술래잡기. 눈사람에게 잡히면 눈사람이 되어 함께 쫓는다. 마지막까지 잡히지 않은 한 명이 이긴다.
// 마당은 너비 1.2, 높이 1이다. 기기마다 같도록 더하기, 곱하기, 제곱근으로만 움직인다.
const SnowTag = {
  W: 1.2, WAKE_MS: 900,

  run(count, random) {
    const hunters = 1 + Math.floor(count / 18), total = count + hunters, dt = Xmas.STEP;
    const all = Array.from({ length: total }, (_, i) => {
      const spot = i < count ? GameKit.grid(i, count, this.W * 0.9, 0.84, 1) : { x: this.W * 0.9 * (i - count + 0.5) / hunters, y: -0.02 };
      return { x: spot.x + this.W * 0.05, y: spot.y + 0.1, vx: 0, vy: 0, wx: 0, wy: 0, turn: 0, isSnow: i >= count, wake: 0, pace: 0.92 + random() * 0.16 };
    });
    const frames = [], caughtAt = Array(count).fill(Infinity), by = Array(count).fill(-1), save = () => frames.push(Float32Array.from(all.flatMap(({ x, y }) => [x, y])));
    save();
    let left = count, time = 0;
    while (left > 1 && time < 60) {
      time += dt;
      for (const one of all) {
        if (one.wake > time) { one.vx = one.vy = 0; continue; }
        if ((one.turn -= dt) <= 0) { one.turn = 0.4 + random() * 0.9; one.wx = random() * 2 - 1; one.wy = random() * 2 - 1; }
        let ax = one.wx * 0.5, ay = one.wy * 0.5;
        if (one.isSnow) {
          let near = null, best = 99;
          for (const other of all) if (!other.isSnow) { const dx = other.x - one.x, dy = other.y - one.y, d = dx * dx + dy * dy; if (d < best) { best = d; near = other; } }
          if (near) { const d = Math.sqrt(best) + 0.001; ax = ax * 0.5 + (near.x - one.x) / d * 1.3; ay = ay * 0.5 + (near.y - one.y) / d * 1.3; }
        } else {
          for (const other of all) if (other.isSnow) { const dx = one.x - other.x, dy = one.y - other.y, d = Math.sqrt(dx * dx + dy * dy) + 0.001; if (d < 0.32) { const push = (0.32 - d) * 9; ax += dx / d * push; ay += dy / d * push; } }
          ax += Math.max(0, 0.12 - one.x) * 14 - Math.max(0, one.x - this.W + 0.12) * 14;
          ay += Math.max(0, 0.16 - one.y) * 14 - Math.max(0, one.y - 0.88) * 14;
        }
        const long = Math.sqrt(ax * ax + ay * ay) + 0.001, speed = (one.isSnow ? 0.145 + time * 0.0075 : 0.19) * one.pace;
        one.vx += (ax / long * speed - one.vx) * 0.16;
        one.vy += (ay / long * speed - one.vy) * 0.16;
        one.x = Math.max(0.04, Math.min(this.W - 0.04, one.x + one.vx * dt));
        one.y = Math.max(0.1, Math.min(0.96, one.y + one.vy * dt));
      }
      for (let h = 0; h < total && left > 1; h++) {
        const hunter = all[h];
        if (!hunter.isSnow || hunter.wake > time) continue;
        for (let i = 0; i < count && left > 1; i++) {
          const one = all[i], dx = one.x - hunter.x, dy = one.y - hunter.y;
          if (one.isSnow || dx * dx + dy * dy > 0.0014) continue;
          one.isSnow = true;
          one.wake = time + this.WAKE_MS / 1000;
          hunter.wake = time + 0.6;
          caughtAt[i] = time * 1000;
          by[i] = h;
          left--;
        }
      }
      save();
    }
    return { frames, caughtAt, hunters, winner: left === 1 ? all.findIndex(one => !one.isSnow) : -1, finishMs: count < 2 ? 1500 : time * 1000 + 300 };
  }
};

GAMES.snowtag = Xmas.game({
  title: '눈사람 술래잡기',
  isMoved: true, isCounted: true,
  plan: (count, random) => Xmas.best(8, () => {
    const made = SnowTag.run(count, random), seconds = made.finishMs / 1000;
    return { ...made, winner: Math.max(0, made.winner), penalty: made.winner < 0 ? 99 : count < 2 ? 0 : Math.max(0, 13 - seconds, seconds - 30) };
  }),

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, { frames, caughtAt, hunters } = plan, size = Math.min(h * 0.13, w * 0.13, Math.sqrt(w * h / (count + 3)) * 0.42);
    Xmas.plain(ctx, w, h);
    const random = GameTools.random(21);
    for (let i = 0; i < 9; i++) Xmas.tree(ctx, w * (i + 0.5) / 9, h * 0.095, h * (0.1 + random() * 0.03));
    const at = k => ({ x: Xmas.value(frames, t, k * 2) / SnowTag.W * w, y: Xmas.value(frames, t, k * 2 + 1) * h }), ago = k => Xmas.value(frames, Math.max(0, t - 120), k * 2) / SnowTag.W * w;
    const first = seat => ({ x: frames[0][seat * 2] / SnowTag.W * w, y: frames[0][seat * 2 + 1] * h, size }), all = [];
    for (let k = 0; k < count + hunters; k++) {
      const spot = k < count ? s.blend(first(s.personOf(k)), { ...at(k), size }, s.move) : at(k);
      all.push({ k, ...spot, isLeft: spot.x < ago(k) - 0.05, isMoving: t > 0 && !s.isDone });
    }
    all.sort((a, b) => a.y - b.y);
    for (const { k, x, y, isLeft, isMoving } of all) {
      const since = k < count ? t - caughtAt[k] : Infinity;
      if (since < 0) { s.person(k, x, y, size, { pose: isMoving ? 'run' : s.isDone ? 'cheer' : 'ready', stride: shown / 70 + k, isLeft }); continue; }
      const grow = GameKit.smooth(since / 500), hop = since > SnowTag.WAKE_MS && isMoving ? Math.abs(Math.sin(shown / 110 + k)) * size * 0.13 : 0;
      if (grow < 1) s.person(k, x, y, size, { pose: 'cheer', color: '#9cc3dd', alpha: 1 - grow });
      ctx.globalAlpha = k < count ? 0.35 + grow * 0.65 : 1;
      Xmas.snowman(ctx, x, y - hop, size * (k < count ? 0.95 * (0.5 + grow * 0.5) : 1.25), k < count ? s.color(k) : Xmas.RED, Math.sin(shown / 110 + k) * 0.08);
      ctx.globalAlpha = 1;
      if (since < 700) GameTools.tag(ctx, '꽁!', x, y - size * (1.1 + since / 1500), Math.max(12, size * 0.32), w, true);
    }
    const left = caughtAt.filter(time => time > t).length;
    for (const { k, x, y } of all) if (k < count && (t < caughtAt[k] || t - caughtAt[k] < 1200)) s.tag(k, x, y + Xmas.label(size) * 0.7, Xmas.label(size * 1.1), left <= 8);
    Sfx.events('ice', caughtAt, t);
    GameKit.badge(ctx, `남은 사람 ${left}명`);
    const lastTwo = [...caughtAt].sort((a, b) => a - b)[count - 3];
    if (count > 2) GameKit.pop(ctx, w, h * 0.2, '마지막 두 명!', Math.min(w, h) * 0.09, t - lastTwo - 300, 1600);
  }
});
