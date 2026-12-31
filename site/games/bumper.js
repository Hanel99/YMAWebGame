// 범퍼카. 둥근 경기장에서 서로 들이받아 밖으로 밀어낸다. 경기장은 점점 좁아지고, 끝까지 남은 한 대가 이긴다.
// 부딪히는 계산은 모든 기기에서 같아야 하므로 사칙연산과 Math.sqrt만 쓴다. (경기장의 처음 반지름이 1이다.)
const BumperCars = {
  STEP: 1 / 60,       // 초
  LENGTH: [16, 42],   // 알맞은 경기 시간(초)
  CALM: 3,            // 이만큼 지나면 좁아지기 시작한다

  createSim(count, seed) {
    const random = GameTools.random(seed), sizeFor = left => Math.min(0.12, 0.44 / Math.sqrt(left));
    const shrinkTime = 13 + Math.min(count, 50) * 0.42, minRadius = 0.16;
    // 빈 곳을 골라 고르게 선다.
    const cars = [];
    for (let id = 0; id < count; id++) {
      let best = null;
      for (let i = 0; i < 40; i++) {
        const x = (random() * 2 - 1) * 0.86, y = (random() * 2 - 1) * 0.86;
        if (x * x + y * y > 0.74) continue;
        const room = cars.reduce((min, c) => Math.min(min, (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y)), 9);
        if (!best || room > best.room) best = { x, y, room };
      }
      const { x, y } = best || { x: 0, y: 0 }, d = Math.sqrt(x * x + y * y) || 1;
      cars.push({ id, x, y, px: x, py: y, vx: 0, vy: 0, hx: -x / d || 1, hy: -y / d, target: null, thinkAt: 0, boostUntil: 0, stunUntil: 0, hitBy: -1, hitAt: -9, outAt: -1, bumpAt: -9 });
    }
    let alive = [...cars];

    const sim = {
      r: sizeFor(count), cars, time: 0, radius: 1, winner: count === 1 ? 0 : null, feed: [], bumps: [],
      get left() { return alive.length; },

      step() {
        const dt = BumperCars.STEP, now = sim.time += dt;
        const p = Math.max(0, Math.min(1, (now - BumperCars.CALM) / shrinkTime));
        sim.radius = 1 - (1 - minRadius) * p;
        // 자리가 넓어지면 차가 조금씩 커져, 몇 대 안 남아도 잘 보인다.
        const r = sim.r += (sizeFor(alive.length) - sim.r) * dt * 0.5;
        for (const c of cars) { c.px = c.x; c.py = c.y; }
        // 떨어진 차는 밀려난 쪽으로 미끄러진다.
        for (const c of cars) if (c.outAt >= 0) { c.x += c.vx * dt; c.y += c.vy * dt; }
        if (sim.winner !== null) {
          for (const c of alive) { c.vx *= 0.95; c.vy *= 0.95; c.x += c.vx * dt; c.y += c.vy * dt; }
          return;
        }

        for (const c of alive) {
          if (now >= c.thinkAt || !c.target || c.target.outAt >= 0) {
            // 아무나 몇 대를 떠올려 그중 가까운 차를 노린다.
            c.target = null;
            for (let i = 0; i < 4; i++) {
              const other = alive[Math.floor(random() * alive.length)];
              if (other === c) continue;
              const d = (other.x - c.x) * (other.x - c.x) + (other.y - c.y) * (other.y - c.y);
              if (!c.target || d < c.targetD) { c.target = other; c.targetD = d; }
            }
            c.thinkAt = now + 0.8 + random() * 1.4;
            if (random() < 0.45) c.boostUntil = now + 0.5;
          }
          let dx = -c.x, dy = -c.y;
          if (c.target) { dx = c.target.x + c.target.vx * 0.25 - c.x; dy = c.target.y + c.target.vy * 0.25 - c.y; }
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          dx /= d; dy /= d;
          // 가장자리에 가까우면 안쪽으로 튼다.
          const far = Math.sqrt(c.x * c.x + c.y * c.y), edge = (far / sim.radius - 0.68) / 0.32;
          if (edge > 0 && far > 0) { dx -= c.x / far * edge * 3; dy -= c.y / far * edge * 3; }
          c.hx += dx * dt * 5; c.hy += dy * dt * 5;
          const length = Math.sqrt(c.hx * c.hx + c.hy * c.hy) || 1;
          c.hx /= length; c.hy /= length;
          const power = now < c.stunUntil ? 0 : now < c.boostUntil ? 2.1 : 0.95, drag = 1 - 1.5 * dt;
          c.vx = (c.vx + c.hx * power * dt) * drag;
          c.vy = (c.vy + c.hy * power * dt) * drag;
          c.x += c.vx * dt;
          c.y += c.vy * dt;
        }

        for (let i = 0; i < alive.length; i++) {
          for (let j = i + 1; j < alive.length; j++) {
            const a = alive[i], b = alive[j], dx = b.x - a.x, dy = b.y - a.y, dd = dx * dx + dy * dy;
            if (dd >= 4 * r * r) continue;
            const d = Math.sqrt(dd) || 1e-6, nx = d > 1e-6 ? dx / d : 1, ny = dy / d, push = (2 * r - d) / 2;
            a.x -= nx * push; a.y -= ny * push;
            b.x += nx * push; b.y += ny * push;
            const va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny, hit = va - vb;
            if (hit <= 0) continue;
            // 더 세게 달려온 쪽이 덜 밀리고, 받힌 쪽은 잠깐 힘을 쓰지 못한다.
            const isAStrong = va > -vb, bounce = hit * 0.9 + 0.08;
            a.vx -= nx * bounce * (isAStrong ? 0.7 : 1.35); a.vy -= ny * bounce * (isAStrong ? 0.7 : 1.35);
            b.vx += nx * bounce * (isAStrong ? 1.35 : 0.7); b.vy += ny * bounce * (isAStrong ? 1.35 : 0.7);
            a.hitBy = b.id; b.hitBy = a.id;
            a.hitAt = b.hitAt = now;
            (isAStrong ? b : a).stunUntil = now + 0.3;
            if (hit > 0.35) {
              sim.bumps.unshift({ x: a.x + nx * r, y: a.y + ny * r, at: now });
              if (sim.bumps.length > 12) sim.bumps.pop();
            }
          }
        }

        // 멀리 나간 차부터 떨어뜨리고, 마지막 한 대는 남긴다.
        const fallen = alive.filter(c => c.x * c.x + c.y * c.y > sim.radius * sim.radius).sort((a, b) => b.x * b.x + b.y * b.y - a.x * a.x - a.y * a.y || a.id - b.id);
        for (const c of fallen) {
          if (alive.length === 1) break;
          c.outAt = now;
          alive = alive.filter(other => other !== c);
          sim.feed.unshift({ by: now - c.hitAt < 2.5 ? c.hitBy : -1, who: c.id, at: now });
        }
        if (alive.length === 1) sim.winner = alive[0].id;
      }
    };
    return sim;
  },

  plan: GameKit.memo((count, seed) => GameKit.pickSim(BumperCars.createSim, count, seed, BumperCars.STEP, BumperCars.LENGTH)),
  finishMs(count, seed) { return GameKit.slowLength(this.plan(count, seed).steps * this.STEP * 1000); },

  drawCar(ctx, x, y, r, angle, color, isStunned) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    GameTools.box(ctx, -r, -r * 0.78, r * 2, r * 1.56, r * 0.6, GameTools.INK);       // 고무 범퍼
    GameTools.box(ctx, -r * 0.82, -r * 0.6, r * 1.64, r * 1.2, r * 0.45, color);
    GameTools.box(ctx, -r * 0.45, -r * 0.42, r * 0.7, r * 0.84, r * 0.2, '#10202baa'); // 좌석
    GameTools.ball(ctx, -r * 0.12, 0, r * 0.28, '#ffe3c2');
    for (const side of [-1, 1]) GameTools.ball(ctx, r * 0.68, side * r * 0.36, r * 0.12, isStunned ? '#ff6b57' : '#fff8c9');
    ctx.restore();
  },

  create({ participants, winner, seed }) {
    const count = participants.length, plan = this.plan(count, seed), STEP_MS = this.STEP * 1000, { INTRO_MS, START_MS } = GameKit;
    const sim = this.createSim(count, plan.simSeed), finish = plan.steps * STEP_MS, finishMs = this.finishMs(count, seed);
    const personAt = GameKit.seat(count, seed, winner, plan.winner), waiting = sim.cars.map(({ x, y }) => ({ x, y }));
    const { clamp, mix } = GameKit;
    let steps = 0;

    return {
      draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
        const runMs = elapsed - START_MS, simMs = GameKit.slowTime(runMs + (isRevealed ? revealedMs : 0), finish);
        const target = Math.ceil(simMs / STEP_MS - 1e-6);
        while (steps < target && steps < plan.steps + 120) { sim.step(); steps++; }
        const part = clamp(1 - (steps - simMs / STEP_MS)), move = GameKit.smooth(elapsed / (INTRO_MS - 300));

        return GameKit.frame(ctx, w, h, '#14232f', () => {
          // 좁아질수록 다가가서 본다.
          const unit = Math.min(w, h) * 0.46 / mix(1, sim.radius, 0.72), r = sim.r * unit;
          const toX = x => w / 2 + x * unit, toY = y => h / 2 + h * 0.015 + y * unit;
          const disc = (radius, color) => { ctx.beginPath(); ctx.arc(toX(0), toY(0), radius * unit, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); };

          // 떨어지는 차는 경기장 아래로 작아지며 사라지므로 경기장보다 먼저 그린다.
          const spotOf = car => {
            const person = personAt[car.id], from = waiting[person], isMoving = elapsed < INTRO_MS;
            const x = isMoving ? mix(from.x, car.x, move) : mix(car.px, car.x, part), y = isMoving ? mix(from.y, car.y, move) : mix(car.py, car.y, part);
            return { x: toX(x), y: toY(y) };
          };
          disc(sim.radius + 0.035, '#0b141c');
          disc(sim.radius, '#b9c6cf');
          for (let ring = 0.85; ring > 0.05; ring -= 0.2) if (ring < sim.radius) disc(ring, Math.round(ring * 100) % 40 === 5 ? '#c8d3db' : '#b9c6cf');
          // 가장자리 경고선. 좁아지는 동안 깜빡인다.
          ctx.beginPath();
          ctx.arc(toX(0), toY(0), Math.max(1, (sim.radius - 0.012) * unit), 0, Math.PI * 2);
          ctx.lineWidth = Math.max(3, unit * 0.024);
          ctx.strokeStyle = sim.time > this.CALM && Math.sin(sim.time * 9) > 0 ? '#ff6b57' : '#f4b942';
          ctx.stroke();

          for (const car of sim.cars) {
            const age = sim.time - car.outAt;
            if (car.outAt < 0 || age > 0.7) continue;
            const { x, y } = spotOf(car), p = age / 0.7;
            ctx.globalAlpha = 1 - p;
            this.drawCar(ctx, x, y, r * (1 - p * 0.6), Math.atan2(car.hy, car.hx) + p * 5, GameKit.color(personAt[car.id]), true);
            GameTools.tag(ctx, participants[personAt[car.id]].name, x, y - r * 1.3, Math.max(10, Math.min(18, r * 0.6)), w);
          }
          ctx.globalAlpha = 1;

          const isOut = GameKit.isOut(isRevealed, revealedMs), cars = sim.cars.filter(car => car.outAt < 0);
          const spots = cars.map(car => ({ car, person: personAt[car.id], ...spotOf(car) }));
          for (const { car, person, x, y } of spots) if (!(isOut && person === winner)) this.drawCar(ctx, x, y, r, Math.atan2(car.hy, car.hx), GameKit.color(person), sim.time < car.stunUntil);
          for (const { x, y, at } of sim.bumps) {
            const p = (sim.time - at) / 0.25;
            if (p >= 1) continue;
            ctx.globalAlpha = 1 - p;
            ctx.strokeStyle = '#fff3c4';
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
              const a = i * Math.PI / 3 + at * 7;
              ctx.moveTo(toX(x) + Math.cos(a) * r * (0.2 + p * 0.5), toY(y) + Math.sin(a) * r * (0.2 + p * 0.5));
              ctx.lineTo(toX(x) + Math.cos(a) * r * (0.5 + p * 0.9), toY(y) + Math.sin(a) * r * (0.5 + p * 0.9));
            }
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          const tagSize = Math.max(9, Math.min(20, r * 0.62));
          for (const { person, x, y } of spots) if (!(isOut && person === winner)) GameTools.tag(ctx, participants[person].name, x, y - r - tagSize * 0.45, tagSize, w, sim.left <= 8);

          Sfx.events('bump', sim.bumps.map(({ at }) => at * 1000), sim.time * 1000);
          Sfx.events('fall', sim.feed.map(({ at }) => at * 1000), sim.time * 1000);
          GameKit.badge(ctx, `남은 차 ${sim.left}대`);
          GameKit.feed(ctx, w, h, sim.feed, sim.time, id => participants[personAt[id]].name, '미끄러짐');
          GameTools.countdown(ctx, 0, 0, w, h, elapsed - INTRO_MS);
          if (winner === undefined) return undefined;
          const at = spots.find(({ person }) => person === winner) || { x: w / 2, y: h / 2 };
          return GameKit.finale(ctx, w, h, { ms: runMs - finishMs, isRevealed, revealedMs, name: participants[winner].name, color: GameKit.color(winner), from: { x: at.x, ground: at.y + r, size: r * 2 } });
        });
      }
    };
  }
};

GAMES.bumper = {
  title: '범퍼카',
  autoReveal: true,
  revealMs: GameKit.REVEAL_MS,
  durationMs: (count, seed) => GameKit.START_MS + BumperCars.finishMs(count, seed) + GameKit.OUTRO_MS,
  create: game => BumperCars.create(game)
};
