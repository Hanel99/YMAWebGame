// 잉크 게임 두 가지: 랭크 에어리어(area), 랭크 바지락(clam).
// 참가자들이 저마다의 색으로 땅을 칠하며 싸운다.
//
// 싸움은 누구인지 모르는 "자리"끼리 먼저 끝까지 계산하고, 이긴 자리에 당첨자를 앉힌다.
// 모든 기기에서 같은 싸움이 되어야 하므로, 계산에는 기기마다 결과가 다를 수 있는
// Math.sin, Math.hypot 등을 쓰지 않는다. (사칙연산과 Math.sqrt는 어디서나 같다. 그리기에는 써도 된다.)
const InkBattle = {
  STEP_MS: 1000 / 30,
  LIMIT_MS: 45000,
  INTRO_MS: 1500,      // 각자 출발 자리로 가는 시간
  get START_MS() { return this.INTRO_MS + GameTools.COUNTDOWN_MS; },
  FINISH_MS: 1200,     // 싸움이 끝나고 FINISH! 띠가 화면을 감는 시간
  REVEAL_MS: 1700,     // 공개한 뒤 띠가 걷히고 우승자가 크게 나올 때까지의 시간
  // 랭크 에어리어에서 이기는 데 필요한 점령 시간. [이 인원까지, 초]
  // 사람이 많을수록 방해가 심해 점수가 더디게 오르므로 줄여서, 인원과 관계없이 30~40초쯤 걸리게 한다.
  AREA_GOALS: [[2, 15], [3, 12], [4, 10], [5, 8], [6, 7], [8, 6], [16, 5], [Infinity, 4]],
  CLAM_GOAL: 8,
  goal(mode, count) {
    return mode === 'clam' ? this.CLAM_GOAL : this.AREA_GOALS.find(([max]) => count <= max)[1];
  },
  ZONE: 0.17,          // 가운데 영역의 중심에서 변까지 거리. 경기장은 한 변이 1인 정사각형

  createSim(mode, count, seed, onPaint = () => {}) {
    const random = GameTools.random(seed);
    const DT = this.STEP_MS / 1000, ZONE = this.ZONE, GOAL = this.goal(mode, count);
    const SPEED = 0.19, RANGE = 0.2, RESPAWN = 2.4, HP = 3;
    const crowd = Math.sqrt(count / 6);   // 붐빌수록 덜 쏘게 해 난장판이 되지 않게 한다
    const clampPos = v => Math.max(0.03, Math.min(0.97, v));
    const sim = { mode, time: 0, holder: null, winner: null, clams: [], shots: [], splats: [], kills: [], agents: [] };

    for (let i = 0; i < count; i++) {
      // 테두리를 따라 고르게 놓는다.
      const p = (i + 0.5) / count * 4, side = Math.floor(p), along = 0.06 + (p - side) * 0.88;
      const [x, y] = [[along, 0.06], [0.94, along], [1 - along, 0.94], [0.06, 1 - along]][side];
      sim.agents.push({
        id: i, x, y, px: x, py: y, homeX: x, homeY: y, hp: HP, dead: 0, safe: 0, pick: 0, cool: random(), think: 0,
        goalX: 0.5, goalY: 0.5, score: 0, skill: random(), moving: false
      });
    }
    const addClam = (x, y) => sim.clams.push({ x: clampPos(x), y: clampPos(y) });
    // 바지락은 조금만 깔고 천천히 채운다. 든 것까지 합친 수를 제한해, 빼앗지 않으면 모으기 어렵게 한다.
    const clamCap = 12 + count * 0.8;
    const clamTotal = () => sim.clams.length + sim.agents.reduce((sum, a) => sum + a.score, 0);
    if (mode === 'clam') for (let i = 0; i < 2 + count * 0.6; i++) addClam(0.08 + random() * 0.84, 0.08 + random() * 0.84);
    let clamTimer = 0;

    const dist = (a, b) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
    const inZone = a => Math.abs(a.x - 0.5) < ZONE && Math.abs(a.y - 0.5) < ZONE;

    function think(a) {
      a.think = 0.35 + random() * 0.4;
      if (mode === 'area') {
        a.goalX = 0.5 + (random() - 0.5) * ZONE * 1.7;
        a.goalY = 0.5 + (random() - 0.5) * ZONE * 1.7;
        return;
      }
      // 가까운 바지락이 우선이고, 바지락을 많이 든 사람이 근처에 있으면 노린다.
      let best = null, bestCost = Infinity;
      for (const clam of sim.clams) {
        const cost = dist(a, clam) * (0.8 + random() * 0.4);
        if (cost < bestCost) { best = clam; bestCost = cost; }
      }
      for (const b of sim.agents) {
        if (b === a || b.dead > 0 || b.score < 2) continue;
        // 많이 든 사람은 멀리 있어도 쫓는다.
        const cost = (dist(a, b) + 0.1) * (b.score >= 4 ? 1.2 : 2.2) / b.score;
        if (cost < bestCost) { best = b; bestCost = cost; }
      }
      a.goalX = best ? best.x : 0.1 + random() * 0.8;
      a.goalY = best ? best.y : 0.1 + random() * 0.8;
    }

    function kill(victim, killer) {
      victim.dead = RESPAWN;
      sim.splats.push({ x: victim.x, y: victim.y, by: killer.id, who: victim.id, at: sim.time });
      sim.kills.unshift({ by: killer.id, who: victim.id, at: sim.time });   // 최근 것이 앞
      if (sim.kills.length > 8) sim.kills.pop();
      onPaint(victim.x, victim.y, 0.075, killer.id);
      if (mode === 'clam') {
        for (let i = 0; i < victim.score; i++) addClam(victim.x + (random() - 0.5) * 0.44, victim.y + (random() - 0.5) * 0.44);
        victim.score = 0;
      } else if (sim.holder === victim.id) {
        sim.holder = inZone(killer) ? killer.id : null;
      }
    }

    function shoot(a) {
      let target = null, best = Infinity;
      for (const b of sim.agents) {
        if (b === a || b.dead > 0 || b.safe > 0) continue;
        const d = dist(a, b);
        if (d > RANGE) continue;
        const value = mode === 'area' ? (sim.holder === b.id ? 0.45 : 1) : 1 / (1 + b.score * 0.6);
        if (d * value < best) { target = b; best = d * value; }
      }
      a.cool = (0.42 + random() * 0.25) * (1 + crowd * 0.55);
      if (!target) { a.cool *= 0.4; return; }
      // 40초를 넘기지 않도록, 시간이 지날수록 앞선 사람이 잘 버틴다.
      // 너무 일찍, 세게 도우면 한 사람이 끝까지 쭉 점령해 버리므로 랭크 에어리어는 늦고 약하게 돕는다.
      const late = mode === 'area' ? Math.max(0, sim.time - 24) / 8 : Math.max(0, sim.time - 16) / 5;
      const isLeading = mode === 'area' ? sim.holder === target.id : target.score >= GOAL - 4;
      const chance = (0.38 + a.skill * 0.3) * (isLeading ? 1 / (1 + late * late) : 1)
        * (mode === 'clam' && late === 0 ? 1 + target.score * 0.12 : 1);
      const isHit = random() < chance;
      const x = isHit ? target.x : target.x + (random() - 0.5) * 0.12, y = isHit ? target.y : target.y + (random() - 0.5) * 0.12;
      sim.shots.push({ x: a.x, y: a.y, tx: x, ty: y, by: a.id, at: sim.time });
      onPaint((a.x + x) / 2, (a.y + y) / 2, 0.022, a.id);
      onPaint(x, y, 0.034, a.id);
      if (isHit && --target.hp <= 0) kill(target, a);
    }

    sim.step = () => {
      sim.time += DT;
      sim.shots = sim.shots.filter(s => sim.time - s.at < 0.25);
      sim.splats = sim.splats.filter(s => sim.time - s.at < 0.7);
      for (const a of sim.agents) {
        a.px = a.x; a.py = a.y;
        if (a.dead > 0) {
          a.dead -= DT;
          if (a.dead <= 0) {
            Object.assign(a, { dead: 0, hp: HP, safe: 1, think: 0, x: a.homeX, y: a.homeY, px: a.homeX, py: a.homeY });
          }
          continue;
        }
        a.safe = Math.max(0, a.safe - DT);
        a.think -= DT;
        if (a.think <= 0) think(a);
        let vx = a.goalX - a.x, vy = a.goalY - a.y;
        const far = Math.sqrt(vx * vx + vy * vy);
        const pace = far > 0.015 ? SPEED * (0.9 + a.skill * 0.2) * (mode === 'clam' ? 1 - a.score * 0.05 : 1) / far : 0;
        vx *= pace; vy *= pace;
        for (const b of sim.agents) {
          if (b === a || b.dead > 0) continue;
          const d = dist(a, b);
          if (d > 0.001 && d < 0.06) { vx += (a.x - b.x) / d * 0.09; vy += (a.y - b.y) / d * 0.09; }
        }
        a.x = clampPos(a.x + vx * DT);
        a.y = clampPos(a.y + vy * DT);
        a.moving = pace > 0;
        onPaint(a.x, a.y, 0.026, a.id);
      }
      for (const a of sim.agents) {
        if (a.dead > 0) continue;
        a.cool -= DT;
        if (a.cool <= 0) shoot(a);
      }

      if (mode === 'area') {
        if (sim.holder === null) {
          let near = Infinity;
          for (const a of sim.agents) {
            const d = dist(a, { x: 0.5, y: 0.5 });
            if (a.dead <= 0 && inZone(a) && d < near) { near = d; sim.holder = a.id; }
          }
        }
        if (sim.holder !== null) {
          const a = sim.agents[sim.holder];
          a.score = Math.min(GOAL, a.score + DT);
          if (a.score >= GOAL - 1e-9) sim.winner = a.id;
        }
        return;
      }
      clamTimer -= DT;
      if (clamTimer <= 0 && clamTotal() < clamCap) {
        clamTimer = 1.6 / crowd;
        addClam(0.08 + random() * 0.84, 0.08 + random() * 0.84);
      }
      for (const a of sim.agents) {
        if (a.dead > 0 || sim.winner !== null) continue;
        a.pick -= DT;
        for (let i = sim.clams.length - 1; i >= 0; i--) {
          if (a.pick > 0 || dist(a, sim.clams[i]) > 0.035) continue;
          a.pick = 0.6;
          sim.clams.splice(i, 1);
          a.score++;
          a.think = 0;
        }
        if (a.score >= GOAL) sim.winner = a.id;
      }
    };
    return sim;
  },

  // 몇 판을 미리 돌려 보고, 길이가 적당하고 끝까지 접전인 판을 고른다. 같은 seed면 항상 같은 판이다.
  plans: new Map(),
  plan(mode, count, seed) {
    const key = [mode, count, seed].join('/');
    if (this.plans.has(key)) return this.plans.get(key);
    let best = null;
    for (let i = 0; i < 14 || (!best && i < 60); i++) {
      const simSeed = (seed + i * 7919) >>> 0;
      const sim = this.createSim(mode, count, simSeed);
      let steps = 0, holder = null, heldFrom = 0;
      while (sim.winner === null && (steps * this.STEP_MS < this.LIMIT_MS || i === 59)) {
        sim.step();
        steps++;
        if (sim.holder !== holder) { holder = sim.holder; heldFrom = sim.time; }
      }
      if (sim.winner === null) continue;
      const seconds = steps * this.STEP_MS / 1000;
      const rival = Math.max(0, ...sim.agents.filter(a => a.id !== sim.winner).map(a => a.score)) / this.goal(mode, count);
      const penalty = Math.max(0, 27.5 - seconds) * 3 + Math.max(0, seconds - 35.5) * 4 + Math.max(0, 0.6 - rival) * 20
        // 마지막 한 번에 점수를 몰아 딴 판은 피한다.
        + (mode === 'area' ? Math.max(0, (sim.time - heldFrom) / this.goal(mode, count) - 0.35) * 25 : 0);
      if (!best || penalty < best.penalty) best = { simSeed, steps, winner: sim.winner, penalty, rival };
      if (penalty === 0) break;
    }
    this.plans.set(key, best);
    return best;
  },

  durationMs(mode, count, seed) {
    return this.START_MS + this.plan(mode, count, seed).steps * this.STEP_MS + this.FINISH_MS;
  },

  // ---------- 그리기 ----------
  hue: i => (i * 137.5 + 15) % 360,
  paintColor(i) { return `hsl(${this.hue(i)} 78% 58%)`; },
  lightColor(i) { return `hsl(${this.hue(i)} 90% 76%)`; },   // 어두운 바탕에 쓰는 글자
  bodyColor(i) { return `hsl(${this.hue(i)} 70% 24%)`; },

  drawClam(ctx, x, y, size, color = '#fff6dc') {
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.5);
    ctx.arc(x, y, size * 0.62, Math.PI * 0.85, Math.PI * 2.15);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.1);
    ctx.strokeStyle = '#5b4a35';
    ctx.stroke();
    ctx.beginPath();
    for (const a of [-0.45, 0, 0.45]) {
      ctx.moveTo(x, y + size * 0.4);
      ctx.lineTo(x + Math.sin(a) * size * 0.5, y - Math.cos(a) * size * 0.5);
    }
    ctx.stroke();
  },

  // 화면을 이리저리 감는 FINISH! 띠. shown: 감긴 정도, gone: 걷힌 정도 (0~1)
  drawTapes(ctx, w, h, shown, gone, ms) {
    // 왼쪽 끝 높이, 오른쪽 끝 높이, 두께, 들어오는 방향 (높이와 두께는 화면 높이에 대한 비율)
    const tapes = [[0.76, 0.98, 0.1, 1], [0.56, 0.02, 0.12, -1], [0.18, 0.52, 0.13, 1], [0.86, 0.5, 0.16, -1]];
    const ease = v => 1 - (1 - v) ** 3, clamp = v => Math.max(0, Math.min(1, v));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    tapes.forEach(([from, to, thick, side], i) => {
      const inPart = ease(clamp(shown * 1.6 - i * 0.2)), outPart = ease(clamp(gone * 1.6 - i * 0.2));
      if (inPart <= 0 || outPart >= 1) return;
      const length = Math.hypot(w, (to - from) * h) + 80, band = thick * h;
      ctx.save();
      ctx.translate(w / 2, (from + to) / 2 * h);
      ctx.rotate(Math.atan2((to - from) * h, w));
      // 들어온 방향 그대로 지나가며 걷힌다.
      const a = -length / 2 + length * (side > 0 ? outPart : 1 - inPart), b = -length / 2 + length * (side > 0 ? inPart : 1 - outPart);
      ctx.fillStyle = '#00000040';
      ctx.fillRect(a, -band / 2 + 4, b - a, band);
      ctx.beginPath();
      ctx.rect(a, -band / 2, b - a, band);
      ctx.clip();
      ctx.fillStyle = '#a5cf3c';
      ctx.fillRect(a, -band / 2, b - a, band);
      ctx.fillStyle = '#b6dc55';
      ctx.fillRect(a, -band / 2, b - a, band * 0.16);
      ctx.fillStyle = '#97c02f';
      const size = band * 0.62, gap = size * 6.2, slide = side * ms * 0.012 * thick * 8;
      for (let k = -1; k * gap < length + gap * 2; k++) {
        const x = -length / 2 + k * gap + slide % gap;
        for (let j = 0; j < 3; j++) ctx.fillRect(x + gap / 2 + j * size * 0.28 - size * 0.3, -band * 0.22, size * 0.12, band * 0.44);
      }
      ctx.transform(1, 0, -0.14, 1, 0, 0);
      for (let k = -1; k * gap < length + gap * 2; k++) GameTools.text(ctx, 'FINISH!', -length / 2 + k * gap + slide % gap, band * 0.04, size, '#14200a');
      ctx.restore();
    });
    ctx.restore();
  },

  createScene(mode, { participants, winner, seed }) {
    const { INTRO_MS, START_MS, STEP_MS, ZONE } = this;
    const GOAL = this.goal(mode, participants.length);
    const count = participants.length, isClam = mode === 'clam', isStarted = winner !== undefined;
    const dice = GameTools.random(seed ^ 0x5bd1e995);   // 자리 배정과 장식용
    const cols = Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / cols);
    const waitAt = i => ({ x: (i % cols + 0.5) / cols, y: (Math.floor(i / cols) + 0.6) / rows });

    // 자리(slot)마다 누가 앉을지 섞어 정한 뒤, 이긴 자리에 당첨자를 앉힌다.
    const plan = isStarted ? this.plan(mode, count, seed) : null;
    const personAt = participants.map((_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(dice() * (i + 1));
      [personAt[i], personAt[j]] = [personAt[j], personAt[i]];
    }
    if (plan) {
      const seat = personAt.indexOf(winner);
      [personAt[seat], personAt[plan.winner]] = [personAt[plan.winner], personAt[seat]];
    }

    const PAINT = 480;
    const paintCanvas = document.createElement('canvas');
    paintCanvas.width = paintCanvas.height = PAINT;
    const paint = paintCanvas.getContext('2d');
    const onPaint = (x, y, r, slot) => {
      paint.fillStyle = this.paintColor(personAt[slot]);
      paint.beginPath();
      paint.arc(x * PAINT, y * PAINT, r * PAINT * (0.85 + dice() * 0.3), 0, Math.PI * 2);
      if (r > 0.03) {
        for (let i = 0; i < 4; i++) {
          const dx = x + (dice() - 0.5) * r * 3, dy = y + (dice() - 0.5) * r * 3;
          paint.moveTo(dx * PAINT + 3, dy * PAINT);
          paint.arc(dx * PAINT, dy * PAINT, r * PAINT * (0.12 + dice() * 0.22), 0, Math.PI * 2);
        }
      }
      paint.fill();
    };
    const sim = plan ? this.createSim(mode, count, plan.simSeed, onPaint) : null;
    const clamp = v => Math.max(0, Math.min(1, v));
    let steps = 0;

    // 자리마다 바라보는 쪽(1: 오른쪽, -1: 왼쪽). 처음에는 출발 자리로 달려가는 쪽을 본다.
    const facing = (sim?.agents || []).map(a => a.x < waitAt(personAt[a.id]).x ? -1 : 1), drift = facing.map(() => 0);
    // 서로 밀쳐 잠깐 흔들릴 때마다 뒤집히지 않도록, 옆으로 가는 움직임이 이어질 때만 돌아선다.
    const turn = () => {
      for (const a of sim.agents) {
        drift[a.id] = drift[a.id] * 0.75 + (a.x - a.px) * 0.25;
        if (Math.abs(drift[a.id]) > 0.0015) facing[a.id] = drift[a.id] < 0 ? -1 : 1;
      }
    };

    return {
      draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
        const endMs = plan ? START_MS + plan.steps * STEP_MS : Infinity;
        const simMs = plan ? Math.min(plan.steps * STEP_MS, Math.max(0, elapsed - START_MS)) : 0;
        const targetSteps = plan ? Math.min(plan.steps, isRevealed ? plan.steps : Math.ceil(simMs / STEP_MS - 1e-6)) : 0;
        while (steps < targetSteps) { sim.step(); turn(); steps++; }
        const part = clamp(1 - (steps - simMs / STEP_MS));

        const panelW = Math.max(88, Math.min(150, w * 0.27));
        const left = 4, top = 4, arenaW = w - panelW - 12, arenaH = h - 8;
        const toX = x => left + x * arenaW, toY = y => top + y * arenaH;
        const base = Math.min(arenaW, arenaH);
        const size = Math.max(16, Math.min(44, base * (count <= 10 ? 0.115 : count <= 20 ? 0.095 : 0.075)));

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(left, top, arenaW, arenaH, 10);
        ctx.clip();
        ctx.fillStyle = '#d5dbd8';
        ctx.fillRect(left, top, arenaW, arenaH);
        ctx.drawImage(paintCanvas, left, top, arenaW, arenaH);

        if (!isClam) {
          const x = toX(0.5 - ZONE), y = toY(0.5 - ZONE), zw = arenaW * ZONE * 2, zh = arenaH * ZONE * 2;
          const holder = sim?.holder ?? null;
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = holder === null ? '#fff' : this.paintColor(personAt[holder]);
          ctx.fillRect(x, y, zw, zh);
          ctx.globalAlpha = 1;
          ctx.setLineDash([8, 5]);
          ctx.lineWidth = 3;
          ctx.strokeStyle = GameTools.INK;
          ctx.strokeRect(x, y, zw, zh);
          ctx.setLineDash([]);
          if (holder !== null) {
            ctx.globalAlpha = 0.5;
            GameTools.text(ctx, String(Math.floor(sim.agents[holder].score + 1e-6)), x + zw / 2, y + zh / 2, Math.min(zw, zh) * 0.6, '#fff');
            ctx.globalAlpha = 1;
          }
        } else if (sim) {
          for (const clam of sim.clams) this.drawClam(ctx, toX(clam.x), toY(clam.y), Math.max(9, base * 0.036));
        }

        for (const shot of sim?.shots || []) {
          const p = clamp((sim.time - shot.at) / 0.2);
          ctx.fillStyle = this.paintColor(personAt[shot.by]);
          ctx.strokeStyle = GameTools.INK;
          ctx.lineWidth = 1;
          for (const lag of [0, 0.18, 0.36]) {
            const q = clamp(p - lag);
            ctx.beginPath();
            ctx.arc(toX(shot.x + (shot.tx - shot.x) * q), toY(shot.y + (shot.ty - shot.y) * q) - size * 0.35, size * (0.12 - lag * 0.12), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }

        const move = clamp(elapsed / INTRO_MS);
        const ranking = sim ? [...sim.agents].sort((a, b) => b.score - a.score || a.id - b.id) : [];
        const named = new Set(count <= 12 ? personAt.map((_, slot) => slot) : [...ranking.slice(0, 5).map(a => a.id), sim?.holder]);
        const bodies = (sim ? sim.agents : participants.map((_, id) => ({ id, dead: 0, safe: 0, score: 0 }))).filter(a => a.dead <= 0).map(a => {
          const person = personAt[a.id], wait = waitAt(person);
          const x = sim ? a.px + (a.x - a.px) * part : wait.x, y = sim ? a.py + (a.y - a.py) * part : wait.y;
          return { a, person, x: toX(wait.x + (x - wait.x) * move), y: toY(wait.y + (y - wait.y) * move) };
        }).sort((p, q) => p.y - q.y);
        const isWinner = person => isRevealed && person === winner;
        const isOver = elapsed >= endMs;
        // 공개하면 띠가 걷힌 뒤 우승자가 가운데로 나오며 커진다. 그동안 나머지는 흐려진다.
        const closeUp = isRevealed ? clamp((revealedMs - 700) / (this.REVEAL_MS - 700)) : 0, zoom = closeUp * closeUp * (3 - 2 * closeUp);
        for (const { a, person, x, y } of bodies) {
          if (isWinner(person)) continue;
          ctx.globalAlpha = (a.safe > 0 && !isOver ? 0.6 : 1) * (1 - 0.65 * zoom);
          ctx.fillStyle = this.paintColor(person);
          ctx.strokeStyle = GameTools.INK;
          ctx.lineWidth = sim?.holder === a.id ? 3 : 1;
          ctx.beginPath();
          ctx.ellipse(x, y, size * 0.36, size * 0.15, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          const isMoving = elapsed > 0 && !isOver && (move < 1 || a.moving);
          ctx.save();
          ctx.translate(x, y);
          if (facing[a.id] < 0) ctx.scale(-1, 1);
          GameTools.person(ctx, 0, 0, size, this.bodyColor(person), person + elapsed / 75, isMoving ? 'run' : 'ready');
          ctx.restore();
        }
        for (const { a, person, x, y } of bodies) {
          if (isWinner(person)) continue;
          ctx.globalAlpha = 1 - zoom;
          if (ctx.globalAlpha <= 0) continue;
          if (isClam && a.score > 0) {
            this.drawClam(ctx, x + size * 0.42, y - size * 0.45, size * 0.38, a.score >= 5 ? '#f4b942' : '#fff6dc');
            GameTools.text(ctx, String(a.score), x + size * 0.42, y - size * 0.45, size * 0.34, GameTools.INK);
          }
          if (named.has(a.id)) {
            const tagY = Math.max(top + 12, y - size * (1.12 + GameTools.hatRoom));
            GameTools.tag(ctx, participants[person].name, Math.min(x, left + arenaW - 24), tagY, Math.max(9, Math.min(13, size * 0.34)), left + arenaW);
          }
        }

        if (!isRevealed) for (const splat of sim?.splats || []) {
          const p = clamp((sim.time - splat.at) / 0.7);
          ctx.globalAlpha = 1 - p;
          ctx.strokeStyle = this.paintColor(personAt[splat.by]);
          ctx.lineWidth = size * 0.2 * (1 - p) + 1;
          ctx.beginPath();
          ctx.arc(toX(splat.x), toY(splat.y), size * (0.3 + p), 0, Math.PI * 2);
          ctx.stroke();
          GameTools.text(ctx, '×', toX(splat.x), toY(splat.y) - size * p * 0.6, size * 0.9, GameTools.INK);
        }
        ctx.globalAlpha = 1;

        GameTools.countdown(ctx, left, top, arenaW, arenaH, elapsed - INTRO_MS);

        // 우승자: 자기 잉크 위에서 폴짝폴짝 뛰며 좋아한다.
        let head;
        const hero = isRevealed && bodies.find(({ person }) => isWinner(person));
        if (hero) {
          head = GameTools.hero(ctx, { left, top, width: arenaW, height: arenaH }, {
            name: participants[winner].name, color: this.paintColor(winner), from: { x: hero.x, ground: hero.y, size }, zoom,
            ms: Math.max(0, revealedMs - 900), shade: 0.45,
            carry: isClam ? big => this.drawClam(ctx, 0, -big * 1.18, big * 0.36, '#f4b942') : null
          });
        }
        ctx.restore();
        ctx.globalAlpha = 1;

        // 오른쪽 순위: 많이 모은 순서로 다섯 명
        const px = w - panelW - 2, logRowH = 23, logRows = h >= 400 ? 5 : 3, logH = 24 + logRows * logRowH;
        // 랭크 에어리어는 순위와 킬 로그 사이에 지금 점령한 사람을 보여 준다.
        const HOLD_COLOR = '#6b8a5c';   // 칸 색에 노란빛을 30%쯤 섞은 색
        const holdH = isClam ? 0 : 50, holder = isClam ? null : sim?.holder ?? null;
        const rowH = Math.min(46, (h - 60 - logH - holdH) / 5), mid = px + panelW / 2;
        GameTools.box(ctx, px, top, panelW, 44 + rowH * 5, 10, '#17443f');
        GameTools.text(ctx, isClam ? '바지락' : '카운트', mid, top + 14, 14, '#fff');
        GameTools.text(ctx, `먼저 ${GOAL}${isClam ? '개' : '초'}`, mid, top + 31, 11, '#a9cdc8');
        ranking.slice(0, 5).forEach((a, i) => {
          const person = personAt[a.id], y = top + 42 + rowH * i;
          const isHolding = a.id === holder && !isRevealed, isBright = isWinner(person);
          ctx.save();
          ctx.beginPath();
          ctx.rect(px, top, panelW, 44 + rowH * 5);
          ctx.clip();
          if (isHolding) { ctx.shadowColor = '#ffe27a70'; ctx.shadowBlur = 8 + Math.sin(elapsed / 160) * 4; }   // 점령 중이면 은은하게 노란빛이 돈다
          GameTools.box(ctx, px + 4, y, panelW - 8, rowH - 4, 6, isHolding ? HOLD_COLOR : isWinner(person) ? '#f4b942' : '#2b716b');
          ctx.restore();
          const bar = (panelW - 8) * a.score / GOAL;
          if (bar > 4 && !isWinner(person)) GameTools.box(ctx, px + 4, y + rowH - 9, bar, 5, 2, this.paintColor(person));
          if (isBright) GameTools.ball(ctx, px + 13, y + rowH / 2 - 3, 6, GameTools.INK);
          ctx.fillStyle = this.paintColor(person);
          ctx.beginPath();
          ctx.arc(px + 13, y + rowH / 2 - 3, 4.5, 0, Math.PI * 2);
          ctx.fill();
          const color = isBright ? GameTools.INK : '#fff';
          const nameW = panelW - 50;
          GameTools.name(ctx, participants[person].name, px + 21 + nameW / 2, y + rowH / 2 - 3, nameW, rowH - 12, color, 13);
          GameTools.text(ctx, isClam ? String(a.score) : (Math.floor(a.score * 10 + 1e-6) / 10).toFixed(1), px + panelW - 18, y + rowH / 2 - 3, 16, color);
        });

        // 그 아래: 누가 누구를 쓰러뜨렸는지. 새 기록이 위에서 밀고 들어온다.
        const logTop = top + 44 + rowH * 5 + 5 + holdH;
        if (!isClam) {
          const y = logTop - holdH, person = holder === null ? null : personAt[holder];
          GameTools.box(ctx, px, y, panelW, holdH - 5, 10, person === null ? '#17443f' : HOLD_COLOR);
          GameTools.text(ctx, '점령 중', mid, y + 11, 11, person === null ? '#a9cdc8' : '#ffe9a3');
          if (person === null) GameTools.text(ctx, '비어 있음', mid, y + 29, 13, '#a9cdc8');
          else {
            GameTools.ball(ctx, px + 13, y + 29, 5, this.paintColor(person));
            GameTools.name(ctx, participants[person].name, px + 21 + (panelW - 28) / 2, y + 29, panelW - 28, 22, '#fff', 16);
          }
        }
        GameTools.box(ctx, px, logTop, panelW, logH, 10, '#17443f');
        GameTools.text(ctx, '킬 로그', mid, logTop + 12, 12, '#a9cdc8');
        const kills = (sim?.kills || []).slice(0, logRows);
        const slide = kills.length ? 1 - clamp((sim.time - kills[0].at) / 0.2) : 0;
        ctx.save();
        ctx.beginPath();
        ctx.rect(px, logTop + 21, panelW, logH - 21);
        ctx.clip();
        kills.forEach(({ by, who }, i) => {
          const y = logTop + 21 + logRowH * (i + 0.5 - slide), nameW = (panelW - 26) / 2;
          if (i === 0) GameTools.box(ctx, px + 4, y - logRowH / 2 + 1, panelW - 8, logRowH - 2, 5, '#2b716b');
          ctx.globalAlpha = 1 - i * 0.08;
          GameTools.name(ctx, participants[personAt[by]].name, px + 6 + nameW / 2, y, nameW, logRowH - 4, this.lightColor(personAt[by]), 12);
          GameTools.text(ctx, '▶', mid, y, 9, '#fff');
          GameTools.name(ctx, participants[personAt[who]].name, px + panelW - 6 - nameW / 2, y, nameW, logRowH - 4, '#c3d3d0', 12);
        });
        ctx.restore();

        // 싸움이 끝나는 순간 FINISH! 띠가 화면을 감고, 공개하면 걷힌다.
        if (isOver) {
          this.drawTapes(ctx, w, h, isRevealed ? 1 : clamp((elapsed - endMs) / 700), isRevealed ? clamp(revealedMs / 700) : 0,
            elapsed - endMs + (isRevealed ? revealedMs : 0));
        }
        return head;
      }
    };
  }
};

// 가운데 영역을 차지한 사람의 카운트가 1초에 1씩 오른다. 쓰러뜨리면 빼앗고, 쓰러진 사람은 부활해 다시 온다.
GAMES.area = {
  title: '랭크 에어리어',
  autoReveal: true,
  revealMs: InkBattle.REVEAL_MS,
  durationMs: (count, seed) => InkBattle.durationMs('area', count, seed),
  create: game => InkBattle.createScene('area', game)
};

// 바지락을 주워 모은다. 쓰러지면 가진 것을 모두 떨어뜨린다. 먼저 8개를 모아 왕바지락을 만들면 이긴다.
GAMES.clam = {
  title: '랭크 바지락',
  autoReveal: true,
  revealMs: InkBattle.REVEAL_MS,
  durationMs: (count, seed) => InkBattle.durationMs('clam', count, seed),
  create: game => InkBattle.createScene('clam', game)
};
