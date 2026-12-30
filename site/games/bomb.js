// 폭탄 돌리기. 둘러선 사람들이 폭탄을 서로 던지고, 터질 때 들고 있던 사람이 탈락한다.
// 인원이 많으면 폭탄도 여러 개라, 50명이어도 여덟 판쯤이면 한 명이 남는다.
const BombPass = {
  GATHER_MS: 700, BOOM_MS: 1000,

  plan: GameKit.memo((count, seed) => {
    const random = GameTools.random(seed), rounds = [];
    let left = GameKit.shuffle(Array.from({ length: count }, (_, i) => i), random), at = 0;
    const first = [...left];
    while (left.length > 1) {
      const n = left.length, bombs = n <= 3 ? 1 : Math.max(1, Math.min(n - 2, Math.round(n * (0.3 + random() * 0.1))));
      const victims = GameKit.shuffle([...left], random).slice(0, bombs), passMs = (n === 2 ? 5200 : n <= 4 ? 3600 : 2600) + random() * 900;
      // 터질 사람부터 거꾸로, 누가 누구에게 받았는지 정한다.
      const paths = victims.map(victim => {
        const holders = [victim], passes = (n === 2 ? 7 : 5) + Math.floor(random() * 4);
        for (let i = 0; i < passes; i++) {
          const others = left.filter(seat => seat !== holders[0]);
          holders.unshift(others[Math.floor(random() * others.length)]);
        }
        const weights = holders.map(() => 0.5 + random()), total = weights.reduce((sum, v) => sum + v, 0);
        let sum = 0;
        const times = weights.map(v => { const start = sum / total; sum += v; return start; });   // 저마다 폭탄을 받은 때(0~1)
        return { holders, times };
      });
      rounds.push({ start: at, left, victims, paths, passMs });
      at += BombPass.GATHER_MS + passMs + BombPass.BOOM_MS;
      left = left.filter(seat => !victims.includes(seat));
    }
    return { rounds, first, winner: left[0], finishMs: rounds.length ? at : 1200 };
  }),

  // n명이 둥글게 선 자리(-1~1). 많으면 여러 겹으로 선다.
  spot(i, n) {
    if (n === 1) return { x: 0, y: 0 };
    const rings = n <= 10 ? [[n, 0.86]] : n <= 30 ? [[Math.ceil(n * 0.64), 0.94], [n - Math.ceil(n * 0.64), 0.5]]
      : [[Math.ceil(n * 0.5), 0.97], [Math.ceil(n * 0.32), 0.64], [n - Math.ceil(n * 0.5) - Math.ceil(n * 0.32), 0.3]];
    for (const [size, radius] of rings) {
      if (i < size) { const a = i / size * Math.PI * 2 - Math.PI / 2 + (n === 2 ? Math.PI / 2 : 0); return { x: Math.cos(a) * radius, y: Math.sin(a) * radius }; }
      i -= size;
    }
    return { x: 0, y: 0 };
  },

  drawBomb(ctx, x, y, r, danger, ms) {
    const pulse = 1 + Math.sin(ms / (90 - danger * 55)) * 0.1 * (0.4 + danger);
    GameTools.ball(ctx, x, y, r * pulse * 1.12, danger > 0.6 && Math.sin(ms / 45) > 0 ? '#ff5a46' : '#f4b942');
    GameTools.ball(ctx, x, y, r * pulse, '#1b2430');
    GameTools.ball(ctx, x - r * 0.35, y - r * 0.35, r * 0.2, '#ffffffa0');
    ctx.beginPath();
    ctx.moveTo(x + r * 0.6, y - r * 0.7);
    ctx.quadraticCurveTo(x + r * 0.9, y - r * 1.5, x + r * 1.3, y - r * 1.3);
    ctx.lineWidth = Math.max(1.5, r * 0.18);
    ctx.strokeStyle = '#e6c88a';
    ctx.stroke();
    GameTools.ball(ctx, x + r * 1.3, y - r * 1.3, r * (0.25 + Math.abs(Math.sin(ms / 40)) * 0.2), '#ffd23f');
  },

  create({ participants, winner, seed }) {
    const count = participants.length, plan = this.plan(count, seed), { rounds, finishMs } = plan;
    const personAt = GameKit.seat(count, seed, winner, plan.winner), { INTRO_MS, clamp, smooth, mix } = GameKit;

    return {
      draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
        const t = Math.max(0, elapsed - INTRO_MS), shownMs = elapsed + (isRevealed ? revealedMs : 0);
        const k = rounds.length ? Math.max(0, rounds.findLastIndex(({ start }) => t >= start)) : -1, round = rounds[k];
        const inRound = round ? t - round.start : 0, pass = round ? clamp((inRound - this.GATHER_MS) / round.passMs) : 0;
        const boomMs = round ? inRound - this.GATHER_MS - round.passMs : -1, isOut = GameKit.isOut(isRevealed, revealedMs);
        const isBoom = boomMs >= 0;

        return GameKit.frame(ctx, w, h, '#3b2f4a', () => {
          const shake = isBoom && boomMs < 350 ? Math.sin(boomMs / 14) * 6 * (1 - boomMs / 350) : 0;
          ctx.translate(shake, shake * 0.6);
          ctx.beginPath();
          ctx.ellipse(w / 2, h * 0.55, w * 0.49, h * 0.44, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#54436a';
          ctx.fill();
          const sizeFor = n => Math.min(h * 0.2, w * 0.2, Math.sqrt(w * h * 0.6 / Math.max(n, 3)) * 0.62);
          const place = (i, n) => { const s = this.spot(i, n), size = sizeFor(n); return { x: w / 2 + s.x * (w * 0.46 - size * 0.25), y: h * 0.56 + s.y * (h * 0.4 - size * 0.4) + size * 0.5, size }; };
          const placeIn = (list, seat) => place(list.indexOf(seat), list.length);

          const now = round ? round.left : plan.first, spots = new Map();
          for (const seat of now) {
            const person = personAt[seat], to = placeIn(now, seat);
            const from = k > 0 ? placeIn(rounds[k - 1].left, seat) : place(person, count);
            const near = k > 0 ? smooth(inRound / (this.GATHER_MS - 100)) : winner === undefined ? 0 : smooth(elapsed / (INTRO_MS - 200));
            const out = isBoom && round.victims.includes(seat) ? clamp(boomMs / 800) : 0;
            spots.set(seat, { seat, person, x: mix(from.x, to.x, near), y: mix(from.y, to.y, near), size: mix(from.size, to.size, near), out, isMoving: near > 0 && near < 1, isLeft: to.x < from.x });
          }

          // 폭탄마다 지금 누가 들었는지, 날아가는 중인지
          const bombs = round && !isBoom && inRound > this.GATHER_MS ? round.paths.map(({ holders, times }) => {
            const j = times.findLastIndex(time => pass >= time), at = spots.get(holders[j]), before = j > 0 ? spots.get(holders[j - 1]) : null;
            const hand = spot => ({ x: spot.x, y: spot.y - spot.size * 1.12 });
            const fly = before ? clamp((pass - times[j]) * round.passMs / 230) : 1, to = hand(at), from = before ? hand(before) : to;
            const lift = Math.min(h * 0.16, Math.hypot(to.x - from.x, to.y - from.y) * 0.35);
            return { seat: holders[j], isHeld: fly >= 1, x: mix(from.x, to.x, fly), y: mix(from.y, to.y, fly) - Math.sin(fly * Math.PI) * lift, r: at.size * 0.16 };
          }) : [];
          const held = new Set(bombs.filter(b => b.isHeld).map(b => b.seat)), isGone = person => isOut && person === winner;
          const list = [...spots.values()].sort((a, b) => a.y - b.y);
          for (const { seat, person, x, y, size, out, isMoving, isLeft } of list) {
            if (isGone(person) || out >= 1) continue;
            ctx.save();
            ctx.globalAlpha = 1 - out;
            ctx.translate(x + (held.has(seat) ? Math.sin(shownMs / 24) * size * 0.025 : 0), y - out * size * 1.4);
            if (isMoving && isLeft) ctx.scale(-1, 1);
            if (out > 0) { ctx.translate(0, -size / 2); ctx.rotate(out * 7); ctx.translate(0, size / 2); }
            GameTools.person(ctx, 0, 0, size, out > 0 ? '#2a2f36' : GameKit.color(person), seat + shownMs / 80, isMoving ? 'run' : held.has(seat) || out > 0 ? 'cheer' : 'ready', Math.max(1, size * 0.02));
            ctx.restore();
          }
          // 이름은 머리 위에 폭탄이 오므로 발밑에 쓴다.
          for (const { seat, person, x, y, size, out } of list) {
            if (isGone(person) || out >= 1) continue;
            ctx.globalAlpha = 1 - out;
            const tagSize = Math.max(9, Math.min(20, size * 0.24));
            GameTools.tag(ctx, participants[person].name, x, y + tagSize * 0.75, held.has(seat) ? tagSize * 1.15 : tagSize, w, list.length <= 10);
          }
          ctx.globalAlpha = 1;
          for (const { x, y, r } of bombs) this.drawBomb(ctx, x, y, Math.max(6, r), pass ** 2, shownMs);

          if (isBoom && boomMs < 700) {
            const p = boomMs / 700;
            for (const seat of round.victims) {
              const { x, y, size } = spots.get(seat);
              GameTools.light(ctx, x, y - size * 0.6, size * (0.6 + p * 1.5), 0.35, (1 - p) * 0.95);
              for (let i = 0; i < 9; i++) {
                const a = i * 0.7 + seat;
                ctx.globalAlpha = 1 - p;
                GameTools.ball(ctx, x + Math.cos(a) * size * p * 1.1, y - size * 0.6 + Math.sin(a) * size * p * 1.1, size * 0.13 * (1 - p * 0.5), i % 2 ? '#ff7a3d' : '#6b6470');
              }
              ctx.globalAlpha = 1;
            }
          }

          GameKit.badge(ctx, `남은 사람 ${isBoom ? round.left.length - round.victims.length : now.length}명`);
          if (round && t > 0) {
            const big = Math.min(w, h) * 0.12, isLast = round.left.length === 2;
            if (bombs.length) GameKit.badge(ctx, `폭탄 ${bombs.length}개`, 8, 40);
            if (isLast) GameKit.pop(ctx, w, h * 0.13, '마지막 두 명!', big * 0.8, inRound, this.GATHER_MS + 900);
            GameKit.pop(ctx, w, h * 0.5, '펑!', big * 1.7, boomMs, 700);
          }
          if (winner === undefined) return undefined;
          const at = list.find(({ person }) => person === winner);
          return GameKit.finale(ctx, w, h, { ms: t - finishMs, isRevealed, revealedMs, name: participants[winner].name, color: GameKit.color(winner), from: { x: at.x, ground: at.y, size: at.size } });
        });
      }
    };
  }
};

GAMES.bomb = {
  title: '폭탄 돌리기',
  autoReveal: true,
  revealMs: GameKit.REVEAL_MS,
  durationMs: (count, seed) => GameKit.INTRO_MS + BombPass.plan(count, seed).finishMs + GameKit.OUTRO_MS,
  create: game => BombPass.create(game)
};
