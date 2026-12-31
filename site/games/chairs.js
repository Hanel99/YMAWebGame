// 선물 의자 뺏기. 캐럴이 나오는 동안 선물 상자 둘레를 돈다. 멈추면 상자마다 가장 가까운 사람이 앉고, 앉지 못하면 탈락이다.
const GiftChairs = {
  GATHER_MS: 500, DASH_MS: 520, SHOW_MS: 1050,

  // 상자의 자리(1이 한 바퀴). 마지막 하나는 아래쪽 앞에 둔다
  turnOf: (j, k) => k === 1 ? 0.75 : (j + 0.5) / k,

  // 사람이 도는 길. 너무 납작하면 눈에 보이는 거리와 도는 순서가 어긋나므로, 넓은 화면에서도 적당히 둥글게 한다
  path(w, h) { const b = h * 0.31; return { a: Math.min(w * 0.41, b * 1.75), b }; },
  ring(w, h, turn, n) {
    const { a, b } = this.path(w, h), angle = Math.PI + turn * Math.PI * 2, size = Math.min(h * 0.17, w * 0.17, Math.sqrt((a * a + b * b) / 2) * 2 * Math.PI / Math.max(1, n) * 1.35);
    return { x: w / 2 + Math.cos(angle) * a, y: h * 0.6 + Math.sin(angle) * b, size };
  },
  // 상자는 길에서 안쪽으로 똑같은 거리만큼 떨어져 있다. 그래서 상자에서 가장 가까운 곳은 바로 바깥쪽 길이다. y는 바닥
  chair(w, h, j, k, ringSize) {
    const { a, b } = this.path(w, h), angle = Math.PI + this.turnOf(j, k) * Math.PI * 2, nx = Math.cos(angle) * b, ny = Math.sin(angle) * a, d = Math.hypot(nx, ny), gap = Math.min(ringSize * 0.68, b * b / a * 0.85);
    return { x: w / 2 + Math.cos(angle) * a - nx / d * gap, y: h * 0.6 + Math.sin(angle) * b - ny / d * gap, size: ringSize * (k === 1 ? 0.62 : 0.5) };
  },

  // n명이 turn에서 멈췄을 때 상자마다 가장 가까운 사람. 상자가 사람보다 적어 겹치지 않는다.
  // margin: 두 번째로 가까운 사람과의 차이가 가장 작은 상자의 여유(0~0.5). 0이면 똑같이 가깝다
  settle(turn, n, k) {
    let margin = 0.5;
    const near = Array.from({ length: k }, (_, j) => {
      const at = (this.turnOf(j, k) - turn) * n, i = Math.round(at);
      margin = Math.min(margin, 0.5 - Math.abs(at - i));
      return ((i % n) + n) % n;
    });
    return { near, margin };
  }
};

GAMES.chairs = Xmas.game({
  title: '선물 의자 뺏기',
  isRing: true,
  isMulti: true,
  isMoved: goal => goal > 1,   // 여럿을 뽑을 때는 돌려 맞출 수 없어, 몇 명이 먼저 자리를 바꾼다
  plan: (count, random, goal) => {
    const rounds = [];
    let seats = Array.from({ length: count }, (_, i) => i), at = 0, turn0 = 0;
    while (seats.length > goal) {
      const n = seats.length, k = Math.max(goal, n <= 4 ? n - 1 : Math.max(3, Math.round(n * 0.55))), isLast = k === goal;
      // 누가 더 가까운지 눈에 보이는 곳에서 멈춘다. 마지막 둘은 너무 뻔하지 않게 한다.
      const wanted = isLast ? 0.14 + random() * 0.16 : 0.5, stop = Xmas.best(16, () => {
        const walkMs = (isLast ? 4000 : 1700) + random() * 1200, turns = walkMs * (isLast ? 0.00036 : 0.00017), { near, margin } = GiftChairs.settle(turn0 + turns, n, k);
        return { walkMs, turns, near, penalty: Math.abs(wanted - margin) };
      });
      const stay = stop.near.map(i => seats[i]);   // stay[j] = 상자 j에 앉는 사람
      rounds.push({ at, seats, stay, turn0, turns: stop.turns, walkMs: stop.walkMs, k });
      at += GiftChairs.GATHER_MS + stop.walkMs + GiftChairs.DASH_MS + GiftChairs.SHOW_MS;
      turn0 = GiftChairs.turnOf(0, k);   // 앉은 상자 바로 바깥에서 다시 돌기 시작한다
      seats = stay;
    }
    return { rounds, goal, winner: seats[0], winners: seats, finishMs: count <= goal ? 1500 : at - 500 };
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
    if (!round) {   // 겨룰 필요가 없다. 모두 당첨이다
      const size = Math.min(h * 0.2, w / count * 0.7);
      for (let seat = 0; seat < count; seat++) { const x = w * (s.personOf(seat) + 0.5) / count; s.person(seat, x, h * 0.6, size, { pose: s.isDone ? 'cheer' : 'ready' }); Xmas.gift(ctx, x + size * 0.6, h * 0.57, size * 0.4); s.tag(seat, x, h * 0.64, count > 1 ? 14 : 18, true); }
      return;
    }
    const inRound = t - round.at, n = round.seats.length, walk = GameKit.clamp((inRound - GATHER_MS) / round.walkMs), stopMs = inRound - GATHER_MS - round.walkMs, isStop = stopMs >= 0, dash = GameKit.smooth(stopMs / DASH_MS), prev = plan.rounds[k - 1];
    // 첫 판은 처음 선 자리에서 걷기 시작해 정해진 곳에서 멈춘다. 너무 조금만 걷게 되면 반대쪽으로 돈다.
    const shift = prev || plan.goal > 1 ? 0 : s.personOf(0) / n, rest = ((round.turns - shift) % 1 + 1) % 1, turns = prev ? round.turns : rest >= 0.2 && rest <= 0.6 || rest > 0.8 ? rest : rest - 1;
    const sized = GiftChairs.ring(w, h, 0, n).size, chairs = Array.from({ length: round.k }, (_, j) => GiftChairs.chair(w, h, j, round.k, sized)), sitOn = c => ({ x: c.x, y: c.y - c.size * 0.62 });
    const list = chairs.map((c, j) => ({ y: c.y, draw: () => Xmas.gift(ctx, c.x, c.y - c.size * 0.5, c.size, Xmas.GIFTS[j % 5]) }));
    const names = [];
    for (const [i, seat] of round.seats.entries()) {
      const turn = round.turn0 + i / n + shift + turns * walk, ring = GiftChairs.ring(w, h, turn, n), sit = round.stay.indexOf(seat), isStay = sit >= 0;
      let at = ring, isLeft = Math.sin(Math.PI + turn * Math.PI * 2) * turns > 0, isRunning = t > 0 && !isStop, alpha = 1, depth = 0;
      if (prev && inRound < GATHER_MS) {
        const size = GiftChairs.ring(w, h, 0, prev.seats.length).size;
        at = s.blend({ ...sitOn(GiftChairs.chair(w, h, i, prev.k, size)), size }, ring, GameKit.smooth(inRound / GATHER_MS));
      }
      if (!prev && s.move < 1) {   // 여럿을 뽑을 때, 처음 선 곳에서 제자리로 간다
        const own = GiftChairs.ring(w, h, s.personOf(seat) / n, n);
        at = s.blend(own, ring, s.move);
        isLeft = ring.x < own.x;
        isRunning = s.move > 0 && s.personOf(seat) !== seat;
      }
      if (isStop) {
        if (isStay) {
          const c = chairs[sit], go = GameKit.smooth(stopMs / DASH_MS * 1.25);
          at = s.blend(ring, { ...sitOn(c), size: ring.size }, go);
          isLeft = c.x < ring.x;
          depth = (c.y - at.y) * go + 1;   // 상자 위에 올라앉는다
        } else {
          // 가장 가까운 상자로 달려가지만 이미 임자가 있어 그 앞에서 멈춘다.
          const c = chairs.reduce((a, b) => Math.hypot(b.x - ring.x, b.y - ring.y) < Math.hypot(a.x - ring.x, a.y - ring.y) ? b : a), d = Math.hypot(c.x - ring.x, c.y - ring.y), part = Math.max(0.12, 1 - ring.size * 1.15 / d);
          at = s.blend(ring, { x: GameKit.mix(ring.x, c.x, part), y: GameKit.mix(ring.y, c.y, part), size: ring.size }, dash);
          isLeft = c.x < ring.x;
          alpha = GameKit.clamp(1 - (stopMs - DASH_MS - 450) / 500);
        }
        isRunning = dash < 1;
      }
      const isOut = isStop && !isStay && dash >= 1;
      list.push({ y: at.y + depth, draw: () => s.person(seat, at.x, at.y, at.size, { pose: isRunning ? 'run' : isStop && isStay ? 'cheer' : 'ready', stride: shown / 75 + i, isLeft, alpha, color: isOut ? '#6a6f78' : undefined }) });
      names.push({ seat, at, alpha, isOut, down: isStop && isStay ? chairs[sit].size * 0.62 * dash : 0 });
    }
    for (const one of list.sort((a, b) => a.y - b.y)) one.draw();
    for (const { seat, at, alpha, isOut, down } of names) {
      ctx.globalAlpha = alpha;
      s.tag(seat, at.x, at.y + down + Xmas.label(at.size) * 0.8, Xmas.label(at.size), n <= 10);
      if (isOut) GameTools.tag(ctx, '앗!', at.x, at.y - at.size * 1.2, Math.max(12, at.size * 0.28), w, true);
      ctx.globalAlpha = 1;
    }
    // 캐럴이 나오는 동안 떠오르는 음표
    if (t > 0 && !isStop) for (let i = 0; i < 6; i++) { const p = (shown / 1900 + i / 6) % 1; ctx.globalAlpha = Math.sin(p * Math.PI); GameTools.text(ctx, i % 2 ? '♪' : '♫', w * (0.3 + i * 0.08) + Math.sin(shown / 300 + i) * 8, h * (0.24 - p * 0.16), Math.min(w, h) * 0.06, '#ffd36b'); ctx.globalAlpha = 1; }
    GameKit.badge(ctx, `남은 사람 ${isStop && dash >= 1 ? round.k : n}명`);
    GameKit.badge(ctx, `상자 ${round.k}개`, 8, 40);
    Sfx.events('whistle', [0], stopMs);
    Sfx.events('out', [DASH_MS], stopMs);
    GameKit.pop(ctx, w, h * 0.5, '멈춤!', Math.min(w, h) * 0.12, stopMs, 800);
    if (round.k === plan.goal) GameKit.pop(ctx, w, h * 0.08, plan.goal > 1 ? `마지막 상자 ${plan.goal}개!` : '마지막 상자 하나!', Math.min(w, h) * 0.09, inRound, 1700);
  }
});
