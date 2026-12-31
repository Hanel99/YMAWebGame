// 폭탄 돌리기. 둘러선 사람들이 폭탄을 서로 던지고, 터질 때 들고 있던 사람이 탈락한다.
// 인원이 많으면 폭탄도 여러 개라, 50명이어도 여덟 판쯤이면 한 명이 남는다.
// 마지막 두 명의 판은 도중에 불이 꺼져 폭탄이 보이지 않는다. 그대로 기다리다가, 공개하면 터지고 살아남은 사람이 나온다.
const BombPass = {
  GATHER_MS: 700, BOOM_MS: 1000,
  DARK_AT: 0.5,        // 마지막 판에서 불이 꺼지는 때(0~1). 그 뒤로도 폭탄은 몇 번 더 오간다
  FUSE_MS: 500,        // 공개한 뒤 터지기까지
  SMOKE_MS: 1500,      // 터진 뒤 연기가 걷히고 당첨자가 나오기까지

  plan: GameKit.memo((count, seed) => {
    const random = GameTools.random(seed), rounds = [];
    let left = GameKit.shuffle(Array.from({ length: count }, (_, i) => i), random), at = 150 - BombPass.GATHER_MS;   // 첫 판은 처음부터 둘러서 있다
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
      at += BombPass.GATHER_MS + passMs + (n === 2 ? 0 : BombPass.BOOM_MS);   // 마지막 판은 터지기 직전까지만 센다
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
    const personAt = GameKit.seat(count, seed, winner, plan.winner), { clamp, smooth, mix } = GameKit, START_MS = GameTools.COUNTDOWN_MS;
    const inOrder = list => [...list].sort((a, b) => personAt[a] - personAt[b]);   // 남은 사람끼리는 늘 참가자 순서로 둘러선다

    return {
      draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
        const isHeld = rounds.length > 0, played = Math.max(0, elapsed - START_MS), t = isHeld ? Math.min(finishMs, played) : played;
        const isWaiting = isHeld && !isRevealed && t >= finishMs, shownMs = isWaiting ? performance.now() : elapsed + (isRevealed ? revealedMs : 0);
        const k = rounds.length ? Math.max(0, rounds.findLastIndex(({ start }) => t >= start)) : -1, round = rounds[k];
        const inRound = round ? t - round.start : 0, pass = round ? clamp((inRound - this.GATHER_MS) / round.passMs) : 0;
        const isLast = round?.left.length === 2, outMs = isHeld ? Math.max(0, revealedMs - this.FUSE_MS - this.SMOKE_MS) : revealedMs;
        const boomMs = !round ? -1 : isLast ? (isRevealed ? revealedMs - this.FUSE_MS : -1) : inRound - this.GATHER_MS - round.passMs, isOut = GameKit.isOut(isRevealed, outMs);
        const dark = isLast && boomMs < 200 ? smooth((pass - this.DARK_AT) * round.passMs / 450) : 0;   // 불이 꺼진 정도
        const isBoom = boomMs >= 0;

        if (round) Sfx.events('throw', round.paths.flatMap(({ times }) => times.slice(1)).map(time => time * round.passMs), inRound < this.GATHER_MS ? -1 : pass * round.passMs);
        Sfx.events('boom', [0], boomMs);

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

          const now = inOrder(round ? round.left : plan.first), before = k > 0 ? inOrder(rounds[k - 1].left) : now, spots = new Map();
          for (const seat of now) {
            const person = personAt[seat], to = placeIn(now, seat);
            const from = placeIn(before, seat);
            const near = k > 0 ? smooth(inRound / (this.GATHER_MS - 100)) : 1;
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
          const held = new Set(bombs.filter(b => b.isHeld && dark < 0.6).map(b => b.seat)), isGone = person => isOut && person === winner;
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

          // 불이 꺼지면 두 사람의 그림자와 이름, 가운데서 타는 심지만 보인다.
          if (dark > 0) {
            ctx.globalAlpha = dark;
            ctx.fillStyle = '#0d0a14';
            ctx.fillRect(-10, -10, w + 20, h + 20);
            for (const { seat, person, x, y, size } of list) {
              GameTools.figure(ctx, x + Math.sin(shownMs / 24 + seat) * size * 0.015, y, size, '#3a3050', 0, 'ready', 0);
              GameTools.tag(ctx, participants[person].name, x, y + 16, Math.max(9, Math.min(20, size * 0.24)), w, true);
            }
            const flicker = 0.75 + Math.sin(shownMs / 47) * 0.15 + Math.sin(shownMs / 19) * 0.1, spark = Math.min(w, h) * 0.12 * flicker * (isRevealed ? 1.5 : 1);
            GameTools.light(ctx, w / 2, h * 0.5, spark, 0.12, 0.9 * dark);
            GameKit.pop(ctx, w, h * 0.24, '폭탄은 누구에게?', Math.min(w, h) * 0.1, (pass - this.DARK_AT) * round.passMs - 300);
            ctx.globalAlpha = 1;
          }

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

          // 마지막 폭탄은 온 화면이 번쩍이고 연기로 덮였다가 걷힌다.
          if (isLast && isBoom && boomMs < this.SMOKE_MS) {
            const smoke = 1 - smooth((boomMs - 450) / 850), puffs = GameTools.random(seed);
            ctx.globalAlpha = smoke;
            ctx.fillStyle = '#8d8794';
            ctx.fillRect(-10, -10, w + 20, h + 20);
            for (let i = 0; i < 26; i++) {
              ctx.globalAlpha = smoke * 0.5;
              GameTools.ball(ctx, puffs() * w, puffs() * h - boomMs * 0.03, Math.min(w, h) * (0.1 + puffs() * 0.14), i % 2 ? '#a7a1ad' : '#736d7b');
            }
            ctx.globalAlpha = clamp(1 - boomMs / 400);
            ctx.fillStyle = '#fff3c4';
            ctx.fillRect(-10, -10, w + 20, h + 20);
            ctx.globalAlpha = 1;
          }

          GameKit.badge(ctx, `남은 사람 ${isBoom ? round.left.length - round.victims.length : now.length}명`);
          if (round && t > 0) {
            const big = Math.min(w, h) * 0.12;
            if (bombs.length) GameKit.badge(ctx, `폭탄 ${bombs.length}개`, 8, 40);
            if (isLast) GameKit.pop(ctx, w, h * 0.13, '마지막 두 명!', big * 0.8, inRound, this.GATHER_MS + 900);
            GameKit.pop(ctx, w, h * 0.5, '펑!', big * (isLast ? 2.4 : 1.7), boomMs, isLast ? 1000 : 700);
          }
          if (winner === undefined) return undefined;
          GameTools.countdown(ctx, 0, 0, w, h, elapsed);
          const at = list.find(({ person }) => person === winner);
          return GameKit.finale(ctx, w, h, { ms: isHeld ? Math.min(boomMs - 1000, 500) : t - finishMs, isRevealed, revealedMs: outMs, name: participants[winner].name, color: GameKit.color(winner), from: { x: at.x, ground: at.y, size: at.size } });
        });
      }
    };
  }
};

GAMES.bomb = {
  title: '폭탄 돌리기',
  autoReveal: count => count < 2,   // 혼자면 터질 폭탄이 없다
  revealMs: count => count < 2 ? GameKit.REVEAL_MS : BombPass.FUSE_MS + BombPass.SMOKE_MS + 1300,
  durationMs: (count, seed) => GameTools.COUNTDOWN_MS + BombPass.plan(count, seed).finishMs + (count < 2 ? GameKit.OUTRO_MS : 0),
  create: game => BombPass.create(game)
};
