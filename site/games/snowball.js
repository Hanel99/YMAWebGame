// 눈사람 만들기. 눈덩이를 굴려 키운다. 부딪히면 작은 쪽이 부서져 처음부터 다시 굴린다. 
// 시간이 끝나면 저마다 모은 눈덩이를 몸통 삼아 눈사람을 만들고, 키가 가장 큰 눈사람이 이긴다.
const BigSnow = {
  W: 1.2, RUN_MS: 18000, START_R: 0.012,
  STOP_MS: 800, LINE_MS: 1300, HEAD_MS: 1000, COUNT_MS: 2300,   // 멈추고, 줄지어 서고, 머리를 얹고, 키를 잰다

  cm: r => Math.round(r * 2200),   // 눈덩이 크기에 맞는 눈사람의 키

  // 눈사람을 세울 자리. 저마다 굴리던 곳에서 가까운 자리로 가도록 위에서부터, 왼쪽부터 채운다. → [자리] = { x, ground, w, h }
  places(w, h, ends) {
    const top = h * 0.13, spots = ends.map((_, i) => GameKit.grid(i, ends.length, w * 0.98, h * 0.97 - top, 0.95)), rows = new Map(), made = [];
    for (const spot of spots) rows.set(spot.y, [...(rows.get(spot.y) || []), spot]);
    const seats = ends.map((_, seat) => seat).sort((a, b) => ends[a].y - ends[b].y);
    for (const row of rows.values()) seats.splice(0, row.length).sort((a, b) => ends[a].x - ends[b].x).forEach((seat, i) => { const { x, y, w: tw, h: th } = row[i]; made[seat] = { x: w * 0.01 + x, ground: top + y + th * 0.27, w: tw, h: th }; });
    return made;
  },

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
    // 1등과 2등의 키가 눈으로 구별되는 판을 고른다.
    const tall = all.map(({ r }) => this.cm(r)).sort((a, b) => b - a), isClose = count > 1 && tall[0] - tall[1] < 4;
    return { frames, hits, winner: leader, finishMs: this.RUN_MS + this.STOP_MS + this.LINE_MS + this.HEAD_MS + this.COUNT_MS + 300, penalty: count < 2 ? 0 : Math.max(0, 12 - last) + Math.max(0, 3 - changes) + (isClose ? 20 : 0) };
  },

  board(s, sizeOf, alpha = 1) {
    const list = Array.from({ length: s.count }, (_, seat) => ({ seat, r: sizeOf(seat) })).sort((a, b) => b.r - a.r);
    GameKit.ranking(s.ctx, s.w, s.h, list.map(({ seat, r }) => ({ name: s.name(seat), color: s.color(seat), score: `${this.cm(r)}cm` })), { alpha });
  },

  // 눈덩이를 굴려 와 줄지어 서고, 머리를 얹은 뒤 키를 잰다. 모두 같은 빠르기로 재므로 가장 큰 눈사람이 마지막까지 올라간다.
  build(s, list, size) {
    const { ctx, w, h, t, shown, plan, count } = s, lineAt = t - this.RUN_MS - this.STOP_MS, headAt = lineAt - this.LINE_MS, countAt = headAt - this.HEAD_MS, end = plan.frames.at(-1);
    const radius = seat => end[seat * 3 + 2], areaW = w - GameKit.rankingRoom(w), places = this.places(areaW, h, Array.from({ length: count }, (_, seat) => ({ x: end[seat * 3], y: end[seat * 3 + 1] }))), most = radius(plan.winner), tile = places[0];
    const full = Math.min(tile.h * 0.62, tile.w * 0.85, h * 0.42), go = GameKit.smooth(lineAt / this.LINE_MS), body = Math.min(size, full * 0.62), measured = GameKit.clamp(countAt / this.COUNT_MS) * this.cm(most), label = Xmas.label(Math.min(tile.h * 0.42, tile.w * 0.5));
    const isDone = countAt >= this.COUNT_MS;
    const all = list.map(one => {
      // 사람은 눈덩이가 가는 쪽의 뒤에 붙어 밀고, 그대로 눈사람 옆에 선다. behind: 1이면 눈덩이의 오른쪽
      const { seat, r, isLeft } = one, place = places[seat], tall = full * radius(seat) / most, behind = one.x > place.x ? 1 : -1, x = place.x - behind * tile.w * 0.13, now = GameKit.mix(r, Math.max(2, tall * 0.29), go), tallNow = GameKit.mix(size, body, go);
      const side = GameKit.mix(isLeft ? 1 : -1, behind, GameKit.smooth(lineAt / 250)), bx = GameKit.mix(one.x, x, go);
      return { seat, tall, ground: GameKit.mix(one.y + r, place.ground, go), x: bx, r: now, fromLeft: behind > 0, px: bx + side * (now + tallNow * GameKit.mix(0.2, 0.3, go)), pg: GameKit.mix(one.y + r * 0.5 + size * 0.12, place.ground + 1, go), size: tallNow };
    }).sort((a, b) => a.ground - b.ground);
    for (const { seat, tall, x, ground, r, px, pg, size: person, fromLeft } of all) {
      const isWin = isDone && seat === plan.winner, drop = GameKit.clamp((headAt - 150 - seat * 37 % 250) / 420), isBuilt = drop >= 1;
      if (isWin) GameTools.light(ctx, x, ground - tall * 0.5, tall * 0.95, 0.15, 0.6);
      if (isBuilt) Xmas.snowman(ctx, x, ground, tall, s.color(seat));
      else {
        const line = Math.max(1, r * 0.07);
        GameTools.ball(ctx, x, ground - r * 0.93, r + line, GameTools.INK);
        GameTools.ball(ctx, x, ground - r * 0.93, r, '#fbfdff');
        if (go < 1) for (let i = 0; i < 3; i++) { const roll = shown / 200 * (fromLeft ? -1 : 1) + i * 2.1; GameTools.ball(ctx, x + Math.cos(roll) * r * 0.6, ground - r * 0.93 + Math.sin(roll) * r * 0.6, r * 0.22, '#cddfeb'); }
        if (drop > 0) { const y = ground - tall * (0.7 + 0.45 * (1 - drop * drop)); GameTools.ball(ctx, x, y, tall * 0.21 + line, GameTools.INK); GameTools.ball(ctx, x, y, tall * 0.21, '#fbfdff'); }
      }
      s.person(seat, px, pg, person, { pose: go < 1 ? 'run' : isWin ? 'cheer' : 'ready', stride: shown / 75 + seat, isLeft: fromLeft });
    }
    for (const { seat, tall, x, ground } of all) {
      const mine = this.cm(radius(seat)), isUp = measured < mine, isWin = isDone && seat === plan.winner, place = places[seat];
      s.tag(seat, GameKit.mix(x, place.x, go), ground + label * 0.9, label, count <= 10 || isWin);
      if (countAt < 0) continue;
      const text = `${Math.round(Math.min(mine, measured))}cm`, font = label * (isUp || isWin ? 1.15 : 1);
      // 다 잰 눈사람은 흐리게 하고, 아직 올라가는 눈사람을 돋보이게 한다.
      ctx.globalAlpha = isUp || isWin ? 1 : 0.7;
      GameTools.tag(ctx, text, x, ground - tall * 0.95 - font * 0.75, font, w, true);
      if (isUp || isWin) GameTools.text(ctx, text, Math.max(GameTools.widthOf(ctx, text) * font / 2 + 3, x), ground - tall * 0.95 - font * 0.75, font, '#ffd84d');
      ctx.globalAlpha = 1;
    }
    Sfx.events('bounce', [500], headAt);
    Sfx.step('tick', Math.floor(GameKit.clamp(countAt / this.COUNT_MS) * 14));
    if (headAt < 0) GameKit.badge(ctx, '눈사람 만들기');
    // 키를 재는 동안에는 결과를 미리 알려 주지 않는다.
    if (isDone) this.board(s, seat => radius(seat));
    if (!isDone) GameKit.pop(ctx, areaW, h * 0.075, '가장 큰 눈사람은?', Math.min(w, h) * 0.08, headAt, this.HEAD_MS + this.COUNT_MS);
  }
};

GAMES.snowball = Xmas.game({
  title: '눈사람 만들기',
  isMoved: true, isCounted: true,
  plan: (count, random) => Xmas.best(12, () => BigSnow.run(count, random)),

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, { frames, hits } = plan, areaW = w - GameKit.rankingRoom(w), unit = Math.min(areaW / BigSnow.W, h), size = Math.min(unit * 0.11, Math.sqrt(areaW * h / (count + 2)) * 0.4);
    Xmas.plain(ctx, w, h);
    for (let i = 0; i < 9; i++) Xmas.tree(ctx, w * (i + 0.5) / 9, h * 0.095, h * (0.1 + (i * 5 % 4) * 0.01));
    const value = (seat, k, time = t) => Xmas.value(frames, time, seat * 3 + k), list = plan.frames[0] && Array.from({ length: count }, (_, seat) => {
      const to = { x: value(seat, 0) / BigSnow.W * areaW, y: value(seat, 1) * h, size: value(seat, 2) * unit }, person = s.personOf(seat);
      const spot = s.blend({ x: frames[0][person * 3] / BigSnow.W * areaW, y: frames[0][person * 3 + 1] * h, size: BigSnow.START_R * unit }, to, s.move), dx = value(seat, 0) - value(seat, 0, Math.max(0, t - 100));
      return { seat, x: spot.x, y: spot.y, r: Math.max(3, spot.size), isLeft: dx < 0, hit: hits.findLast(hit => hit.lose === seat && hit.at <= t) };
    });
    const lead = t > 1500 ? list.reduce((a, b) => b.r > a.r ? b : a).seat : -1, isOver = t >= BigSnow.RUN_MS;
    if (t >= BigSnow.RUN_MS + BigSnow.STOP_MS) { BigSnow.build(s, list, size); return; }
    list.sort((a, b) => a.y - b.y);
    for (const { seat, x, y, r, isLeft, hit } of list) {
      const since = hit ? t - hit.at : Infinity, side = isLeft ? 1 : -1, px = x + side * (r + size * 0.2), isStunned = since < 800;
      s.person(seat, px, y + r * 0.5 + size * 0.12, size, { pose: t > 0 && !isOver && !isStunned ? 'run' : 'ready', stride: shown / 75 + seat, isLeft, turn: isStunned ? Math.sin(since / 800 * Math.PI) * 0.8 : 0 });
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
    }
    for (const { at, x, y, r } of hits) {
      const p = (t - at) / 600;
      if (p < 0 || p > 1) continue;
      ctx.globalAlpha = 1 - p;
      for (let i = 0; i < 10; i++) GameTools.ball(ctx, x / BigSnow.W * areaW + Math.cos(i * 0.63) * r * unit * (0.5 + p * 2), y * h + Math.sin(i * 0.63) * r * unit * (0.5 + p * 2), Math.max(2, r * unit * 0.24), '#fff');
      GameTools.tag(ctx, '퍽!', x / BigSnow.W * areaW, y * h - p * 20, Math.max(13, r * unit), w, true);
      ctx.globalAlpha = 1;
    }
    for (const { seat, x, y, r } of list) s.tag(seat, x, y + r + Xmas.label(size) * 0.8, Xmas.label(size * 1.1), count <= 10 || seat === lead);
    Sfx.events('snow', hits.map(({ at }) => at), t);
    Sfx.events('whistle', [BigSnow.RUN_MS], t);
    const left = Math.max(0, BigSnow.RUN_MS - t);
    GameKit.badge(ctx, isOver ? '그만!' : `${Math.ceil(left / 1000)}초`);
    BigSnow.board(s, seat => value(seat, 2), GameKit.clamp((t - 1500) / 500));
    GameKit.pop(ctx, areaW, h * 0.45, '그만!', Math.min(w, h) * 0.16, t - BigSnow.RUN_MS, BigSnow.STOP_MS);
  }
});
