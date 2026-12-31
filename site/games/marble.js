// 마블 룰렛. 구슬들이 장애물에 부딪히며 떨어지고, 결승선을 가장 먼저 지난 구슬이 이긴다.
// 다른 게임과 달리 끝까지 닉네임을 보여 주므로, 공개하기 전에 누가 1등인지 알 수 있다.
//
// 누구인지 모르는 "자리"끼리 먼저 끝까지 굴려 보고, 1등 자리에 당첨자를 앉힌다.
// 모든 기기에서 같은 경기가 되어야 하므로 굴리는 계산에는 사칙연산과 Math.sqrt만 쓴다.
const MarbleRun = {
  STEP: 1 / 120,       // 초
  INTRO_MS: 1700,      // 구슬이 출발 자리로 가는 시간
  get START_MS() { return this.INTRO_MS + GameTools.COUNTDOWN_MS; },   // 출발 신호가 끝나고 문이 열리는 때
  SLOW_MS: 2600,       // 결승선 앞의 이만큼(보통 속도로 잰 시간)은 점점 느리게 보여 준다
  SLOW_RATE: 0.15,     // 결승선을 지나는 순간의 빠르기
  OUTRO_MS: 900,       // 1등이 들어온 뒤 당첨자를 크게 보여 주기까지의 시간
  AFTER_MS: 4000,      // 1등이 들어온 뒤에도 나머지가 굴러가는 시간
  REVEAL_MS: 1000,     // 당첨자가 가운데로 나오는 시간
  WIDTH: 10,           // 코스 너비. 화면 너비에 맞춰 늘어난다
  START_Y: 5,          // 출발선
  RANK_FROM: 0.1,      // 1등이 코스의 이만큼을 지나면 순위가 나타나기 시작한다. 그 전에는 거의 동률이라 자꾸 뒤바뀐다
  RANK_FULL: 0.17,     // 순위가 다 나타나는 때
  SECONDS: [28.6, 33.3],   // 결승까지의 알맞은 시간(초). 느려지는 구간과 앞뒤 연출을 더하면 전체가 35~40초가 된다

  // ---------- 코스 ----------
  // 장애물 묶음을 무작위로 이어 붙인다. 묶음은 (맨 위 y)를 받아 (맨 아래 y)를 돌려준다.
  createCourse(random, sectionCount, r) {
    const walls = [], pegs = [], spinners = [], springs = [];
    const range = (from, to) => from + random() * (to - from);
    const sign = () => random() < 0.5 ? -1 : 1;
    const wall = (x1, y1, x2, y2) => walls.push({ x1, y1, x2, y2 });
    // 트램펄린. 닿으면 면의 반대쪽으로 세게 튕겨 낸다.
    const spring = (x1, y1, x2, y2, power) => springs.push({ x1, y1, x2, y2, power, hitAt: -9 });
    const peg = (x, y, radius, isBumper = false) => pegs.push({ x, y, radius, isBumper });
    const spinner = (x, y, arm, speed, bars) => spinners.push({ x, y, arm, speed, bars });
    const funnel = (y, x, gap, h) => {
      wall(0, y, x - gap / 2, y + h);
      wall(this.WIDTH, y, x + gap / 2, y + h);
    };
    const gap = Math.max(1.5, r * 6);
    // 장애물을 건너뛰지 못하게, 깔때기 출구 바로 밑에 구슬 하나가 겨우 빠져나갈 틈만 두고 놓는다.
    const passage = r * 2 + 0.32;
    const bumperUnder = (x, y, opening, radius) => {
      const reach = radius + passage, depth = Math.sqrt(Math.max(0.5, reach * reach - opening * opening / 4));
      peg(x + range(-0.12, 0.12), y + depth, radius, true);
      return y + depth;
    };
    const spinnerUnder = (x, y, arm, speed, bars = 2) => {
      spinner(x, y + passage + arm, arm, speed, bars);
      peg(x, y + passage + arm, arm * 0.3, true);   // 날개 사이로 곧장 떨어지지 못하게 막는 축
      return y + passage + arm * 2;
    };
    // 양쪽 벽에서 풍차 어깨까지 비탈을 내려, 어디로 떨어져도 날개 위로 모이게 한다.
    const spinnerBetween = (x, y, arm, speed) => {
      const h = 1.8, half = arm * 0.6 + passage * 0.9;
      funnel(y, x, half * 2, h);
      const hub = y + h + arm * 0.8;
      spinner(x, hub, arm, speed, arm > 2 ? 4 : 2);   // 큰 풍차는 날개를 늘려야 사이로 빠지지 않는다
      peg(x, hub, arm * 0.3, true);
      // 날개와 벽 사이로 빠지는 길은 벽에 붙은 큰 범퍼로 좁힌다.
      peg(0, hub + 0.3, Math.min(1.7, x - arm - passage), true);
      peg(10, hub + 0.3, Math.min(1.7, 10 - x - arm - passage), true);
      return hub + arm;
    };

    const sections = {
      // 트램펄린 마당. 가운데에서 양옆으로, 양옆에서 반대편으로 튕겨 서로 엇갈린다.
      trampolines: y => {
        const pad = (x, padY, half, tilt) => spring(x - half, padY - tilt, x + half, padY + tilt, range(6, 7.5));
        wall(0, y, 2.7, y + 1.3);
        wall(10, y, 7.3, y + 1.3);
        pad(range(4.7, 5.3), y + 3.2, 1.7, sign() * range(0.15, 0.4));
        spring(0, y + 5, 2.7, y + 6.1, range(6, 7.5));
        spring(10, y + 5, 7.3, y + 6.1, range(6, 7.5));
        pad(range(4.7, 5.3), y + 8.2, 1.8, sign() * range(0.15, 0.4));
        return y + 9;
      },
      // 새총 비탈. 비탈 끝의 트램펄린이 굴러온 구슬을 반대쪽으로 되튕긴다.
      slingshot: y => {
        let isLeft = random() < 0.5;
        for (let i = 0; i < 2; i++) {
          const at = x => isLeft ? x : 10 - x, length = range(6.6, 7.1);
          wall(at(0), y, at(length), y + 1.8);
          spring(at(length + 0.4), y + 4.7, at(10), y + 3.3, range(6.5, 8));
          isLeft = !isLeft;
          y += 5.6;
        }
        return y - 0.4;
      },
      // 못 박힌 판. 벽에도 반쪽 못을 박아 벽을 타고 곧장 떨어지지 못하게 한다.
      pegs: y => {
        const rows = 5 + Math.floor(random() * 3);
        for (let row = 0; row < rows; row++) {
          if (row % 2) { peg(0, y + row * 1.35, 0.5); peg(10, y + row * 1.35, 0.5); }
          for (let x = row % 2 ? 2 : 1.25; x < 9; x += 1.5) {
            if (random() < 0.95) peg(x + range(-0.12, 0.12), y + row * 1.35 + range(-0.1, 0.1), 0.2);
          }
        }
        return y + rows * 1.35;
      },
      zigzag: y => {
        const count = 2 + Math.floor(random() * 3);
        let isLeft = random() < 0.5;
        for (let i = 0; i < count; i++) {
          const length = range(6.4, 7.5), drop = range(1.5, 2.2);
          if (isLeft) wall(0, y, length, y + drop);
          else wall(10, y, 10 - length, y + drop);
          isLeft = !isLeft;
          y += drop + 1;
        }
        return y;
      },
      // 깔때기 밑의 큰 범퍼에 부딪혀 갈라진 뒤, 양옆 범퍼에 한 번 더 부딪힌다.
      funnel: y => {
        const x = range(3.5, 6.5);
        funnel(y, x, gap, 2.8);
        const below = bumperUnder(x, y + 2.8, gap, 0.6);
        for (const side of [-1, 1]) peg(x + side * range(1.5, 1.8), below + 1.5, 0.55, true);
        return below + 2.3;
      },
      // 지붕이 양쪽으로 가른 뒤 각자 풍차를 지나고, 다시 모여 가운데 풍차를 지난다.
      spinners: y => {
        const turn = sign();
        wall(0, y, 1.5, y + 0.9);
        wall(10, y, 8.5, y + 0.9);
        wall(5, y - 0.2, 3.6, y + 0.9);
        wall(5, y - 0.2, 6.4, y + 0.9);
        spinnerUnder(2.55, y + 0.9, 1.7, turn * range(1.8, 3));
        const below = spinnerUnder(7.45, y + 0.9, 1.7, -turn * range(1.8, 3));
        const x = range(4.2, 5.8);
        return spinnerBetween(x, below, 1.8, sign() * range(1.8, 3)) + 0.4;
      },
      // 엇갈린 범퍼 밭. 홀수 줄은 벽에도 반쪽 범퍼를 붙인다.
      bumpers: y => {
        const rows = 4 + Math.floor(random() * 2);
        for (let row = 0; row < rows; row++) {
          for (const x of row % 2 ? [0, 2.5, 5, 7.5, 10] : [1.25, 3.75, 6.25, 8.75]) peg(x, y + 0.6 + row * 1.7 + range(-0.1, 0.1), 0.5, true);
        }
        return y + rows * 1.7;
      },
      diamond: y => {
        const x = range(4.2, 5.8), exit = range(4, 6);
        wall(x, y, x - 2.8, y + 2);
        wall(x, y, x + 2.8, y + 2);
        funnel(y + 2.4, exit, gap * 1.2, 2.1);
        return bumperUnder(exit, y + 4.5, gap * 1.2, 0.8) + 1.3;
      },
      windmill: y => {
        const x = range(4.4, 5.6);
        return spinnerBetween(x, y, 2.7, sign() * range(1.7, 2.5)) + 0.4;
      }
    };

    let y = this.START_Y + 2.5, bag = [], last = '';
    for (let i = 0; i < sectionCount; i++) {
      // 한 바퀴 다 쓸 때까지 같은 묶음은 다시 나오지 않는다.
      if (!bag.length) bag = Object.keys(sections);
      let at = Math.floor(random() * bag.length);
      if (bag[at] === last) at = (at + 1) % bag.length;
      last = bag.splice(at, 1)[0];
      y = sections[last](y) + 1.2;
    }
    // 마지막은 좁은 문과 풍차로 역전이 나오기 쉽게 한다.
    funnel(y, 5, gap * 1.2, 2.6);
    const finish = spinnerUnder(5, y + 2.6, 1.6, sign() * 2.4, 4) + 1.5;
    return { walls, pegs, spinners, springs, finish, floor: finish + 3 };
  },

  // bar번째 막대의 방향. 둘은 직각, 넷이면 45도씩 벌어진다. 막대 하나가 날개 두 개다.
  barAt({ cos, sin }, bar) {
    if (bar === 0) return [cos, sin];
    if (bar === 1) return [-sin, cos];
    const half = Math.SQRT1_2, side = bar === 2 ? 1 : -1;
    return [(cos - side * sin) * half, (sin + side * cos) * half];
  },

  // ---------- 굴리기 ----------
  // goal: 뽑는 사람 수. 이만큼 들어오면 끝난다
  createSim(count, seed, sectionCount, goal = 1) {
    const random = GameTools.random(seed);
    const { STEP, WIDTH, START_Y } = this;
    const r = count <= 12 ? 0.32 : count <= 25 ? 0.27 : 0.22;
    const course = this.createCourse(random, sectionCount, r);
    const cols = Math.min(count, Math.floor((WIDTH - 1) / (r * 2.6)));
    const marbles = Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / cols), inRow = Math.min(cols, count - row * cols);
      const x = WIDTH / 2 + (i % cols - (inRow - 1) / 2) * r * 2.6, y = START_Y - r - row * r * 2.4;
      return { id: i, x, y, px: x, py: y, vx: (random() - 0.5) * 3, vy: 0, best: y, stallY: y, idle: 0, kicks: 0, springs: 0, rank: 0 };
    });
    // 회전은 매번 같은 각도만큼 돌리는 곱셈으로 계산한다.
    const spinners = course.spinners.map(s => {
      const half = s.speed * STEP / 2, base = 1 + half * half;
      return { ...s, cos: 1, sin: 0, turnCos: (1 - half * half) / base, turnSin: 2 * half / base };
    });

    // 높이 1칸마다 닿을 수 있는 장애물을 모아 둔다.
    const rows = Array.from({ length: Math.ceil(course.floor) + 2 }, () => ({ walls: [], pegs: [], spinners: [], springs: [], barriers: [] }));
    const register = (kind, item, top, bottom) => {
      for (let i = Math.max(0, Math.floor(top - 0.6)); i <= Math.min(rows.length - 1, Math.floor(bottom + 0.6)); i++) rows[i][kind].push(item);
    };
    for (const [kind, items] of [['walls', course.walls], ['springs', course.springs]]) {
      for (const item of items) {
        const { x1, y1, x2, y2 } = item, dx = x2 - x1, dy = y2 - y1, length = Math.sqrt(dx * dx + dy * dy);
        const top = Math.min(y1, y2), bottom = Math.max(y1, y2);
        register(kind, item, top, bottom);
        register('barriers', { x1, y1, length, tx: dx / length, ty: dy / length }, top, bottom);
      }
    }
    for (const p of course.pegs) register('pegs', p, p.y - p.radius, p.y + p.radius);
    for (const s of spinners) register('spinners', s, s.y - s.arm, s.y + s.arm);

    const sim = { time: 0, course, r, marbles, spinners, finished: [], order: [...marbles], winner: null, winners: null, camera: START_Y, prevCamera: START_Y };

    // 구슬을 (x, y)에서 밀어낸다. 닿은 면이 (sx, sy)로 움직이고 있으면 그만큼 함께 튕긴다.
    function bounce(m, x, y, reach, bounciness, sx = 0, sy = 0, kick = 0) {
      const dx = m.x - x, dy = m.y - y, square = dx * dx + dy * dy;
      if (square >= reach * reach || square === 0) return;
      const d = Math.sqrt(square), nx = dx / d, ny = dy / d;
      m.x = x + nx * reach;
      m.y = y + ny * reach;
      const hit = (m.vx - sx) * nx + (m.vy - sy) * ny;
      if (hit >= 0) return;
      const push = -hit * (1 + bounciness) + kick;
      m.vx += nx * push;
      m.vy += ny * push;
      return true;
    }
    const clamp = (v, min, max) => v < min ? min : v > max ? max : v;
    const THICK = 0.09;

    function collide(m) {
      const row = rows[clamp(Math.floor(m.y), 0, rows.length - 1)];
      for (const w of row.walls) {
        const ax = w.x2 - w.x1, ay = w.y2 - w.y1;
        const t = clamp(((m.x - w.x1) * ax + (m.y - w.y1) * ay) / (ax * ax + ay * ay), 0, 1);
        bounce(m, w.x1 + ax * t, w.y1 + ay * t, r + THICK, 0.3);
      }
      for (const p of row.pegs) if (bounce(m, p.x, p.y, r + p.radius, p.isBumper ? 0.6 : 0.5, 0, 0, p.isBumper ? 1.6 : 0)) p.hitAt = sim.time;
      for (const s of row.springs) {
        const ax = s.x2 - s.x1, ay = s.y2 - s.y1;
        const t = clamp(((m.x - s.x1) * ax + (m.y - s.y1) * ay) / (ax * ax + ay * ay), 0, 1);
        // 내려가지 못하고 거듭 튀면 힘이 줄어 언젠가는 벗어난다.
        if (bounce(m, s.x1 + ax * t, s.y1 + ay * t, r + THICK, 0.1, 0, 0, s.power / (1 + m.springs * 0.4))) {
          m.springs++;
          s.hitAt = sim.time;
        }
      }
      for (const s of row.spinners) {
        for (let bar = 0; bar < s.bars; bar++) {
          const [ax, ay] = MarbleRun.barAt(s, bar);
          const t = clamp((m.x - s.x) * ax + (m.y - s.y) * ay, -s.arm, s.arm);
          bounce(m, s.x + ax * t, s.y + ay * t, r + THICK, 0.3, -ay * t * s.speed, ax * t * s.speed);
        }
      }
    }

    // 구슬끼리 겹친 것을 밀어낸 뒤에도 한 프레임에 벽의 반대편으로 건너갈 수 없다.
    function stopAtBarrier(m) {
      const dx = m.x - m.px, dy = m.y - m.py;
      const first = clamp(Math.floor(Math.min(m.py, m.y)), 0, rows.length - 1);
      const last = clamp(Math.floor(Math.max(m.py, m.y)), first, rows.length - 1);
      let stop = 1, nx = 0, ny = 0;
      for (let row = first; row <= last && stop > 0; row++) {
        for (const { x1, y1, length, tx, ty } of rows[row].barriers) {
          const from = (m.py - y1) * tx - (m.px - x1) * ty;
          const change = dy * tx - dx * ty;
          if (!change || from * (from + change) > 0) continue;
          const cross = -from / change;
          const along = (m.px + dx * cross - x1) * tx + (m.py + dy * cross - y1) * ty;
          if (along < 0 || along > length) continue;
          const contact = Math.max(0, (Math.abs(from) - r - THICK) / Math.abs(change));
          if (contact >= stop) continue;
          stop = contact;
          const side = change > 0 ? -1 : 1;
          nx = -ty * side; ny = tx * side;
        }
      }
      if (stop === 1) return;
      m.x = m.px + stop * dx;
      m.y = m.py + stop * dy;
      const hit = m.vx * nx + m.vy * ny;
      if (hit < 0) { m.vx -= nx * hit * 1.3; m.vy -= ny * hit * 1.3; }
    }

    sim.step = () => {
      sim.time += STEP;
      for (const s of spinners) {
        const cos = s.cos * s.turnCos - s.sin * s.turnSin;
        s.sin = s.sin * s.turnCos + s.cos * s.turnSin;
        s.cos = cos;
      }
      const lead = sim.order[0].y;
      for (const m of marbles) {
        m.px = m.x; m.py = m.y;
        const isDone = m.y > course.finish;
        // 1등은 조금 천천히, 뒤처진 구슬은 빨리 떨어뜨려 함께 보이고 역전이 자주 나오게 한다.
        const gravity = isDone ? 9 : (m === sim.order[0] ? 5 : 6.5) + clamp((lead - m.y - 1) * 1.5, 0, 12);
        m.vy += gravity * STEP;
        const drag = 1 - 0.55 * STEP;
        m.vx *= drag; m.vy *= drag;
        const speed = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
        if (speed > 9) { m.vx *= 9 / speed; m.vy *= 9 / speed; }
        m.x += m.vx * STEP;
        m.y += m.vy * STEP;
        if (isDone) continue;
        // 걸린 구슬은 벽 충돌을 유지한 채 위와 옆으로 튕겨 다른 경로를 찾게 한다.
        if (m.y > m.best + 0.2) { m.best = m.y; m.kicks = 0; m.springs = 0; }
        if (Math.abs(m.y - m.stallY) > 0.4) { m.stallY = m.y; m.idle = 0; }
        else m.idle += STEP;
        if (m.idle > 1.8) {
          m.idle = 0;
          const boost = Math.min(m.kicks++, 3);
          m.vx = (random() < 0.5 ? -1 : 1) * (3 + random() * 2.2 + boost * 0.7);
          m.vy = -1.8 - random() * 2.2 - boost;
        }
      }
      for (let i = 0; i < count; i++) {
        const a = marbles[i];
        for (let j = i + 1; j < count; j++) {
          const b = marbles[j], dy = b.y - a.y;
          if (dy > r * 2 || dy < -r * 2) continue;
          const dx = b.x - a.x, square = dx * dx + dy * dy;
          if (square >= r * r * 4 || square === 0) continue;
          const d = Math.sqrt(square), nx = dx / d, ny = dy / d, push = (r * 2 - d) / 2;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
          const hit = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (hit <= 0) continue;
          const impulse = hit * 0.75;
          a.vx -= nx * impulse; a.vy -= ny * impulse;
          b.vx += nx * impulse; b.vy += ny * impulse;
        }
      }
      for (const m of marbles) {
        collide(m);
        if (m.x < r) { m.x = r; if (m.vx < 0) m.vx *= -0.5; }
        if (m.x > WIDTH - r) { m.x = WIDTH - r; if (m.vx > 0) m.vx *= -0.5; }
        if (m.y > course.floor - r) { m.y = course.floor - r; if (m.vy > 0) m.vy *= -0.4; }
        stopAtBarrier(m);
      }
      // 같은 순간에 들어오면 더 멀리 간 구슬이 앞선다.
      const arrived = marbles.filter(m => !m.rank && m.y > course.finish).sort((a, b) => b.y - a.y || a.id - b.id);
      for (const m of arrived) { sim.finished.push(m); m.doneAt = sim.time; m.rank = sim.finished.length; }
      if (sim.winner === null && sim.finished.length) sim.winner = sim.finished[0].id;
      if (!sim.winners && sim.finished.length >= goal) sim.winners = sim.finished.slice(0, goal).map(m => m.id);
      sim.order.sort((a, b) => (a.rank || 999) - (b.rank || 999) || b.y - a.y || a.id - b.id);

      // 카메라는 1등을 부드럽게 따라간다. 들어온 뒤에는 결승선에 머문다.
      // 여럿을 뽑으면, 결승선이 보이는 만큼만 되돌아가 다음에 들어올 구슬을 비춘다.
      const target = sim.winner === null ? sim.order[0].y : sim.winners ? course.finish : Math.min(course.finish, Math.max(course.finish - 3, sim.order[sim.finished.length].y));
      sim.prevCamera = sim.camera;
      sim.camera += (target - sim.camera) * 4 * STEP;
    };
    sim.order.sort((a, b) => b.y - a.y || a.id - b.id);
    return sim;
  },

  // 몇 판을 미리 굴려 보고, 길이가 적당하고 막판까지 접전인 판을 고른다. 같은 seed면 항상 같은 판이다.
  plans: new Map(),
  plan(count, seed, goal = 1) {
    const key = [count, seed, goal].join('/');
    if (this.plans.has(key)) return this.plans.get(key);
    const LIMIT = 42, [MIN, MAX] = this.SECONDS;
    let best = null, sections = 8;
    for (let i = 0; i < (count <= 10 ? 24 : 12); i++) {
      const simSeed = (seed + i * 7919) >>> 0;
      const sim = this.createSim(count, simSeed, sections, goal);
      const leaders = [];
      let steps = 0;
      while (!sim.winners && sim.time < 150) {
        sim.step();
        if (steps++ % 60 === 0) leaders.push(sim.order[goal - 1].id);
      }
      const seconds = steps * this.STEP;
      const changes = leaders.slice(Math.floor(leaders.length * 0.6)).filter((id, j, list) => j && id !== list[j - 1]).length;
      const gap = count > goal ? sim.course.finish - sim.order[goal].y : 0;   // 아깝게 떨어진 구슬이 뒤처진 거리
      const penalty = Math.max(0, MIN - seconds) * 8 + Math.max(0, seconds - MAX) * 8 + (seconds > LIMIT ? 1000 : 0)
        + (count > 1 ? Math.max(0, 3 - changes) * 2 + Math.max(0, gap - 2) : 0);
      if (!best || penalty < best.penalty) best = { simSeed, sections, steps, winners: sim.winners || sim.order.slice(0, goal).map(m => m.id), penalty, seconds };
      if (penalty === 0 || (i >= 5 && penalty < 8 && seconds >= MIN && seconds <= MAX)) break;
      // 길이가 맞지 않으면 다음 판의 장애물 수를 조절한다.
      if (seconds < MIN || seconds > MAX) sections = Math.max(3, Math.min(20, Math.round(sections * (MIN + MAX) / 2 / seconds)));
    }
    this.plans.set(key, best);
    return best;
  },

  durationMs(count, seed, goal) {
    return this.START_MS + this.runMs(this.plan(count, seed, goal).steps * this.STEP * 1000) + this.OUTRO_MS;
  },

  // 느려지는 구간까지 넣은, 출발부터 결승까지 걸리는 시간. finish: 보통 속도로 굴릴 때 걸리는 시간
  runMs(finish) {
    const slow = Math.min(finish, this.SLOW_MS);
    return finish - slow + slow * 2 / (1 + this.SLOW_RATE);
  },
  // 출발한 뒤 ms가 지났을 때, 보통 속도로 굴린 것으로 치면 얼마나 지났는지
  simTime(ms, finish) {
    const slow = Math.min(finish, this.SLOW_MS), length = slow * 2 / (1 + this.SLOW_RATE);
    const t = ms - (finish - slow);
    if (t <= 0) return Math.max(0, ms);
    if (t < length) return finish - slow + t - (1 - this.SLOW_RATE) * t * t / (2 * length);
    return finish + (t - length) * 0.5;
  },

  // ---------- 그리기 ----------
  color: i => GameTools.personColor(i),

  createScene(game) {
    const { participants, seed } = game, winners = GameTools.winnersOf(game), goal = GameTools.goalOf(game), winning = new Set(winners);
    const { WIDTH, START_Y, INTRO_MS, START_MS } = this;
    const STEP_MS = this.STEP * 1000;
    const count = participants.length, plan = this.plan(count, seed, goal);
    const sim = this.createSim(count, plan.simSeed, plan.sections, goal);
    const { course, r } = sim;
    const totalSteps = plan.steps + Math.floor(this.AFTER_MS / STEP_MS);
    const finishMs = this.runMs(plan.steps * STEP_MS);
    const waiting = sim.marbles.map(({ x, y }) => ({ x, y }));   // 시작 전에는 참가자 순서대로 선다

    // 자리마다 누가 앉을지 섞어 정한 뒤, 1등 자리에 당첨자를 앉힌다.
    const dice = GameTools.random(seed ^ 0x3c6ef372);
    const personAt = participants.map((_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(dice() * (i + 1));
      [personAt[i], personAt[j]] = [personAt[j], personAt[i]];
    }
    winners.forEach((person, i) => {
      const seat = personAt.indexOf(person);
      [personAt[seat], personAt[plan.winners[i]]] = [personAt[plan.winners[i]], personAt[seat]];
    });
    const clamp = v => Math.max(0, Math.min(1, v));
    const mix = (a, b, v) => a + (b - a) * v;
    let steps = 0, farthest = START_Y;   // farthest: 1등이 지금까지 가장 멀리 간 곳

    function ball(ctx, x, y, radius, color) {
      GameTools.ball(ctx, x, y, radius, color);
      ctx.beginPath();
      ctx.arc(x - radius * 0.3, y - radius * 0.35, radius * 0.25, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffffb0';
      ctx.fill();
    }

    return {
      draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
        // 공개한 뒤에도 나머지 구슬은 이어서 굴러간다.
        const runMs = elapsed - START_MS + (isRevealed ? revealedMs : 0);
        const simMs = Math.min(totalSteps * STEP_MS, this.simTime(runMs, plan.steps * STEP_MS));
        const targetSteps = Math.min(totalSteps, Math.ceil(simMs / STEP_MS - 1e-6));
        while (steps < targetSteps) { sim.step(); steps++; farthest = Math.max(farthest, sim.order[0].y); }
        const progress = (farthest - START_Y) / (course.finish - START_Y);
        const ranked = clamp((progress - this.RANK_FROM) / (this.RANK_FULL - this.RANK_FROM));   // 순위가 나타난 정도
        const part = clamp(1 - (steps - simMs / STEP_MS));
        const intro = clamp(elapsed / (INTRO_MS - 300)), move = intro * intro * (3 - 2 * intro);

        // 1등이 화면의 60% 높이쯤에 오게 한다.
        // 옆으로 긴 화면에서는 코스를 가운데에 두어, 아래로 보이는 길이가 너무 짧아지지 않게 한다.
        const unit = Math.min(w, h * 1.1) / WIDTH, viewH = h / unit, side = (w - unit * WIDTH) / 2;
        const camera = mix(sim.prevCamera, sim.camera, part);
        const top = Math.max(0, Math.min(course.floor + 0.3 - viewH, camera - viewH * 0.6));
        const toX = x => side + x * unit, toY = y => (y - top) * unit;
        const isSeen = (from, to) => to > top - 1 && from < top + viewH + 1;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, 10);
        ctx.clip();
        ctx.fillStyle = '#122f2c';
        ctx.fillRect(0, 0, w, h);
        // 내려가는 느낌이 나도록 배경에 줄을 넣는다.
        ctx.fillStyle = '#183d39';
        for (let y = Math.floor(top / 4) * 4; y < top + viewH; y += 4) ctx.fillRect(0, toY(y), w, unit * 2);
        if (side > 1) {
          ctx.fillStyle = '#0c2321';
          ctx.fillRect(0, 0, side, h);
          ctx.fillRect(w - side, 0, side, h);
        }

        // 결승선
        if (isSeen(course.finish, course.floor)) {
          const cell = 0.5;
          for (let i = 0; i < WIDTH / cell; i++) {
            for (let j = 0; j < 2; j++) {
              ctx.fillStyle = (i + j) % 2 ? '#fff' : GameTools.INK;
              ctx.fillRect(toX(i * cell), toY(course.finish + j * cell / 2), cell * unit + 0.5, cell * unit / 2 + 0.5);
            }
          }
          ctx.fillStyle = '#5b4a35';
          ctx.fillRect(side, toY(course.floor), unit * WIDTH, unit);
        }

        ctx.lineCap = 'round';
        const line = (x1, y1, x2, y2, color) => {
          ctx.beginPath();
          ctx.moveTo(toX(x1), toY(y1));
          ctx.lineTo(toX(x2), toY(y2));
          ctx.strokeStyle = color;
          ctx.lineWidth = unit * 0.18;
          ctx.stroke();
        };
        if (elapsed < START_MS) line(0, START_Y + 0.09, WIDTH, START_Y + 0.09, '#f4b942'); // 출발 문
        for (const s of course.walls) if (isSeen(s.y1, s.y2)) line(s.x1, s.y1, s.x2, s.y2, '#a9cdc8');
        for (const s of course.springs) {
          if (!isSeen(Math.min(s.y1, s.y2) - 1, Math.max(s.y1, s.y2) + 1)) continue;
          // 맞으면 출렁인다.
          const age = Math.max(0, sim.time - s.hitAt), wobble = age < 0.6 ? Math.cos(age * 30) * (1 - age / 0.6) * 0.45 : 0;
          const midX = toX((s.x1 + s.x2) / 2), midY = toY((s.y1 + s.y2) / 2 + wobble);
          for (const [color, width] of [['#d6408f', 0.3], ['#ff9ad0', 0.12]]) {
            ctx.beginPath();
            ctx.moveTo(toX(s.x1), toY(s.y1));
            ctx.quadraticCurveTo(midX, midY, toX(s.x2), toY(s.y2));
            ctx.strokeStyle = color;
            ctx.lineWidth = unit * width;
            ctx.stroke();
          }
          for (const [x, y] of [[s.x1, s.y1], [s.x2, s.y2]]) GameTools.ball(ctx, toX(x), toY(y), unit * 0.17, '#fff');
        }
        for (const p of course.pegs) {
          if (!isSeen(p.y - 1, p.y + 1)) continue;
          GameTools.ball(ctx, toX(p.x), toY(p.y), p.radius * unit, p.isBumper ? '#e8705f' : '#a9cdc8');
          if (p.isBumper) GameTools.ball(ctx, toX(p.x), toY(p.y), p.radius * unit * 0.6, '#ffd0c8');
        }
        for (const s of sim.spinners) {
          if (!isSeen(s.y - s.arm, s.y + s.arm)) continue;
          for (let bar = 0; bar < s.bars; bar++) {
            const [ax, ay] = this.barAt(s, bar);
            line(s.x - ax * s.arm, s.y - ay * s.arm, s.x + ax * s.arm, s.y + ay * s.arm, '#f4b942');
          }
          GameTools.ball(ctx, toX(s.x), toY(s.y), unit * 0.16, '#fff');
        }

        // 화면에 보이는 것에 부딪힐 때만 소리를 낸다.
        const hits = list => list.map(({ hitAt = -9 }) => hitAt * 1000);
        Sfx.events('spring', hits(course.springs.filter(s => isSeen(Math.min(s.y1, s.y2), Math.max(s.y1, s.y2)))), sim.time * 1000);
        Sfx.events('bounce', hits(course.pegs.filter(p => p.isBumper && isSeen(p.y, p.y))), sim.time * 1000);
        Sfx.events('ding', sim.finished.slice(0, goal - 1).map(({ doneAt }) => doneAt * 1000), sim.time * 1000);

        // 구슬과 닉네임. 앞선 구슬을 나중에 그려 위에 보이게 한다.
        const isStarted = winners.length > 0;
        const spots = sim.order.map((m, place) => {
          const person = isStarted ? personAt[m.id] : m.id;
          const x = mix(m.px, m.x, part), y = mix(m.py, m.y, part), from = waiting[person];
          return { person, place, x: toX(mix(from.x, x, isStarted ? move : 1)), y: toY(mix(from.y, y, isStarted ? move : 1)) };
        }).filter(({ y }) => y > -unit && y < h + unit).reverse();
        // 당첨자가 가운데로 나오기 시작하면 그 구슬은 그리지 않는다.
        const isOut = person => isRevealed && revealedMs > 0 && winning.has(person);
        for (const { person, x, y } of spots) if (!isOut(person)) ball(ctx, x, y, r * unit, this.color(person));
        const tagSize = Math.max(9, Math.min(15, unit * (count <= 12 ? 0.32 : 0.27)));
        const isRunning = elapsed > START_MS;
        for (const { person, place, x, y } of spots) {
          if (isOut(person)) continue;
          const isLeader = ranked > 0 && place < goal;
          if (isLeader) {
            ctx.globalAlpha = ranked;
            ctx.beginPath();
            ctx.arc(x, y, r * unit + 2, 0, Math.PI * 2);
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#ffd36b';
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          const size = isLeader ? tagSize * (1 + 0.25 * ranked) : tagSize;
          GameTools.tag(ctx, participants[person].name, x, y - r * unit - size * 0.65, size, w, count <= 12 || (ranked > 0 && place < 5));
        }

        // 오른쪽 위: 지금 순위, 오른쪽 끝: 전체 코스에서의 위치
        if (isRunning) {
          GameKit.ranking(ctx, w, h, sim.order.slice(0, 5).map(m => ({ name: participants[personAt[m.id]].name, color: this.color(personAt[m.id]) })), { total: count, goal, right: 20, alpha: ranked });
          const mapTop = 12, mapH = h - 24, mapX = w - 9;
          GameTools.box(ctx, mapX - 2, mapTop, 4, mapH, 2, '#ffffff40');
          for (const m of [...sim.order].reverse()) {
            const y = mapTop + mapH * clamp((m.y - START_Y) / (course.finish - START_Y));
            GameTools.ball(ctx, mapX, y, ranked > 0 && m === sim.order[0] ? 3.5 + 1.5 * ranked : 3.5, this.color(personAt[m.id]));
          }
        }

        GameTools.countdown(ctx, 0, 0, w, h, elapsed - INTRO_MS);

        // 1등이 들어온 순간 폭죽이 터지고, 이어서 당첨자가 가운데로 나온다.
        let head;
        const cheerMs = runMs - finishMs;
        if (sim.winners && isStarted && cheerMs > 0) {
          const near = isRevealed ? clamp(revealedMs / 700) : 0, zoom = near * near * (3 - 2 * near);
          if (zoom === 0) GameTools.popper(ctx, w, h, cheerMs);
          else {
            const people = winners.map(winner => {
              const spot = spots.find(({ person }) => person === winner) || { x: w / 2, y: h };
              return { name: participants[winner].name, color: this.color(winner), from: { x: spot.x, ground: spot.y, size: r * unit * 2 } };
            });
            head = GameTools.heroes(ctx, { left: 0, top: 0, width: w, height: h }, { people, zoom, ms: cheerMs, shade: 0.75 });
          }
          // 1등! 글자는 톡 튀어나왔다가, 당첨자가 나오면 사라진다.
          const p = clamp(cheerMs / 300), size = Math.min(w, h) * 0.2 * (0.5 + 0.5 * Math.sin(p * Math.PI * 0.62) / Math.sin(Math.PI * 0.62));
          ctx.globalAlpha = p * (1 - zoom);
          GameTools.tag(ctx, goal > 1 ? '당첨!' : '1등!', w / 2, h * 0.3, size, w, true);
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        return head;
      }
    };
  }
};

GAMES.marble = {
  title: '마블 룰렛',
  autoReveal: true,
  revealMs: MarbleRun.REVEAL_MS,
  durationMs: (count, seed, goal) => MarbleRun.durationMs(count, seed, goal),
  isMulti: true,
  create: game => MarbleRun.createScene(game)
};
