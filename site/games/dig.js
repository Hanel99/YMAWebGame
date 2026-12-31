// 눈밭 보물찾기. 저마다 눈밭을 돌아다니다 느낌이 오면(!) 그 자리를 판다. 상자를 파낸 사람만 다음 눈밭으로 가고, 마지막 상자들은 공개할 때 한꺼번에 연다.
// 눈밭의 자리 (x, y)는 0~1이고, 그릴 때 화면에 맞춘다.
const DIG = {
  NOTICE_MS: 550, SHOW_MS: 1300, JUNK: ['돌멩이', '솔방울', '짝양말', '당근', '나뭇가지'],

  far: (a, b) => { const dx = (a.x - b.x) * 1.3, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); },
  // 다른 자리(others)와 덜 겹치는 곳을 고른다. home이 있으면 그 둘레에서 찾는다
  spot(random, others, home = null) {
    let best = null;
    for (let i = 0; i < 24; i++) {
      const one = home ? { x: GameKit.clamp(home.x + (random() - 0.5) * 0.8), y: GameKit.clamp(home.y + (random() - 0.5) * 0.9) } : { x: random(), y: random() };
      one.room = Math.min(1, ...others.map(other => this.far(one, other)));
      if (!best || one.room > best.room) best = one;
    }
    return best;
  },

  // from에서 spot까지 두리번거리며 가는 길. legs는 { at, end, a, b }이고, 사이사이에는 멈춰 선다
  wander(random, from, spot, foundAt) {
    const stops = [from], count = 1 + Math.floor(random() * 2);
    for (let i = 1; i <= count; i++) stops.push({ x: GameKit.clamp(GameKit.mix(from.x, spot.x, i / (count + 1)) + (random() - 0.5) * 0.26), y: GameKit.clamp(GameKit.mix(from.y, spot.y, i / (count + 1)) + (random() - 0.5) * 0.34) });
    stops.push(spot);
    const waits = stops.slice(1).map(() => 80 + random() * 260), lengths = waits.map((_, i) => this.far(stops[i], stops[i + 1]) + 0.02);
    const pace = (foundAt - waits.reduce((a, b) => a + b, 0)) / lengths.reduce((a, b) => a + b, 0);
    let at = 0;
    return lengths.map((length, i) => { at += waits[i]; const leg = { at, end: at + length * pace, a: stops[i], b: stops[i + 1] }; at = leg.end; return leg; });
  },
  walk(legs, ms) {
    const leg = legs.findLast(({ at }) => ms >= at);
    if (!leg) return { ...legs[0].a, isMoving: false, isLeft: legs[0].b.x < legs[0].a.x };
    const p = GameKit.clamp((ms - leg.at) / (leg.end - leg.at)), k = GameKit.mix(p, GameKit.smooth(p), 0.5);
    return { x: GameKit.mix(leg.a.x, leg.b.x, k), y: GameKit.mix(leg.a.y, leg.b.y, k), isMoving: p < 1, isLeft: leg.b.x < leg.a.x };
  }
};

GAMES.dig = Xmas.game({
  title: '눈밭 보물찾기',
  isHeld: true,
  plan: (count, random) => {
    const rounds = [];
    let seats = Array.from({ length: count }, (_, i) => i), at = 0;
    for (;;) {
      const n = seats.length, isLast = n <= 4, keep = isLast ? n : Math.max(n <= 8 ? 3 : 4, Math.round(n * 0.5)), found = isLast ? seats : GameKit.shuffle([...seats], random).slice(0, keep);
      // 저마다 다른 때에 자리를 찾고 파는 시간도 다르다. 마지막 눈밭에서는 모두 상자를 찾는다.
      const digs = seats.map(seat => {
        const foundAt = 1300 + random() * 2300, digAt = foundAt + DIG.NOTICE_MS;
        return { seat, foundAt, digAt, doneAt: digAt + 900 + random() * 900, junk: Math.floor(random() * DIG.JUNK.length) };
      });
      const doneAt = Math.max(...digs.map(dig => dig.doneAt));
      rounds.push({ at, seats, found, isLast, digs, doneAt });
      at += doneAt + DIG.SHOW_MS;
      if (isLast) break;
      seats = [...found].sort((a, b) => a - b);
    }
    return { rounds, winner: seats[Math.floor(random() * seats.length)], finishMs: at + 400, openMs: 2600 };
  },

  // 처음 흩어져 있던 자리에서부터 저마다 돌아다닐 길을 정한다.
  prepare: ({ plan, count, random, personOf }) => {
    const first = [];
    for (let i = 0; i < count; i++) first.push(DIG.spot(random, first));
    const where = first.map((_, seat) => first[personOf(seat)]);   // where[자리] = 지금 서 있는 곳
    return { rounds: plan.rounds.map(round => {
      const spots = [];
      // 몇 명 안 남으면 한쪽에 몰리지 않게 눈밭 전체에서 찾는다.
      const digs = round.digs.map(dig => {
        const from = where[dig.seat], spot = DIG.spot(random, spots, round.seats.length > 8 ? from : null);
        spots.push(spot);
        where[dig.seat] = spot;
        return { ...dig, legs: DIG.wander(random, from, spot, dig.foundAt) };
      });
      return { ...round, digs };
    }) };
  },

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, k = plan.rounds.findLastIndex(({ at }) => t >= at), round = plan.rounds[k], inRound = t - round.at, n = round.seats.length;
    Xmas.plain(ctx, w, h, k + 3);
    for (const [x, y] of [[0.05, 0.17], [0.95, 0.2], [0.03, 0.98], [0.97, 0.99]]) Xmas.tree(ctx, w * x, h * y, h * 0.14);
    const layout = Xmas.rows(w, h, { top: 0.14, scale: 0.62, max: 0.25 }), openMs = t - plan.finishMs + (count < 2 ? 2600 : 0), before = plan.rounds[k - 1];
    const sizeOf = m => layout(0, m).size * 0.85, size = before ? GameKit.mix(sizeOf(before.seats.length), sizeOf(n), GameKit.smooth(inRound / 800)) : sizeOf(n);
    const left = size * 0.55, right = w - size * 0.85, top = h * 0.13 + size, bottom = h * 0.965 - Xmas.label(size) * 1.2;
    const all = round.digs.map((dig, i) => {
      const spot = DIG.walk(dig.legs, inRound);
      return { ...dig, i, isMoving: spot.isMoving && t > 0, isLeft: spot.isLeft, x: GameKit.mix(left, right, spot.x), ground: GameKit.mix(top, bottom, spot.y), tall: size };
    }).sort((a, b) => a.ground - b.ground);
    // 구덩이는 돌아다니는 사람들 아래에 깔린다.
    for (const { x, ground, digAt, doneAt } of all) {
      const deep = GameKit.clamp((inRound - digAt) / (doneAt - digAt)), gx = x + size * 0.5;
      if (deep <= 0) continue;
      for (const [d, r] of [[0.33, 0.13], [0.46, 0.09]]) GameTools.ball(ctx, gx + size * d * 0.9, ground, size * r * deep, '#fff');
      ctx.beginPath();
      ctx.ellipse(gx, ground, size * 0.26 * deep, size * 0.11 * deep, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#6f8ea6';
      ctx.fill();
    }
    for (const { seat, i, x, ground, tall, isMoving, isLeft, foundAt, digAt, doneAt, junk } of all) {
      const isDug = inRound >= doneAt, since = inRound - doneAt, isFound = round.found.includes(seat), isDigging = inRound >= digAt && !isDug, isNotice = inRound >= foundAt && inRound < digAt, isOut = isDug && !isFound;
      const gx = x + size * 0.5, gy = ground, isWin = round.isLast && seat === plan.winner, lid = round.isLast && openMs > 1000 ? GameKit.smooth((openMs - 1000) / 350) : 0;
      const alpha = isOut ? GameKit.clamp(1 - (since - 700) / 700) * 0.6 : 1, strike = isDigging ? Math.sin(shown / 85 + i) : 0, hop = isNotice ? Math.sin(GameKit.clamp((inRound - foundAt) / 260) * Math.PI) * size * 0.16 : 0;
      s.person(seat, x, ground - hop, tall, { alpha, pose: isMoving ? 'run' : isDug && isFound && since < 900 || (isWin && lid > 0) ? 'cheer' : 'ready', stride: shown / 95 + i, isLeft: isLeft && inRound < foundAt, turn: strike * 0.1 + (isDigging ? 0.12 : 0), color: isOut ? '#5c6672' : undefined });
      if (isDigging) {
        // 삽과 튀는 눈
        ctx.beginPath();
        ctx.moveTo(x + size * 0.08, ground - size * 0.48 + strike * size * 0.05);
        ctx.lineTo(gx - size * 0.05, gy - size * 0.05 + strike * size * 0.08);
        ctx.lineWidth = Math.max(2, size * 0.05);
        ctx.strokeStyle = '#8a5a34';
        ctx.stroke();
        GameTools.ball(ctx, gx - size * 0.04, gy - size * 0.03 + strike * size * 0.08, size * 0.07, '#8b98a5');
        for (let j = 0; j < 4; j++) { const f = (shown / 520 + j * 0.25 + i * 0.13) % 1; GameTools.ball(ctx, gx + f * size * (0.2 + j * 0.06), gy - Math.sin(f * Math.PI) * size * 0.45, size * 0.035, '#fff'); }
      }
      ctx.globalAlpha = alpha > 0 ? Math.min(1, alpha * 1.4) : 0;
      if (isDug) {
        const up = GameKit.smooth(since / 260), py = gy - up * size * 0.25, shake = round.isLast && ((openMs > 0 && openMs < 1000) || s.isWaiting) ? Math.sin(shown / 24 + i) * size * (openMs > 0 ? 0.03 : 0.012) : 0;
        if (isFound) {
          if (lid > 0 && isWin) GameTools.light(ctx, gx, py - size * 0.1, size * 0.8 * lid, 0.15, 0.55);
          Xmas.gift(ctx, gx + shake, py, size * 0.45, Xmas.GIFTS[seat % 5], lid);
          if (lid > 0) { if (isWin) Xmas.star(ctx, gx, py - size * 0.45 * lid, size * 0.17, '#ffd84d', shown / 500); else Xmas.coal(ctx, gx, py - size * 0.32 * lid, size * 0.13); }
        } else GameTools.tag(ctx, DIG.JUNK[junk], gx, py - size * 0.35, Math.max(9, size * 0.22), w, true);
      }
      s.tag(seat, x, ground + Xmas.label(tall) * 0.75, Xmas.label(tall), n <= 12);
      if (isNotice) {
        const pop = 0.5 + 0.5 * GameKit.smooth((inRound - foundAt) / 160), r = Math.max(9, size * 0.17) * pop, y = ground - size * 1.08 - hop - r;
        GameTools.ball(ctx, x, y, r * 1.18, Xmas.RED);
        GameTools.ball(ctx, x, y, r, '#fff');
        GameTools.text(ctx, '!', x, y + r * 0.08, r * 1.7, Xmas.RED);
      }
      ctx.globalAlpha = 1;
    }
    Xmas.flakes(ctx, w, h, shown, 26);
    Sfx.events('found', round.digs.map(({ foundAt }) => foundAt), inRound);
    Sfx.events('ding', round.digs.filter(({ seat }) => round.found.includes(seat)).map(({ doneAt }) => doneAt), inRound);
    Sfx.events('out', round.digs.filter(({ seat }) => !round.found.includes(seat)).map(({ doneAt }) => doneAt), inRound);
    if (count > 1) Sfx.events('open', [1000], round.isLast ? openMs : -1);
    GameKit.badge(ctx, round.isLast ? `마지막 상자 ${n}개` : `남은 사람 ${round.digs.filter(({ seat, doneAt }) => inRound < doneAt || round.found.includes(seat)).length}명`);
    if (round.isLast && count > 1) GameKit.pop(ctx, w, h * 0.08, '진짜 선물은 하나!', Math.min(w, h) * 0.085, t - plan.finishMs + 1500, t > plan.finishMs ? 0 : Infinity);
  }
});
