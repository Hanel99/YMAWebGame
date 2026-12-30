// 얼음 호수 컬링. 한 명씩 돌을 밀어 과녁 한가운데에 가장 가까이 세운 사람이 이긴다. 뒤에 온 돌이 앞의 돌을 쳐 낼 수 있다.
// 경기장은 한 변이 1인 정사각형이고, 과녁의 가운데는 (0.5, 0.4), 돌을 놓는 곳은 (0.5, 0.88)이다.
const IceCurling = {
  X: 0.5, Y: 0.4, FROM_Y: 0.88, SLOW: 0.17, HOUSE: 0.34,
  MEDALS: ['#ffc933', '#dfe6ec', '#d99a5b'],

  cm: d => Math.round(d / IceCurling.HOUSE * 183),   // 실제 컬링 과녁의 반지름이 183cm다

  run(count, random) {
    const dt = Xmas.STEP, r = count <= 4 ? 0.05 : count <= 10 ? 0.042 : count <= 25 ? 0.032 : 0.024, gap = count <= 10 ? 2.1 : Math.max(0.42, 21 / count), order = GameKit.shuffle(Array.from({ length: count }, (_, i) => i), random);
    const stones = Array.from({ length: count }, () => ({ x: this.X, y: this.FROM_Y, vx: 0, vy: 0, state: 0 })), throwAt = Array(count), frames = [], bumps = [];   // state 0: 던지기 전, 1: 얼음 위, 2: 나감
    const outAt = Array(count).fill(Infinity), stopped = Array(count).fill(false), stops = [], ranks = [];   // stops: 처음 멈춘 때와 그때의 등수, ranks: 순위가 바뀔 때마다 { at, list: [{ seat, d }] }
    order.forEach((seat, i) => { throwAt[seat] = 1.2 + i * gap; });
    const far = one => { const dx = one.x - this.X, dy = one.y - this.Y; return Math.sqrt(dx * dx + dy * dy); };
    let leader = -1, last = 0, changes = 0, time = 0, isMoving = true, key = '';
    const save = () => frames.push(Float32Array.from(stones.flatMap(({ x, y }) => [x, y])));
    save();
    while ((isMoving || time < throwAt[order[count - 1]] + 1) && time < 60) {
      time += dt;
      isMoving = false;
      stones.forEach((one, seat) => {
        if (one.state === 0 && time >= throwAt[seat]) {
          const tx = this.X + (random() + random() - 1) * 0.26, ty = this.Y + (random() + random() - 1) * 0.26, dx = tx - one.x, dy = ty - one.y, d = Math.sqrt(dx * dx + dy * dy), v = Math.sqrt(2 * this.SLOW * d);
          Object.assign(one, { vx: dx / d * v, vy: dy / d * v, state: 1 });
        }
        if (one.state !== 1) return;
        const v = Math.sqrt(one.vx * one.vx + one.vy * one.vy);
        if (v > 0) {
          const next = Math.max(0, v - this.SLOW * dt);
          one.vx *= next / v; one.vy *= next / v;
          one.x += one.vx * dt; one.y += one.vy * dt;
          if (next > 0) isMoving = true;
        }
        if (one.x < r || one.x > 1 - r || one.y < r || one.y > 1 - r) { one.state = 2; one.vx = one.vy = 0; outAt[seat] = time * 1000; }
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
      // 멈춰 선 돌만 순위에 든다.
      const list = stones.flatMap((one, seat) => one.state === 1 && one.vx === 0 && one.vy === 0 ? [{ seat, d: far(one) }] : []).sort((a, b) => a.d - b.d);
      list.forEach(({ seat }, i) => { if (!stopped[seat]) { stopped[seat] = true; stops.push({ at: time * 1000, seat, rank: i + 1 }); } });
      const now = list.map(({ seat, d }) => `${seat}:${d}`).join();
      if (now !== key) { key = now; ranks.push({ at: time * 1000, list }); }
      const top = list[0]?.seat ?? -1;
      if (top !== leader) { leader = top; last = time; changes++; }
    }
    if (leader < 0) return null;
    return { frames, bumps, throwAt, outAt, stops, ranks, order, gap, r, winner: leader, finishMs: time * 1000 + 700, penalty: count < 2 ? 0 : Math.max(0, time - 6 - last) + Math.max(0, Math.min(3, count - 1) - changes) };
  },

  // 순위표. side가 있으면 경기장 오른쪽 바깥에, 없으면 과녁에 걸리지 않는 오른쪽 아래에 둔다
  board(s, list, side) {
    const { ctx, w, h } = s, isWide = side >= 120, rows = isWide ? 8 : 4, rowH = isWide ? Math.min(30, h * 0.058) : 17, boxW = isWide ? Math.min(side - 14, 230) : w * 0.36, font = rowH * 0.56;
    const boxH = rowH * (rows + 1) + 6, x = isWide ? w - side / 2 - boxW / 2 : w - boxW - 5, y = isWide ? h * 0.5 - boxH / 2 : h - boxH - 5;
    GameTools.box(ctx, x, y, boxW, boxH, 8, '#0b1f1dd0');
    GameTools.text(ctx, '순위 (cm)', x + boxW / 2, y + rowH * 0.56 + 2, font * 1.05, '#ffd36b');
    for (let i = 0; i < rows; i++) {
      const cy = y + rowH * (i + 1.5) + 3, one = list[i];
      GameTools.text(ctx, String(i + 1), x + rowH * 0.55, cy, font, this.MEDALS[i] || '#a9bdb9');
      if (!one) { if (i < s.count) GameTools.text(ctx, '-', x + boxW * 0.5, cy, font, '#6c827e'); continue; }
      const cmW = font * 2, nameX = x + rowH * 1.55, nameW = boxW - rowH * 1.6 - cmW - 6;
      GameTools.ball(ctx, x + rowH * 1.15, cy, rowH * 0.2, s.color(one.seat));
      // 긴 닉네임은 너무 작아지지 않게 줄여 쓴다.
      let name = s.name(one.seat);
      for (let chars = [...name]; GameTools.widthOf(ctx, name) * font * 0.78 > nameW && chars.length > 1;) { chars = chars.slice(0, -1); name = chars.join('') + '…'; }
      GameTools.name(ctx, name, nameX + nameW / 2, cy, nameW, rowH, i === 0 ? '#ffd36b' : '#fff', font);
      GameTools.text(ctx, String(this.cm(one.d)), x + boxW - cmW / 2 - 4, cy, font * 0.9, '#c3d3d0');
    }
  }
};

GAMES.curling = Xmas.game({
  title: '얼음 호수 컬링',
  isMoved: true,
  plan: (count, random) => Xmas.best(16, () => IceCurling.run(count, random)),

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, unit = Math.min(w, h), side = (w - unit) / 2, X = v => w / 2 + (v - 0.5) * unit, Y = v => h / 2 + (v - 0.5) * unit, cx = X(IceCurling.X), cy = Y(IceCurling.Y), r = plan.r * unit;
    const isWide = side >= 120, ranking = plan.ranks.findLast(({ at }) => t >= at)?.list || [];
    ctx.fillStyle = '#b9dcec';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff70';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.moveTo(w * (i / 11), h * ((i * 5 % 11) / 11)); ctx.lineTo(w * (i / 11) + w * 0.12, h * ((i * 5 % 11) / 11) + h * 0.05); ctx.stroke(); }
    // 경기장 바깥은 눈밭이다.
    if (side > 4) for (const x of [0, w - side]) { ctx.fillStyle = '#e3eef5'; ctx.fillRect(x, 0, side, h); ctx.fillStyle = '#8fb4c8'; ctx.fillRect(x ? x : side - 4, 0, 4, h); }
    ctx.fillStyle = '#ffffff80';
    ctx.fillRect(cx - 1, Y(0), 2, unit);
    for (const [k, color] of [[IceCurling.HOUSE, '#2f8f55'], [0.25, '#f4f9fc'], [0.16, '#d8402f'], [0.07, '#f4f9fc']]) GameTools.ball(ctx, cx, cy, k * unit, color);
    Xmas.star(ctx, cx, cy, unit * 0.045);
    if (isWide) for (const [x, y] of [[0.3, 0.95], [0.72, 0.97]]) for (const isRight of [false, true]) Xmas.tree(ctx, isRight ? w - side * x : side * x, h * (y + 0.02), h * 0.13);

    // 왼쪽에 모여 기다리다가, 차례가 되면 가운데로 나와 돌을 민다.
    const size = isWide ? Math.min(h * 0.13, side * 0.4) : Math.min(h * 0.1, w * 0.11), most = isWide ? 6 : 4, walkS = 0.9, stayMs = Math.min(1000, plan.gap * 1000), hackX = X(0.5) - size * 0.32, hackY = Y(IceCurling.FROM_Y) + size * 0.55;
    const slot = i => isWide ? { x: side * (i % 2 ? 0.27 : 0.73), y: h * 0.77 - i * size * 0.75 } : { x: size * 0.62, y: h * 0.945 - i * size * 1.4 };
    const layout = Xmas.rows(w, h), label = Math.max(9, size * 0.2), sec = t / 1000, people = [];
    let gone = 0;   // 앞에서 빠져나간 사람 수. 한 명이 나가는 동안 뒷사람이 조금씩 당겨 선다
    plan.order.forEach((seat, i) => {
      const leaveAt = plan.throwAt[seat] - walkS, at = Math.max(0, i - gone), k = Math.floor(at);
      gone += GameKit.smooth((sec - leaveAt) / 0.4);
      const after = t - plan.throwAt[seat] * 1000;
      if (after > stayMs) return;
      const here = { ...s.blend({ ...slot(k), size }, { ...slot(k + 1), size }, at - k) }, walk = GameKit.smooth((sec - leaveAt) / walkS);
      let one = { x: GameKit.mix(here.x, hackX, walk), y: GameKit.mix(here.y, hackY, walk), size }, alpha = walk > 0 ? 1 : GameKit.clamp(most - at), pose = walk > 0 && walk < 1 ? 'run' : 'ready', turn = 0;
      if (s.move < 1) { one = s.blend(layout(s.personOf(seat), count), one, s.move); alpha = GameKit.mix(1, alpha, s.move); if (s.elapsed > 0) pose = 'run'; }
      if (after > 0) {
        // 미끄러지며 돌을 놓고 물러난다.
        const push = 1 - (1 - GameKit.clamp(after / 450)) ** 2;
        one.y -= push * unit * 0.07;
        turn = 0.35 * (1 - GameKit.clamp((after - 300) / 250));
        alpha = GameKit.clamp((stayMs - after) / 300);
      }
      people.push({ seat, ...one, alpha, pose, turn, isUp: walk >= 1 });
    });
    for (const { seat, x, y, size: tall, alpha, pose, turn, isUp } of people.sort((a, b) => a.y - b.y)) {
      s.person(seat, x, y, tall, { pose, turn, alpha, stride: shown / 70 });
      ctx.globalAlpha = alpha;
      if (alpha > 0 && !isUp) s.tag(seat, x, y + label * 0.7, s.move < 1 ? Xmas.label(tall) : label);
      ctx.globalAlpha = 1;
    }
    const waiting = plan.order.filter(seat => sec < plan.throwAt[seat]), hidden = waiting.length - most;
    if (hidden > 0 && s.move >= 1) { const end = slot(most - 1); GameTools.tag(ctx, `+${hidden}명`, isWide ? side / 2 : end.x, end.y - size * 1.3, label * 1.2, w, true); }

    const spots = plan.throwAt.flatMap((at, seat) => {
      const from = seat * 2, back = Math.max(0, t - 260), value = (ms, k) => Xmas.value(plan.frames, ms, from + k);
      return sec >= at - 0.35 && t < plan.outAt[seat] + 400 ? [{ seat, x: X(value(t, 0)), y: Y(value(t, 1)), bx: X(value(back, 0)), by: Y(value(back, 1)), out: GameKit.clamp((t - plan.outAt[seat]) / 400) }] : [];
    });
    for (const { x, y, bx, by } of spots) {
      if (Math.hypot(x - bx, y - by) < 1) continue;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(x, y);
      ctx.lineCap = 'round'; ctx.lineWidth = r * 1.3; ctx.strokeStyle = '#ffffff90'; ctx.stroke();
    }
    const lead = spots.find(({ seat }) => seat === ranking[0]?.seat);
    if (lead) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(lead.x, lead.y);
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = GameTools.INK;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // 1, 2, 3등 돌에는 금, 은, 동 테두리를 두른다.
    ranking.slice(0, 3).forEach(({ seat }, i) => { const one = spots.find(spot => spot.seat === seat); if (one) GameTools.ball(ctx, one.x, one.y, r * 1.26 + (i ? 0 : Math.sin(shown / 160) * 1.5), IceCurling.MEDALS[i]); });
    for (const { seat, x, y, out } of spots) {
      s.mark(seat, x, y + r, r * 2);
      ctx.globalAlpha = 1 - out;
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
      ctx.globalAlpha = 1;
    }
    for (const { seat, x, y, out } of spots) if (!out) { if (sec >= plan.throwAt[seat]) s.tag(seat, x, y + r * 1.35, Math.max(9, Math.min(17, r * 0.62)), count <= 10 || seat === lead?.seat); }
      else GameTools.tag(ctx, '아웃!', x, y - r, Math.max(13, r * 0.8), w, true);
    for (const { at, x, y } of plan.bumps) if (t >= at && t < at + 350) { ctx.globalAlpha = 1 - (t - at) / 350; GameTools.tag(ctx, '딱!', X(x), Y(y) - r, Math.max(13, r * 0.9), w, true); ctx.globalAlpha = 1; }
    // 돌이 멈추면 몇 등인지 알려 준다. 많을 때는 앞 등수만
    for (const { at, seat, rank } of plan.stops) {
      const since = t - at, one = spots.find(spot => spot.seat === seat);
      if (since < 0 || since > 1100 || !one || (count > 15 && rank > 3)) continue;
      ctx.globalAlpha = GameKit.clamp((1100 - since) / 300);
      GameTools.tag(ctx, rank === 1 ? '1등!' : `${rank}등`, one.x, one.y - r * 1.5 - GameKit.smooth(since / 400) * r * 0.5, Math.max(13, r * (rank === 1 ? 1.1 : 0.8)), w, true);
      ctx.globalAlpha = 1;
    }
    IceCurling.board(s, ranking, side);
    GameKit.badge(ctx, `남은 돌 ${waiting.length}개`);
    const up = plan.order.findLast(seat => sec >= plan.throwAt[seat] - walkS);
    if (up !== undefined && t < plan.finishMs && plan.gap > 0.8) GameKit.badge(ctx, `${plan.order.indexOf(up) + 1}번째 ${s.name(up)}`, 8, 40);
  }
});
