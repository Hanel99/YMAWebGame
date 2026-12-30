// 눈사람 만들기. 눈덩이를 굴려 키운다. 부딪히면 작은 쪽이 부서져 처음부터 다시 굴린다. 끝났을 때 가장 큰 눈덩이가 이긴다.
const BigSnow = {
  W: 1.2, RUN_MS: 21000, START_R: 0.012,

  run(count, random) {
    const dt = Xmas.STEP, cap = count <= 6 ? 0.115 : count <= 15 ? 0.095 : count <= 30 ? 0.08 : 0.068;
    const all = Array.from({ length: count }, (_, i) => { const spot = GameKit.grid(i, count, this.W * 0.9, 0.8, 1); return { x: spot.x + this.W * 0.05, y: spot.y + 0.14, vx: 0, vy: 0, tx: 0, ty: 0, turn: 0, r: this.START_R, stun: 0, safe: 0, pace: 0.9 + random() * 0.2 }; });
    const frames = [], hits = [], save = () => frames.push(Float32Array.from(all.flatMap(({ x, y, r }) => [x, y, r])));
    let leader = 0, last = 0, changes = 0;
    save();
    for (let k = 1; k * dt * 1000 <= this.RUN_MS; k++) {
      const time = k * dt;
      for (const one of all) {
        if (one.stun > time) { one.vx = one.vy = 0; continue; }
        const dx = one.tx - one.x, dy = one.ty - one.y, d = Math.sqrt(dx * dx + dy * dy) + 0.001;
        if ((one.turn -= dt) <= 0 || d < 0.05) { one.turn = 1.5 + random() * 2; one.tx = 0.08 + random() * (this.W - 0.16); one.ty = 0.16 + random() * 0.76; }
        const speed = 0.2 * one.pace;
        one.vx += (dx / d * speed - one.vx) * 0.09;
        one.vy += (dy / d * speed - one.vy) * 0.09;
        one.x = Math.max(one.r, Math.min(this.W - one.r, one.x + one.vx * dt));
        one.y = Math.max(0.1 + one.r, Math.min(0.97 - one.r * 0.5, one.y + one.vy * dt));
        one.r += Math.sqrt(one.vx * one.vx + one.vy * one.vy) * dt * cap / 3.2 * (1.25 - one.r / cap * 0.5);
      }
      for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
        const a = all[i], b = all[j], dx = a.x - b.x, dy = a.y - b.y, reach = (a.r + b.r) * 0.85;
        if (a.safe > time || b.safe > time || dx * dx + dy * dy > reach * reach) continue;
        const lose = (a.r < b.r) === (random() > 0.14) ? i : j, win = lose === i ? j : i;
        hits.push({ at: time * 1000, lose, win, x: all[lose].x, y: all[lose].y, r: all[lose].r });
        all[lose].r = this.START_R;
        all[lose].stun = time + 0.8;
        all[lose].safe = time + 2.6;
        all[win].r = Math.max(this.START_R, all[win].r * 0.95);
        all[win].safe = time + 0.8;
      }
      save();
      const top = all.reduce((best, one, i) => one.r > all[best].r ? i : best, 0);
      if (top !== leader) { leader = top; last = time; changes++; }
    }
    return { frames, hits, winner: leader, finishMs: this.RUN_MS + 200, penalty: count < 2 ? 0 : Math.max(0, 14 - last) + Math.max(0, 3 - changes) };
  }
};

GAMES.snowball = Xmas.game({
  title: '눈사람 만들기',
  plan: (count, random) => Xmas.best(8, () => BigSnow.run(count, random)),

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, { frames, hits } = plan, unit = Math.min(w / BigSnow.W, h), size = Math.min(unit * 0.11, Math.sqrt(w * h / (count + 2)) * 0.4);
    Xmas.plain(ctx, w, h);
    for (let i = 0; i < 9; i++) Xmas.tree(ctx, w * (i + 0.5) / 9, h * 0.095, h * (0.1 + (i * 5 % 4) * 0.01));
    const value = (seat, k, time = t) => Xmas.value(frames, time, seat * 3 + k), list = plan.frames[0] && Array.from({ length: count }, (_, seat) => {
      const to = { x: value(seat, 0) / BigSnow.W * w, y: value(seat, 1) * h, size: value(seat, 2) * unit }, person = s.personOf(seat);
      const spot = s.blend({ x: frames[0][person * 3] / BigSnow.W * w, y: frames[0][person * 3 + 1] * h, size: BigSnow.START_R * unit }, to, s.move), dx = value(seat, 0) - value(seat, 0, Math.max(0, t - 100));
      return { seat, x: spot.x, y: spot.y, r: Math.max(3, spot.size), isLeft: dx < 0, hit: hits.findLast(hit => hit.lose === seat && hit.at <= t) };
    });
    const lead = t > 1500 ? list.reduce((a, b) => b.r > a.r ? b : a).seat : -1, isOver = t >= BigSnow.RUN_MS;
    list.sort((a, b) => a.y - b.y);
    for (const { seat, x, y, r, isLeft, hit } of list) {
      const since = hit ? t - hit.at : Infinity, side = isLeft ? 1 : -1, px = x + side * (r + size * 0.2), isStunned = since < 800;
      s.person(seat, px, y + r * 0.5 + size * 0.12, size, { pose: t > 0 && !isOver && !isStunned ? 'run' : isOver && seat === lead ? 'cheer' : 'ready', stride: shown / 75 + seat, isLeft, turn: isStunned ? Math.sin(since / 800 * Math.PI) * 0.8 : 0 });
      GameTools.ball(ctx, x, y, r + Math.max(1.5, r * 0.07), seat === lead ? '#ffc933' : GameTools.INK);
      GameTools.ball(ctx, x, y, r, '#fbfdff');
      // 굴러가는 무늬
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.clip();
      const roll = isOver ? 0 : shown / 260 * side * -1;
      for (let i = 0; i < 3; i++) GameTools.ball(ctx, x + Math.cos(roll + i * 2.1) * r * 0.6, y + Math.sin(roll + i * 2.1) * r * 0.6, r * 0.22, '#cddfeb');
      ctx.restore();
      if (isOver && seat === lead) Xmas.snowman(ctx, x, y + r, r * 2.6, s.color(seat));
    }
    for (const { at, x, y, r } of hits) {
      const p = (t - at) / 600;
      if (p < 0 || p > 1) continue;
      ctx.globalAlpha = 1 - p;
      for (let i = 0; i < 10; i++) GameTools.ball(ctx, x / BigSnow.W * w + Math.cos(i * 0.63) * r * unit * (0.5 + p * 2), y * h + Math.sin(i * 0.63) * r * unit * (0.5 + p * 2), Math.max(2, r * unit * 0.24), '#fff');
      GameTools.tag(ctx, '퍽!', x / BigSnow.W * w, y * h - p * 20, Math.max(13, r * unit), w, true);
      ctx.globalAlpha = 1;
    }
    for (const { seat, x, y, r } of list) s.tag(seat, x, y + r + Xmas.label(size) * 0.8, Xmas.label(size * 1.1), count <= 10 || seat === lead);
    const left = Math.max(0, BigSnow.RUN_MS - t);
    GameKit.badge(ctx, isOver ? '끝!' : `${Math.ceil(left / 1000)}초`);
    if (lead >= 0) GameKit.badge(ctx, `1등 ${s.name(lead)}`, 8, 40);
  }
});
