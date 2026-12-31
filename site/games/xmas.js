// 크리스마스 게임들이 함께 쓰는 도구: 게임의 틀(game), 승부를 정하는 도구, 그림
//
// 게임마다 plan(인원, random)이 자리끼리의 승부를 정하고, draw(s)가 그 시각의 장면을 그린다.
//   plan이 돌려주는 것: { winner: 이긴 자리, finishMs: 승부가 나는 때, openMs: 공개한 뒤 결과가 드러나기까지의 시간, ... }
//   openMs가 있으면 finishMs에서 멈춰 공개를 기다리고, 공개하면 시간이 openMs만큼 더 흐른다. 그래서 draw는 s.t만 보고 그리면 된다.
const Xmas = {
  RED: '#d8402f', GREEN: '#2f8f55', GOLD: '#f4b942', SNOW: '#eef5fa', COAL: '#2a2f38',
  GIFTS: ['#d8402f', '#2f8f55', '#3f7fc4', '#a45bc0', '#e08a2e'],

  // 참가자는 처음 선 자리에서 그대로 시작한다. 자리에 따라 승부가 달라지는 게임만 isMoved로 자리를 옮긴다.
  //   isMoved: 참가자 순서로 서 있다가 제 자리로 간다(s.move가 0에서 1이 된다). 아니면 s.move는 늘 1이다
  //   isCounted: 게임을 시작하기 전에 3 2 1 Start!를 보여 준다. 기본으로 켜져 있고, 인원수를 받는 함수를 넣어도 된다
  //   isRing: 둥글게 도는 게임. 이웃한 순서를 지키려고 자리를 섞지 않고 돌려서 맞춘다
  //   prepare({ plan, count, random, personOf, seatOf, winner }): 누가 어느 자리인지 알아야 정할 수 있는 것을 plan에 더한다.
  //     시작하기 전(winner가 없을 때)에도 불리므로, 그때 보이는 것은 winner에 따라 달라지지 않아야 한다
  // isMulti: 당첨자가 여럿일 수 있는 게임. plan이 셋째 값으로 뽑는 사람 수(goal)를 받고, 이긴 자리들을 winners로 돌려준다. isMoved에는 goal을 받는 함수를 넣어도 된다
  // isHeld: 마지막에 공개를 기다리는 게임. 혼자면 겨룰 상대가 없어 기다리지 않는다
  game({ title, isHeld = false, isMoved = false, isCounted = true, isRing = false, isMulti = false, prepare, plan, draw }) {
    const hasMove = goal => typeof isMoved === 'function' ? isMoved(goal) : isMoved;
    const hasCountdown = count => typeof isCounted === 'function' ? isCounted(count) : isCounted;
    const startMs = (count, goal) => (hasMove(goal) ? GameKit.INTRO_MS : 0) + (hasCountdown(count) ? GameTools.COUNTDOWN_MS : GameKit.LEAD_MS);
    const planOf = GameKit.memo((count, seed, goal = 1) => {
      const made = { openMs: 0, ...plan(count, GameTools.random(seed), goal) };
      return count < 2 || !isHeld ? { ...made, finishMs: made.finishMs + made.openMs, openMs: 0 } : made;
    });
    return {
      title,
      isXmas: true,
      isMulti,
      autoReveal: isHeld ? count => count < 2 : true,
      revealMs: (count, seed, goal) => { const { openMs } = planOf(count, seed, goal); return openMs ? openMs + 1500 : GameKit.REVEAL_MS; },
      durationMs: (count, seed, goal) => { const { finishMs, openMs } = planOf(count, seed, goal); return startMs(count, goal) + finishMs + (openMs ? 0 : GameKit.OUTRO_MS); },
      create: game => {
        const { participants, winner, seed } = game, winners = GameTools.winnersOf(game), goal = GameTools.goalOf(game), isMoving = hasMove(goal);
        const count = participants.length, base = planOf(count, seed, goal), { finishMs, openMs } = base;
        const showCountdown = hasCountdown(count), START_MS = startMs(count, goal);
        const personAt = goal > 1 ? isRing ? GameKit.swapIn(count, winners, base.winners) : GameKit.seat(count, seed, winners, base.winners) : !isRing ? GameKit.seat(count, seed, winner, base.winner) : participants.map((_, seat) => (seat + (winner === undefined ? 0 : winner - base.winner + count)) % count);
        const personOf = seat => personAt[seat], inOrder = seats => [...seats].sort((a, b) => personAt[a] - personAt[b]);
        const made = prepare ? { ...base, ...prepare({ plan: base, count, random: GameTools.random(seed ^ 0x6a09e667), personOf, seatOf: person => personAt.indexOf(person), winner }) } : base;
        const stages = made.stages?.map(({ at, seats }) => ({ at, seats: inOrder(seats) }));   // 남은 사람끼리는 늘 참가자 순서로 선다
        return {
          draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
            const played = Math.max(0, elapsed - START_MS), t = openMs ? Math.min(played, finishMs) + (isRevealed ? Math.min(revealedMs, openMs) : 0) : played;
            const isWaiting = openMs > 0 && !isRevealed && played >= finishMs, outMs = Math.max(0, revealedMs - openMs), isOut = GameKit.isOut(isRevealed, outMs);
            const froms = new Map();
            const s = {
              ctx, w, h, t, count, elapsed, isWaiting, plan: made, startMs: START_MS, isStarted: winner !== undefined, move: isMoving ? GameKit.smooth(elapsed / (GameKit.INTRO_MS - 200)) : 1,
              shown: isWaiting ? performance.now() : elapsed + (isRevealed ? revealedMs : 0),
              isDone: t >= finishMs + openMs,
              personOf, inOrder,
              name: seat => participants[personAt[seat]].name,
              color: seat => GameKit.color(personAt[seat]),
              isGone: seat => isOut && winners.includes(personAt[seat]),
              // 당첨자가 가운데로 나오기 시작할 자리
              mark: (seat, x, ground, size) => { froms.set(personAt[seat], { x, ground, size }); },
              tag: (seat, x, y, size, isFull = false) => { if (!s.isGone(seat)) GameTools.tag(ctx, s.name(seat), x, y, size, w, isFull); },
              // 산타 모자를 쓴 사람
              person: (seat, x, ground, size, { pose = 'ready', stride = 0, isLeft = false, turn = 0, alpha = 1, color = s.color(seat) } = {}) => {
                s.mark(seat, x, ground, size);
                if (s.isGone(seat) || alpha <= 0) return;
                ctx.save();
                ctx.globalAlpha *= alpha;
                ctx.translate(x, ground);
                if (isLeft) ctx.scale(-1, 1);
                if (turn) { ctx.translate(0, -size / 2); ctx.rotate(turn); ctx.translate(0, size / 2); }
                GameTools.person(ctx, 0, 0, size, color, stride, pose, Math.max(1, size * 0.02));
                Xmas.hat(ctx, size, pose === 'run' ? stride : null);
                ctx.restore();
              },
              // 처음부터 끝까지 서 있는 자리(참가자 순서). layout(i, n) → { x, y, size }
              place: (seat, layout) => layout(personAt[seat], count),
              blend: (a, b, p) => ({ x: GameKit.mix(a.x, b.x, p), y: GameKit.mix(a.y, b.y, p), size: GameKit.mix(a.size, b.size, p) }),
              // 탈락으로 자리가 비면 남은 사람끼리 다시 모인다. → [{ seat, x, y, size, outMs: 탈락한 뒤 지난 시간(전이면 음수) }]
              slots: layout => {
                const k = Math.max(0, stages.findLastIndex(({ at }) => t >= at)), { at, seats } = stages[k], before = stages[k - 1]?.seats;
                return seats.map((seat, i) => ({
                  seat, outMs: t - made.outAt[seat],
                  ...(before ? s.blend(layout(before.indexOf(seat), before.length), layout(i, seats.length), GameKit.smooth((t - at) / 500)) : s.place(seat, layout))
                }));
              },
              left: () => made.outAt.filter(at => at > t).length
            };
            return GameKit.frame(ctx, w, h, '#16324f', () => {
              ctx.save();
              draw(s);
              ctx.restore();
              ctx.globalAlpha = 1;
              if (showCountdown && winner !== undefined) GameTools.countdown(ctx, 0, 0, w, h, elapsed - (isMoving ? GameKit.INTRO_MS : 0));
              if (winner === undefined) return undefined;
              return GameKit.finale(ctx, w, h, {
                ms: openMs ? (outMs > 0 ? 300 : 0) : t - finishMs, isRevealed, revealedMs: outMs,
                people: winners.map(person => ({ name: participants[person].name, color: GameKit.color(person), from: froms.get(person) || { x: w / 2, ground: h * 0.7, size: h * 0.1 } })),
                carry: size => { Xmas.hat(ctx, size); Xmas.gift(ctx, 0, -size * 1.27, size * 0.36, Xmas.RED); }
              });
            });
          }
        };
      }
    };
  },

  // 비슷한 게임을 묶어 하나로 만든다. 어느 장면이 나올지는 seed로 정해져 모든 화면이 같다.
  scenes: {},
  mix(title, ids) {
    const list = ids.map(id => this.scenes[id]), of = seed => list[Math.floor(GameTools.random(seed ^ 0x51ab3c77)() * list.length)];
    const option = key => list.every(scene => scene[key] === true) ? true : (count, seed) => { const value = of(seed)[key]; return typeof value === 'function' ? value(count, seed) : value; };
    return { title, isXmas: true, sceneTitle: seed => of(seed).title, autoReveal: option('autoReveal'), revealMs: option('revealMs'), durationMs: option('durationMs'), create: game => of(game.seed).create(game) };
  },

  // ---------- 승부 ----------
  // 한 명씩 탈락하는 순서와 때. keep명이 남으면 멈춘다. 많을수록 빨리 지나가고 끝으로 갈수록 뜸을 들인다.
  // isHeld면 마지막 두 명에서 공개를 기다리고, 공개한 뒤 loseMs에 한 명이 탈락한다.
  knockout(count, random, { keep = 1, isHeld = false, loseMs = 1100, openMs = 2300, pace = 3000 } = {}) {
    const order = GameKit.shuffle(Array.from({ length: count }, (_, i) => i), random), outAt = Array(count).fill(Infinity);
    const outs = Math.max(0, count - (isHeld ? 2 : keep)), total = pace * Math.sqrt(outs), gaps = [];
    for (let i = 0; i < outs; i++) gaps.push((1 + 3 / (outs - i)) * (0.7 + random() * 0.6));
    const sum = gaps.reduce((a, b) => a + b, 0), stages = [{ at: 0, seats: Array.from({ length: count }, (_, i) => i) }];
    let at = 700;
    for (let i = 0; i < outs; i++) {
      at += gaps[i] / sum * total;
      outAt[order[i]] = at;
      const left = count - i - 1;
      if (left <= stages.at(-1).seats.length * 0.6 || (isHeld && left === 2)) stages.push({ at: at + 900, seats: order.slice(i + 1).sort((a, b) => a - b) });
    }
    const winner = order[count - 1], finishMs = count < 2 ? 1500 : isHeld ? at + 3200 : at + 300;
    if (isHeld && count > 1) outAt[order[count - 2]] = finishMs + loseMs;
    return { order, outAt, stages, winner, finishMs, openMs: isHeld ? openMs : 0 };
  },

  // 앞서거니 뒤서거니 나아가다 가끔 넘어진다. at[자리][걸음]은 0~1이고, 마지막 걸음에 이긴 자리만 1이 된다.
  course(count, random, { steps, fall, back }) {
    return this.best(12, () => {
      const at = Array.from({ length: count }, () => [0]), falls = Array.from({ length: count }, () => []), down = Array(count).fill(0);
      let leader = -1, changes = 0, last = 0;
      for (let k = 1; k <= steps; k++) {
        const lead = Math.max(...at.map(list => list[k - 1]));
        for (let i = 0; i < count; i++) {
          const now = at[i][k - 1];
          if (down[i] === 0 && k > 3 && k < steps - 1 && random() < fall) { down[i] = 2; falls[i].push(k); }
          if (down[i] > 0) { down[i]--; at[i].push(Math.max(0, now - back)); }
          else at[i].push(now + 0.5 + random() + (lead - now) * 0.07);
        }
        const top = at.reduce((a, list, i) => list[k] > at[a][k] ? i : a, 0);
        if (top !== leader) { leader = top; changes++; last = k; }
      }
      const goal = at[leader][steps];
      for (const list of at) for (let k = 0; k <= steps; k++) list[k] = list === at[leader] && k === steps ? 1 : Math.min(0.985, list[k] / goal);
      return { at, falls, winner: leader, penalty: count < 2 ? 0 : Math.max(0, steps * 0.85 - last) + Math.max(0, 4 - changes) };
    });
  },
  along: (list, step) => { const k = Math.min(list.length - 1, Math.floor(step)); return GameKit.mix(list[k], list[Math.min(list.length - 1, k + 1)], step - k); },

  // 여러 번 해 보고 penalty가 가장 작은 판을 고른다. 0이면 바로 고른다
  best(tries, make) {
    let best = null;
    for (let i = 0; i < tries && best?.penalty !== 0; i++) { const made = make(); if (made && (!best || made.penalty < best.penalty)) best = made; }
    return best;
  },

  // 1초에 30번 적어 둔 장면(frames) 사이를 이어 k번째 값을 돌려준다.
  STEP: 1 / 30,
  value(frames, t, k) {
    const at = Math.min(frames.length - 1, t / 1000 / this.STEP), i = Math.floor(at), next = frames[Math.min(frames.length - 1, i + 1)];
    return frames[i][k] + (next[k] - frames[i][k]) * (at - i);
  },

  // ---------- 자리 ----------
  // 위쪽 top만큼을 비우고 고르게 선다
  rows: (w, h, { top = 0.1, bottom = 0.03, scale = 0.62, ratio = 1, max = 0.26 } = {}) => (i, n) => {
    const g = GameKit.grid(i, n, w * 0.96, h * (1 - top - bottom), ratio);
    return { x: w * 0.02 + g.x, y: h * top + g.y, size: Math.min(g.w * 0.85, g.h * scale, h * max) };
  },
  // 둥글게 선다. turn: 돈 정도(1이 한 바퀴)
  ring(w, h, turn, n, scale = 1) {
    const a = Math.PI + turn * Math.PI * 2, size = Math.min(h * 0.17, w * 0.17, (w + h) * 1.35 / Math.max(1, n) * 1.15);
    return { x: w / 2 + Math.cos(a) * w * 0.41 * scale, y: h * 0.53 + Math.sin(a) * h * 0.33 * scale + size * 0.45, size };
  },
  label: size => Math.max(9, Math.min(19, size * 0.22)),

  // ---------- 그림 ----------
  // 눈 내리는 밤. ground: 눈밭이 시작되는 높이(0~1). 1이면 하늘뿐이다
  night(ctx, w, h, ms, ground = 1, top = '#0f2342', bottom = '#2f5a80') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, top);
    sky.addColorStop(1, bottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const random = GameTools.random(5);
    for (let i = 0; i < 40; i++) {
      ctx.globalAlpha = 0.35 + Math.sin(ms / 500 + i * 2) * 0.25;
      GameTools.ball(ctx, random() * w, random() * h * Math.min(0.6, ground), 0.8 + random() * 1.1, '#fff');
    }
    ctx.globalAlpha = 1;
    if (ground < 1) this.field(ctx, w, h, h * ground);
  },
  field(ctx, w, h, y) {
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 20; x += 20) ctx.lineTo(x, y + Math.sin(x / w * 7) * h * 0.012);
    ctx.lineTo(w, h);
    ctx.fillStyle = '#c9dcea';
    ctx.fill();
  },
  // 위에서 본 눈밭
  plain(ctx, w, h, seed = 3) {
    ctx.fillStyle = '#c4d8e7';
    ctx.fillRect(0, 0, w, h);
    const random = GameTools.random(seed);
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, w * (0.03 + random() * 0.06), h * 0.012, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? '#d6e5f0' : '#b4ccdd';
      ctx.fill();
    }
  },
  flakes(ctx, w, h, ms, n = 40) {
    const random = GameTools.random(11);
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < n; i++) {
      const x = random() * w, y = random() * h, speed = 0.02 + random() * 0.035, r = 1 + random() * 1.8;
      GameTools.ball(ctx, (x + Math.sin(ms / 900 + i) * 12 + w) % w, (y + ms * speed) % h, r, '#fff');
    }
    ctx.globalAlpha = 1;
  },

  // 발밑이 (0, 0)이고 키가 size인 사람의 머리에 씌운다. stride: 달리는 중이면 그 정도
  hat(ctx, size, stride = null) {
    const isRunning = stride !== null, r = size * 0.13;
    const x = isRunning ? size * 0.126 : 0, y = -size * 0.85 - (isRunning ? Math.abs(Math.cos(stride)) * size * 0.06 : 0) - r * 0.55;
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.quadraticCurveTo(x - r * 0.6, y - r * 1.7, x - r * 1.5, y - r * 1.25);
    ctx.quadraticCurveTo(x + r * 0.4, y - r * 2.3, x + r, y);
    ctx.fillStyle = this.RED;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - r * 0.95, y);
    ctx.lineTo(x + r * 0.95, y);
    ctx.lineWidth = Math.max(1.5, r * 0.5);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    GameTools.ball(ctx, x - r * 1.5, y - r * 1.15, Math.max(1, r * 0.36), '#fff');
  },

  // 선물 상자. (x, y)가 가운데. lid: 뚜껑이 열린 정도(0~1)
  gift(ctx, x, y, size, color = this.RED, lid = 0, ribbon = this.GOLD) {
    const half = size / 2, line = Math.max(1, size * 0.045);
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = 'round';
    ctx.lineWidth = line;
    ctx.strokeStyle = GameTools.INK;
    ctx.fillStyle = color;
    ctx.fillRect(-half * 0.88, -half * 0.35, size * 0.88, size * 0.85);
    ctx.fillStyle = ribbon;
    ctx.fillRect(-size * 0.08, -half * 0.35, size * 0.16, size * 0.85);
    ctx.strokeRect(-half * 0.88, -half * 0.35, size * 0.88, size * 0.85);
    ctx.translate(half * lid * 0.9, -half * 0.45 - size * 0.45 * lid);
    ctx.rotate(lid * 0.7);
    ctx.fillStyle = color;
    ctx.fillRect(-half, -size * 0.13, size, size * 0.26);
    ctx.fillStyle = ribbon;
    ctx.fillRect(-size * 0.08, -size * 0.13, size * 0.16, size * 0.26);
    ctx.strokeRect(-half, -size * 0.13, size, size * 0.26);
    ctx.lineWidth = Math.max(1.5, size * 0.07);
    ctx.strokeStyle = ribbon;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * size * 0.13, -size * 0.22, size * 0.12, size * 0.07, side * 0.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  },

  // 양말. 위쪽 가운데가 (0, 0)이고 길이가 size
  sock(ctx, size, color) {
    ctx.beginPath();
    ctx.moveTo(-size * 0.17, 0);
    ctx.lineTo(size * 0.17, 0);
    ctx.lineTo(size * 0.17, size * 0.5);
    ctx.quadraticCurveTo(size * 0.55, size * 0.6, size * 0.5, size * 0.8);
    ctx.quadraticCurveTo(size * 0.45, size * 0.95, size * 0.1, size * 0.9);
    ctx.quadraticCurveTo(-size * 0.22, size * 0.85, -size * 0.17, size * 0.55);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.strokeStyle = GameTools.INK;
    ctx.stroke();
    GameTools.box(ctx, -size * 0.22, -size * 0.04, size * 0.44, size * 0.2, size * 0.07, '#fff');
  },

  coal(ctx, x, y, r) {
    for (const [dx, dy, k] of [[-0.5, 0.2, 0.6], [0.5, 0.25, 0.55], [0, -0.25, 0.7]]) {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) ctx.lineTo(x + dx * r + Math.cos(i * 1.05 + dx) * r * k, y + dy * r + Math.sin(i * 1.05 + dx) * r * k);
      ctx.closePath();
      ctx.fillStyle = this.COAL;
      ctx.fill();
      ctx.lineWidth = Math.max(1, r * 0.08);
      ctx.strokeStyle = '#59626f';
      ctx.stroke();
    }
  },

  // 전나무. 꼭대기에서 밑동까지가 height
  tree(ctx, x, ground, height, color = '#2c7a50', snow = true) {
    ctx.fillStyle = '#6b4a31';
    ctx.fillRect(x - height * 0.05, ground - height * 0.15, height * 0.1, height * 0.15);
    for (let i = 0; i < 3; i++) {
      const top = ground - height + i * height * 0.22, half = height * (0.18 + i * 0.09), bottom = top + height * 0.42;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half, bottom);
      ctx.lineTo(x - half, bottom);
      ctx.fillStyle = color;
      ctx.fill();
      if (!snow) continue;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half * 0.42, top + height * 0.176);
      ctx.lineTo(x, top + height * 0.13);
      ctx.lineTo(x - half * 0.42, top + height * 0.176);
      ctx.fillStyle = this.SNOW;
      ctx.fill();
    }
  },

  star(ctx, x, y, r, color = '#ffd84d', turn = 0) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = turn - Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  },

  // 눈사람. scarf: 목도리 색
  snowman(ctx, x, ground, size, scarf = this.RED, sway = 0) {
    ctx.save();
    ctx.translate(x, ground);
    ctx.rotate(sway);
    for (const [y, r] of [[-0.27, 0.29], [-0.7, 0.21]]) {
      GameTools.ball(ctx, 0, y * size, r * size + Math.max(1, size * 0.02), GameTools.INK);
      GameTools.ball(ctx, 0, y * size, r * size, '#fbfdff');
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, size * 0.085);
    ctx.strokeStyle = scarf;
    ctx.beginPath();
    ctx.moveTo(-size * 0.17, -size * 0.53);
    ctx.lineTo(size * 0.17, -size * 0.53);
    ctx.lineTo(size * 0.2, -size * 0.36);
    ctx.stroke();
    for (const side of [-1, 1]) GameTools.ball(ctx, side * size * 0.075, -size * 0.75, Math.max(1, size * 0.026), GameTools.INK);
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.71);
    ctx.lineTo(size * 0.17, -size * 0.67);
    ctx.lineTo(0, -size * 0.65);
    ctx.fillStyle = '#ee7f2d';
    ctx.fill();
    ctx.restore();
  },

  // 루돌프가 끄는 썰매. (x, y)는 썰매 바닥의 가운데, 오른쪽으로 난다
  sleigh(ctx, x, y, size, color, ms, isLeft = false) {
    ctx.save();
    ctx.translate(x, y + Math.sin(ms / 220) * size * 0.05);
    if (isLeft) ctx.scale(-1, 1);
    ctx.lineCap = ctx.lineJoin = 'round';
    const line = (width, stroke, ...points) => { ctx.beginPath(); for (const [px, py] of points) ctx.lineTo(px * size, py * size); ctx.lineWidth = Math.max(1, width * size); ctx.strokeStyle = stroke; ctx.stroke(); };
    line(0.025, '#e6c88a', [0.4, -0.25], [1, -0.3]);
    const kick = Math.sin(ms / 90) * 0.1;
    for (const [px, k] of [[0.8, kick], [1.1, -kick]]) line(0.06, '#8a5a34', [px, -0.25], [px + k, -0.02]);
    ctx.beginPath();
    ctx.ellipse(size * 0.95, -size * 0.32, size * 0.24, size * 0.11, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#a06c40';
    ctx.fill();
    line(0.1, '#a06c40', [1.12, -0.36], [1.24, -0.56]);
    line(0.035, '#e6c88a', [1.22, -0.62], [1.14, -0.82], [1.05, -0.84]);
    line(0.035, '#e6c88a', [1.24, -0.62], [1.28, -0.84]);
    GameTools.ball(ctx, size * 1.28, -size * 0.58, size * 0.09, '#a06c40');
    GameTools.ball(ctx, size * 1.37, -size * 0.57, Math.max(1.5, size * 0.05), '#ff3b2f');
    ctx.beginPath();
    ctx.moveTo(-size * 0.5, -size * 0.5);
    ctx.quadraticCurveTo(-size * 0.45, -size * 0.05, -size * 0.2, -size * 0.05);
    ctx.lineTo(size * 0.3, -size * 0.05);
    ctx.quadraticCurveTo(size * 0.5, -size * 0.1, size * 0.45, -size * 0.35);
    ctx.lineTo(-size * 0.1, -size * 0.25);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.strokeStyle = GameTools.INK;
    ctx.stroke();
    line(0.04, '#f0d9a0', [-0.45, 0.05], [0.4, 0.05], [0.52, -0.05]);
    ctx.restore();
  },

  // 산타. 발밑이 (x, y)
  santa(ctx, x, y, size, pose = 'ready') {
    ctx.save();
    ctx.translate(x, y);
    GameTools.person(ctx, 0, 0, size, this.RED, 0, pose, Math.max(1, size * 0.02));
    GameTools.ball(ctx, 0, -size * 0.85, size * 0.125, '#f5cfae');
    ctx.beginPath();
    ctx.arc(0, -size * 0.82, size * 0.13, 0, Math.PI);
    ctx.fillStyle = '#fff';
    ctx.fill();
    this.hat(ctx, size);
    ctx.restore();
  },

  // 굴뚝 있는 집. 바닥의 가운데가 (x, ground), 너비가 size. 굴뚝 입구는 chimney(…)가 알려 준다
  house(ctx, x, ground, size, color, isLit = true) {
    const top = ground - size * 0.45;
    ctx.fillStyle = '#8f4b3a';
    ctx.fillRect(x + size * 0.14, ground - size * 0.88, size * 0.2, size * 0.4);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + size * 0.11, ground - size * 0.92, size * 0.26, size * 0.07);
    ctx.fillStyle = color;
    ctx.fillRect(x - size * 0.38, top, size * 0.76, size * 0.45);
    ctx.beginPath();
    ctx.moveTo(x - size * 0.5, top);
    ctx.lineTo(x, ground - size * 0.82);
    ctx.lineTo(x + size * 0.5, top);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.fillStyle = isLit ? '#ffe48a' : '#3b4654';
    for (const side of [-1, 1]) ctx.fillRect(x + side * size * 0.19 - size * 0.08, top + size * 0.12, size * 0.16, size * 0.16);
  },
  chimney: (x, ground, size) => ({ x: x + size * 0.24, y: ground - size * 0.92 })
};
