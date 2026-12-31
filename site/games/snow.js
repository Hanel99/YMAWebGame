// 눈싸움 배틀로얄. 눈덩이를 맞으면 눈사람이 된다. 눈보라가 점점 좁혀 오고, 끝까지 남은 한 명이 이긴다.
// 싸우는 계산은 모든 기기에서 같아야 하므로 사칙연산과 Math.sqrt만 쓴다. (처음 안전한 곳의 반지름이 1이다.)
const SnowFight = {
  STEP: 1 / 60,
  LENGTH: [18, 45],
  CALM: 5,           // 이만큼 지나면 눈보라가 좁혀 온다
  BALL_SPEED: 1.15,

  createSim(count, seed) {
    const random = GameTools.random(seed), sizeFor = left => Math.min(0.075, 0.34 / Math.sqrt(left));
    const shrinkTime = 16 + Math.min(count, 50) * 0.38, lives = 3;
    const people = [];
    for (let id = 0; id < count; id++) {
      let best = null;
      for (let i = 0; i < 40; i++) {
        const x = (random() * 2 - 1) * 0.86, y = (random() * 2 - 1) * 0.86;
        if (x * x + y * y > 0.74) continue;
        const room = people.reduce((min, c) => Math.min(min, (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y)), 9);
        if (!best || room > best.room) best = { x, y, room };
      }
      const { x, y } = best || { x: 0, y: 0 };
      people.push({ id, x, y, px: x, py: y, vx: 0, vy: 0, dir: 1, life: lives, side: random() < 0.5 ? 1 : -1, turnAt: 0, target: null, lookAt: 0, throwAt: 0.4 + random() * 1.4, thrownAt: -9, hurtAt: -9, coldAt: 0, outAt: -1, kills: 0 });
    }
    let alive = [...people];

    const hurt = (person, by) => {
      const now = sim.time;
      person.life--;
      person.hurtAt = now;
      if (person.life > 0 || alive.length === 1) return;
      person.outAt = now;
      alive = alive.filter(other => other !== person);
      if (by >= 0) people[by].kills++;
      sim.feed.unshift({ by, who: person.id, at: now });
      if (alive.length === 1) sim.winner = alive[0].id;
    };

    const sim = {
      r: sizeFor(count), lives, people, balls: [], time: 0, radius: 1, winner: count === 1 ? 0 : null, feed: [], splats: [],
      get left() { return alive.length; },

      step() {
        const dt = SnowFight.STEP, now = sim.time += dt;
        for (const a of people) { a.px = a.x; a.py = a.y; }
        for (const b of sim.balls) { b.px = b.x; b.py = b.y; }
        if (sim.winner !== null) { sim.balls = []; return; }
        const p = Math.max(0, Math.min(1, (now - SnowFight.CALM) / shrinkTime));
        sim.radius = 1 - 0.94 * p;
        // 자리가 넓어지면 사람이 조금씩 커져, 몇 명 안 남아도 잘 보인다.
        const r = sim.r += (sizeFor(alive.length) - sim.r) * dt * 0.5;

        for (const a of alive) {
          if (now >= a.lookAt || !a.target || a.target.outAt >= 0) {
            a.target = null;
            let near = 99;
            for (const other of alive) {
              if (other === a) continue;
              const d = (other.x - a.x) * (other.x - a.x) + (other.y - a.y) * (other.y - a.y);
              if (d < near && (random() < 0.7 || !a.target)) { near = d; a.target = other; }
            }
            a.lookAt = now + 0.6 + random();
          }
          if (now >= a.turnAt) { a.side = random() < 0.5 ? 1 : -1; a.turnAt = now + 0.5 + random() * 1.3; }
          const dx = a.target.x - a.x, dy = a.target.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1e-6, nx = dx / d, ny = dy / d;
          // 알맞은 거리를 지키며 옆으로 피해 다닌다.
          const ideal = Math.min(0.42, sim.radius * 0.8), close = Math.max(-1, Math.min(1, (d - ideal) * 5));
          let mx = nx * close - ny * a.side * 0.9, my = ny * close + nx * a.side * 0.9;
          const far = Math.sqrt(a.x * a.x + a.y * a.y), edge = (far / sim.radius - 0.75) * 4;
          if (edge > 0 && far > 0) { mx -= a.x / far * Math.min(edge, 3) * 1.4; my -= a.y / far * Math.min(edge, 3) * 1.4; }
          for (const other of alive) {
            const ox = a.x - other.x, oy = a.y - other.y, dd = ox * ox + oy * oy;
            if (other !== a && dd < 6 * r * r && dd > 0) { const o = Math.sqrt(dd); mx += ox / o * 0.8; my += oy / o * 0.8; }
          }
          const m = Math.max(1, Math.sqrt(mx * mx + my * my)), speed = now - a.hurtAt < 0.35 ? 0.05 : 0.24;
          a.vx += (mx / m * speed - a.vx) * dt * 7;
          a.vy += (my / m * speed - a.vy) * dt * 7;
          a.x += a.vx * dt;
          a.y += a.vy * dt;
          a.dir = dx < 0 ? -1 : 1;

          if (now >= a.throwAt && d < 1.1) {
            const lead = d / SnowFight.BALL_SPEED * (0.4 + random() * 0.9), miss = 0.04 + d * 0.2;
            const tx = dx + a.target.vx * lead + (random() - 0.5) * miss * 2, ty = dy + a.target.vy * lead + (random() - 0.5) * miss * 2;
            const t = Math.sqrt(tx * tx + ty * ty) || 1;
            sim.balls.push({ by: a.id, x: a.x, y: a.y, px: a.x, py: a.y, vx: tx / t * SnowFight.BALL_SPEED, vy: ty / t * SnowFight.BALL_SPEED, age: 0, last: (t + 0.12) / SnowFight.BALL_SPEED });
            a.thrownAt = now;
            a.throwAt = now + 1.1 + random() * 1.3;
          }
        }

        sim.balls = sim.balls.filter(b => {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.age += dt;
          const reach = r * 0.95;
          const hit = alive.find(a => a.id !== b.by && (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y) < reach * reach);
          if (hit && sim.winner === null) hurt(hit, b.by);
          if (hit || b.age > b.last) {
            sim.splats.unshift({ x: b.x, y: b.y, at: now });
            if (sim.splats.length > 40) sim.splats.pop();
            return false;
          }
          return true;
        });

        // 눈보라 속에 있으면 조금씩 언다.
        for (const a of [...alive]) {
          if (a.x * a.x + a.y * a.y <= sim.radius * sim.radius) { a.coldAt = now + 1.1; continue; }
          if (now < a.coldAt || sim.winner !== null) continue;
          a.coldAt = now + 1.1;
          hurt(a, -1);
        }
      }
    };
    return sim;
  },

  plan: GameKit.memo((count, seed) => GameKit.pickSim(SnowFight.createSim, count, seed, SnowFight.STEP, SnowFight.LENGTH)),
  finishMs(count, seed) { return GameKit.slowLength(this.plan(count, seed).steps * this.STEP * 1000); },

  drawSnowman(ctx, x, ground, size, color, p) {
    const pop = 0.4 + 0.6 * GameKit.smooth(p);
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.strokeStyle = '#8fa9bb';
    for (const [y, r] of [[0.27, 0.27], [0.66, 0.19]]) {
      ctx.beginPath();
      ctx.arc(x, ground - size * y * pop, size * r * pop, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.stroke();
    }
    const face = ground - size * 0.68 * pop;
    for (const side of [-1, 1]) GameTools.ball(ctx, x + side * size * 0.07, face, size * 0.025, GameTools.INK);
    GameTools.box(ctx, x - size * 0.17, ground - size * 0.53 * pop, size * 0.34, size * 0.07, size * 0.03, color);  // 목도리로 누구였는지 남긴다
  },

  create({ participants, winner, seed }) {
    const count = participants.length, plan = this.plan(count, seed), STEP_MS = this.STEP * 1000, { INTRO_MS, START_MS, clamp, mix } = GameKit;
    const sim = this.createSim(count, plan.simSeed), finish = plan.steps * STEP_MS, finishMs = this.finishMs(count, seed);
    const personAt = GameKit.seat(count, seed, winner, plan.winner), waiting = sim.people.map(({ x, y }) => ({ x, y }));
    let steps = 0;

    return {
      draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
        const runMs = elapsed - START_MS, shownMs = elapsed + (isRevealed ? revealedMs : 0), simMs = GameKit.slowTime(shownMs - START_MS, finish);
        const target = Math.ceil(simMs / STEP_MS - 1e-6);
        while (steps < target && steps < plan.steps + 120) { sim.step(); steps++; }
        const part = clamp(1 - (steps - simMs / STEP_MS)), move = GameKit.smooth(elapsed / (INTRO_MS - 300));

        return GameKit.frame(ctx, w, h, '#6d8aa0', () => {
          const unit = Math.min(w, h) * 0.45 / mix(1, sim.radius, 0.6), size = sim.r * unit * 2.5;
          const toX = x => w / 2 + x * unit, toY = y => h / 2 + h * 0.02 + y * unit;
          ctx.beginPath();
          ctx.arc(toX(0), toY(0), sim.radius * unit, 0, Math.PI * 2);
          ctx.fillStyle = '#e6f0f6';
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#3f7fb5';
          ctx.stroke();
          for (const { x, y, at } of sim.splats) {
            ctx.globalAlpha = clamp(1 - (sim.time - at) / 3) * 0.7;
            GameTools.ball(ctx, toX(x), toY(y), unit * 0.02, '#b8cedd');
          }
          ctx.globalAlpha = 1;

          const isOut = GameKit.isOut(isRevealed, revealedMs), isWalking = elapsed > 0 && elapsed < INTRO_MS;
          const spots = sim.people.map(a => {
            const person = personAt[a.id], from = waiting[person];
            const x = elapsed < INTRO_MS ? mix(from.x, a.x, move) : mix(a.px, a.x, part), y = elapsed < INTRO_MS ? mix(from.y, a.y, move) : mix(a.py, a.y, part);
            return { a, person, x: toX(x), y: toY(y) + size * 0.4, isGone: isOut && person === winner };
          }).sort((p, q) => p.y - q.y);
          for (const { a, person, x, y, isGone } of spots) {
            if (isGone) continue;
            if (a.outAt >= 0) {
              ctx.globalAlpha = 1 - 0.35 * clamp((sim.time - a.outAt - 1) / 2);
              this.drawSnowman(ctx, x, y, size, GameKit.color(person), (sim.time - a.outAt) / 0.3);
              ctx.globalAlpha = 1;
              continue;
            }
            const isRunning = isWalking || (runMs > 0 && sim.winner === null), throwing = sim.time - a.thrownAt < 0.18, isHurt = sim.time - a.hurtAt < 0.3;
            ctx.save();
            ctx.translate(x + (isHurt ? Math.sin(shownMs / 15) * size * 0.06 : 0), y);
            if (a.dir < 0) ctx.scale(-1, 1);
            if (throwing) ctx.rotate(0.22);
            GameTools.person(ctx, 0, 0, size, isHurt ? '#ffffff' : GameKit.color(person), a.id + shownMs / 85, isRunning ? 'run' : 'ready', Math.max(1, size * 0.03));
            ctx.restore();
          }
          for (const b of sim.balls) {
            const x = mix(b.px, b.x, part), y = mix(b.py, b.y, part), up = Math.sin(clamp(b.age / b.last) * Math.PI) * unit * 0.05 + size * 0.2;
            GameTools.ball(ctx, toX(x), toY(y) + size * 0.3, unit * 0.014, '#8fa9bb80');
            GameTools.ball(ctx, toX(x), toY(y) - up, Math.max(3, unit * 0.021), '#7f9bb0');
            GameTools.ball(ctx, toX(x), toY(y) - up, Math.max(2, unit * 0.017), '#fff');
          }
          const tagSize = Math.max(9, Math.min(18, size * 0.27));
          for (const { a, person, x, y, isGone } of spots) {
            if (a.outAt >= 0 || isGone) continue;
            GameTools.tag(ctx, participants[person].name, x, y - size * (1.2 + GameTools.hatRoom), tagSize, w, sim.left <= 8);
            for (let i = 0; i < sim.lives; i++) GameTools.ball(ctx, x + (i - (sim.lives - 1) / 2) * tagSize * 0.6, y + tagSize * 0.45, tagSize * 0.22, i < a.life ? '#e0453a' : '#9db2c0');
          }

          // 휘몰아치는 눈. 안전한 곳 밖에서 더 세다.
          const flakes = GameTools.random(33);
          ctx.strokeStyle = '#ffffffb0';
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i < 130; i++) {
            const speed = 0.15 + flakes() * 0.25, x = (flakes() + shownMs / 1000 * speed) % 1 * w, y = (flakes() + shownMs / 1000 * speed * 0.45) % 1 * h;
            const d = Math.hypot(x - toX(0), y - toY(0)) / unit;
            if (d < sim.radius && i % 6) continue;
            ctx.moveTo(x, y);
            ctx.lineTo(x - (d < sim.radius ? 2 : 13), y - (d < sim.radius ? 1 : 6));
          }
          ctx.stroke();

          const best = sim.people.reduce((top, a) => a.outAt < 0 && a.kills > (top?.kills || 2) ? a : top, null);
          Sfx.events('snow', sim.people.map(({ hurtAt }) => hurtAt * 1000), sim.time * 1000);
          Sfx.events('out', sim.feed.map(({ at }) => at * 1000), sim.time * 1000);
          GameKit.badge(ctx, `남은 사람 ${sim.left}명`);
          if (best) GameKit.badge(ctx, `${participants[personAt[best.id]].name} ${best.kills}명 처치`, 8, 40);
          GameKit.feed(ctx, w, h, sim.feed, sim.time, id => participants[personAt[id]].name, '눈보라');
          GameTools.countdown(ctx, 0, 0, w, h, elapsed - INTRO_MS);
          if (winner === undefined) return undefined;
          const at = spots.find(({ person }) => person === winner);
          return GameKit.finale(ctx, w, h, { ms: runMs - finishMs, isRevealed, revealedMs, name: participants[winner].name, color: GameKit.color(winner), from: { x: at.x, ground: at.y, size } });
        });
      }
    };
  }
};

GAMES.snow = {
  title: '눈싸움',
  autoReveal: true,
  revealMs: GameKit.REVEAL_MS,
  durationMs: (count, seed) => GameKit.START_MS + SnowFight.finishMs(count, seed) + GameKit.OUTRO_MS,
  create: game => SnowFight.create(game)
};
