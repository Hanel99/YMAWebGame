// 얼음 호수 컬링. 한 명씩 돌을 밀어 과녁 한가운데에 가장 가까이 세운 사람이 이긴다. 뒤에 온 돌이 앞의 돌을 쳐 낼 수 있다.
// 호수는 한 변이 1인 정사각형이고, 과녁의 가운데는 (0.5, 0.4)다.
const IceCurling = {
  X: 0.5, Y: 0.4, SLOW: 0.17,

  run(count, random) {
    const dt = Xmas.STEP, r = count <= 4 ? 0.05 : count <= 10 ? 0.042 : count <= 25 ? 0.032 : 0.024, gap = count <= 10 ? 2.1 : Math.max(0.42, 21 / count), order = GameKit.shuffle(Array.from({ length: count }, (_, i) => i), random);
    const stones = Array.from({ length: count }, () => ({ x: 0, y: 9, vx: 0, vy: 0, state: 0 })), throwAt = Array(count), frames = [], bumps = [];   // state 0: 던지기 전, 1: 얼음 위, 2: 나감
    order.forEach((seat, i) => { throwAt[seat] = 0.3 + i * gap; });
    const far = one => { const dx = one.x - this.X, dy = one.y - this.Y; return Math.sqrt(dx * dx + dy * dy); };
    let leader = -1, last = 0, changes = 0, time = 0, isMoving = true;
    const save = () => frames.push(Float32Array.from(stones.flatMap(({ x, y }) => [x, y])));
    save();
    while ((isMoving || time < throwAt[order[count - 1]] + 1) && time < 60) {
      time += dt;
      isMoving = false;
      stones.forEach((one, seat) => {
        if (one.state === 0 && time >= throwAt[seat]) {
          const x = 0.32 + random() * 0.36, y = 1.08, tx = this.X + (random() + random() - 1) * 0.24, ty = this.Y + (random() + random() - 1) * 0.26, dx = tx - x, dy = ty - y, d = Math.sqrt(dx * dx + dy * dy), v = Math.sqrt(2 * this.SLOW * d);
          Object.assign(one, { x, y, vx: dx / d * v, vy: dy / d * v, state: 1 });
        }
        if (one.state !== 1) return;
        const v = Math.sqrt(one.vx * one.vx + one.vy * one.vy);
        if (v > 0) {
          const next = Math.max(0, v - this.SLOW * dt);
          one.vx *= next / v; one.vy *= next / v;
          one.x += one.vx * dt; one.y += one.vy * dt;
          if (next > 0) isMoving = true;
        }
        if (one.x < 0.02 || one.x > 0.98 || one.y < 0.02 || one.y > 1.1) { one.state = 2; one.vx = one.vy = 0; }
      });
      for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
        const a = stones[i], b = stones[j];
        if (a.state !== 1 || b.state !== 1) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dd = dx * dx + dy * dy;
        if (dd >= 4 * r * r || dd === 0) continue;
        const d = Math.sqrt(dd), nx = dx / d, ny = dy / d, over = (2 * r - d) / 2, hit = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        a.x -= nx * over; a.y -= ny * over; b.x += nx * over; b.y += ny * over;
        if (hit <= 0) continue;
        a.vx -= nx * hit * 0.93; a.vy -= ny * hit * 0.93; b.vx += nx * hit * 0.93; b.vy += ny * hit * 0.93;
        if (hit > 0.06) bumps.push({ at: time * 1000, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
      save();
      let top = -1;
      stones.forEach((one, seat) => { if (one.state === 1 && one.vx === 0 && one.vy === 0 && (top < 0 || far(one) < far(stones[top]))) top = seat; });
      if (top !== leader) { leader = top; last = time; changes++; }
    }
    if (leader < 0) return null;
    return { frames, bumps, throwAt, order, r, winner: leader, finishMs: time * 1000 + 500, penalty: count < 2 ? 0 : Math.max(0, time - 6 - last) + Math.max(0, Math.min(3, count - 1) - changes) };
  }
};

GAMES.curling = Xmas.game({
  title: '얼음 호수 컬링',
  plan: (count, random) => Xmas.best(16, () => IceCurling.run(count, random)),

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, unit = Math.min(w, h), X = v => w / 2 + (v - 0.5) * unit, Y = v => h / 2 + (v - 0.5) * unit, cx = X(IceCurling.X), cy = Y(IceCurling.Y), r = plan.r * unit;
    ctx.fillStyle = '#b9dcec';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff70';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.moveTo(w * (i / 11), h * ((i * 5 % 11) / 11)); ctx.lineTo(w * (i / 11) + w * 0.12, h * ((i * 5 % 11) / 11) + h * 0.05); ctx.stroke(); }
    for (const [k, color] of [[0.34, '#2f8f55'], [0.25, '#f4f9fc'], [0.16, '#d8402f'], [0.07, '#f4f9fc']]) GameTools.ball(ctx, cx, cy, k * unit, color);
    Xmas.star(ctx, cx, cy, unit * 0.045);
    for (let i = 0; i < 4; i++) for (const x of [0.035, 0.965]) if (w > h * 1.12) Xmas.tree(ctx, w * x, h * (0.22 + i * 0.19), h * 0.13);

    const spots = plan.throwAt.map((at, seat) => ({ seat, x: X(Xmas.value(plan.frames, t, seat * 2)), y: Y(Xmas.value(plan.frames, t, seat * 2 + 1)), isThrown: t / 1000 >= at + 0.05 }));
    // 아직 던지지 않은 사람은 아래에 줄을 선다.
    const waiting = plan.order.filter(seat => !spots[seat].isThrown), size = Math.min(h * 0.12, w * 0.1);
    waiting.slice(0, Math.max(3, Math.floor(w / size / 1.1))).reverse().forEach(seat => {
      const i = waiting.indexOf(seat), next = i === 0 ? GameKit.smooth((t / 1000 - plan.throwAt[seat]) / 0.4 + 1) : 0, x = w * 0.04 + size * 0.4 + i * size * 0.95;
      s.person(seat, GameKit.mix(x, w / 2, next), h * 0.955, size, { pose: next > 0 && next < 1 ? 'run' : 'ready', stride: shown / 70 });
      if (count <= 20 || i < 3) s.tag(seat, GameKit.mix(x, w / 2, next), h * 0.975, Math.max(9, size * 0.17));
    });
    let lead = null, best = Infinity;
    for (const spot of spots) {
      const x0 = Xmas.value(plan.frames, t, spot.seat * 2), before = Math.max(0, t - 70), isStill = Math.abs(x0 - Xmas.value(plan.frames, before, spot.seat * 2)) + Math.abs(Xmas.value(plan.frames, t, spot.seat * 2 + 1) - Xmas.value(plan.frames, before, spot.seat * 2 + 1)) < 0.0002;
      const isIn = Math.abs(spot.x - w / 2) < unit * 0.478 && spot.y > Y(0.022) && spot.y < Y(1.098);
      const d = Math.hypot(spot.x - cx, spot.y - cy);
      if (spot.isThrown && isStill && isIn && d < best) { best = d; lead = spot; }
      spot.isIn = isIn;
    }
    if (lead) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(lead.x, lead.y);
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = GameTools.INK;
      ctx.stroke();
      ctx.setLineDash([]);
      GameTools.ball(ctx, lead.x, lead.y, r * 1.28 + Math.sin(shown / 160) * 1.5, '#ffc933');
    }
    for (const { seat, x, y, isThrown, isIn } of spots) {
      if (!isThrown) continue;
      s.mark(seat, x, y + r, r * 2);
      if (!isIn) continue;
      GameTools.ball(ctx, x, y + r * 0.12, r, '#00000038');
      GameTools.ball(ctx, x, y, r, '#5d6875');
      GameTools.ball(ctx, x, y, r * 0.78, s.color(seat));
      ctx.beginPath();
      ctx.moveTo(x - r * 0.35, y);
      ctx.lineTo(x + r * 0.35, y);
      ctx.lineCap = 'round';
      ctx.lineWidth = r * 0.26;
      ctx.strokeStyle = GameTools.INK;
      ctx.stroke();
    }
    for (const { seat, x, y, isThrown, isIn } of spots) if (isThrown && isIn) s.tag(seat, x, y + r * 1.35, Math.max(9, Math.min(17, r * 0.62)), count <= 10 || seat === lead?.seat);
    for (const { at, x, y } of plan.bumps) if (t >= at && t < at + 350) { ctx.globalAlpha = 1 - (t - at) / 350; GameTools.tag(ctx, '딱!', X(x), Y(y) - r, Math.max(13, r * 0.9), w, true); ctx.globalAlpha = 1; }
    GameKit.badge(ctx, `남은 돌 ${waiting.length}개`);
    if (lead) GameKit.badge(ctx, `1등 ${s.name(lead.seat)}`, 8, 40);
  }
});
