// 로또 추첨 게임. 누구 공인지는 시작 후 3초에 걸쳐 가려진다.
// 실제 공기 혼합식 추첨기처럼, 바람으로 섞다가 위쪽 구멍이 열리면 공 하나가 관으로 빨려 올라가 붙잡힌다.
// 그 순간 바람이 꺼져 나머지는 가라앉고, 그동안 뽑힌 공은 투명한 관을 타고 내려와 뽑기 캡슐이 되어 받침대로 굴러 나온다.
// 공개하면 캡슐이 흔들리며 빛나다가 열리고, 당첨자가 튀어나온다.
//
// 새 추첨 게임을 추가하려면 이 파일처럼 GAMES에 등록하고 index.html, admin.html, test.html에 script를 추가한다.
// 게임 선정 목록과 룰렛에는 저절로 들어간다.
//   title       게임 이름. 화면에는 "로또 게임!"처럼 나온다
//   durationMs  시작부터 하나가 뽑힐 때까지의 시간. 판마다 다르면 durationMs(인원, seed) 함수로 만든다
//   create({ participants, winner, seed })
//     → { draw(ctx, 너비, 높이, 지난시간ms, 공개했는지, 공개한 뒤 지난시간ms) }
//     공개한 뒤에는 draw가 당첨자의 머리 위 자리 { x, y }를 돌려준다. 거기에 당첨자의 한마디가 말풍선으로 나온다
//   revealMs    (선택) 공개 연출의 길이. 이 시간이 지나야 문구와 당첨자 표에 결과가 나온다.
//               공개한 뒤에도 계속 그려지므로, 연출이 끝난 뒤의 움직임도 넣을 수 있다
//   autoReveal  (선택) true면 게임이 끝나는 순간 관리자가 누르지 않아도 바로 공개한다
//               revealMs와 autoReveal도 판마다 다르면 (인원, seed) 함수로 만든다
// 당첨자(winner, 0부터)는 미리 정해져 온다. 게임은 그 결과로 끝나는 장면을 보여 주기만 한다.
// 공개하기 전에는 누가 뽑혔는지 화면에 드러나지 않게 한다.
// 모든 화면이 같은 장면을 보도록 Math.random 대신 GameTools.random(seed)를 쓴다.
// 이전 결과에 이어서 계산하는 움직임이나 인원 배정에는 Math.sin, Math.hypot, ** 등도 쓰지 않는다.
// 브라우저마다 끝자리가 달라 점점 벌어진다. 사칙연산과 Math.sqrt는 어디서나 같다. (그 순간의 그리기에만 쓰는 것은 괜찮다.)
// 참가자가 확정되면 시작 전에도 지난시간 0으로 그려지며, 이때 winner는 아직 없다.
GAMES.lottery = {
  title: '로또',
  // 여럿을 뽑으면 앞의 공이 관을 내려오는 동안 다음 공이 나온다.
  GAP_MS: 1500,
  durationMs(count, seed, goal = 1) { return 10200 + (goal - 1) * this.GAP_MS; },
  isMulti: true,
  revealMs: 3600,

  create(game) {
    const { participants, seed } = game, winners = GameTools.winnersOf(game), goal = GameTools.goalOf(game), GAP = this.GAP_MS;
    const STEP_MS = 1000 / 60;
    const HIDE_END = 3000;
    const CATCH_START = 6000;  // 구멍이 열려 공 하나가 끌려가기 시작한다
    const MIX_END = 7000;      // 공이 구멍에 들어가고 바람이 꺼진다
    const TOP = 7500;          // 관 꼭대기에서 느려진다. 멈추지 않고 그대로 넘어간다
    const TUBE_END = 8800;     // 나머지가 가라앉는 동안 관을 타고 내려와 빠져나온다
    const EXIT_END = 9900;     // 받침대에 멈춘다
    const BURST = 1900, LIGHT_END = 3600;   // 공개한 뒤 캡슐이 열리는 때, 빛이 다 사라지는 때
    const count = participants.length;
    // 통의 반지름을 1로 두고 계산한다. 인원이 많을수록 공이 작아진다.
    const r = Math.min(0.13, Math.sqrt(0.3 / Math.max(1, count)));

    const random = GameTools.random(seed);

    const balls = participants.map(() => {
      let x, y;
      do { x = random() * 2 - 1; y = random() * 2 - 1; } while (x * x + y * y > 1);
      return { x: x * (1 - r), y: y * (1 - r), vx: 0, vy: 0 };
    });

    const length = (x, y) => Math.sqrt(x * x + y * y);

    // 뽑히는 순서. k번째 공은 GAP만큼씩 늦게 똑같은 길을 간다.
    winners.forEach((i, k) => { balls[i].late = k * GAP; });
    const isPulled = (b, now) => now - b.late > CATCH_START, isGone = (b, now) => now - b.late > MIX_END;   // late가 없으면 늘 거짓

    // 뽑힐 공은 하던 움직임에서 부드럽게 이어져 위쪽 구멍으로 끌려간다. (곡선의 시작 속도 = 지금 속도)
    function pullToMouth(b, now) {
      const caught = b.caught ||= { x: b.x, y: b.y, vx: b.vx, vy: b.vy };
      const seconds = (MIX_END - CATCH_START) / 1000, p = Math.min(1, (now - CATCH_START) / (MIX_END - CATCH_START));
      const q = 1 - p, h0 = (1 + 2 * p) * q * q, h1 = p * q * q, h2 = p * p * (3 - 2 * p), h3 = -p * p * q;
      const x = h0 * caught.x + h1 * caught.vx * seconds;
      const y = h0 * caught.y + h1 * caught.vy * seconds - h2 - h3 * 1.5;
      b.vx = (x - b.x) / (STEP_MS / 1000);
      b.vy = (y - b.y) / (STEP_MS / 1000);
      b.x = x; b.y = y;
    }

    function step(isMixing, now = 0) {
      const dt = STEP_MS / 1000;
      for (const b of balls) if (isPulled(b, now) && !isGone(b, now)) pullToMouth(b, now - b.late);
      for (const b of balls) {
        if (isPulled(b, now)) continue;
        b.vy += 4 * dt;
        if (isMixing) {
          b.vx += (-b.y * 5 + (random() - 0.5) * 34) * dt;
          b.vy += (b.x * 5 + (random() - 0.5) * 34) * dt;
          if (b.y > 0.55 && random() < 0.16) b.vy = -2.4 - random() * 1.8;
        } else {
          b.vx *= 0.97;
          b.vy *= 0.97;
        }
        const speed = length(b.vx, b.vy);
        if (speed > 4) { b.vx *= 4 / speed; b.vy *= 4 / speed; }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          const a = balls[i], b = balls[j];
          if (isGone(a, now) || isGone(b, now)) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = length(dx, dy) || 0.0001;
          if (d >= r * 2) continue;
          const nx = dx / d, ny = dy / d, push = (r * 2 - d) / 2;
          // 끌려가는 공은 밀리지 않고 다른 공만 비켜난다.
          const isFreeA = !isPulled(a, now), isFreeB = !isPulled(b, now);
          if (isFreeA) { a.x -= nx * push; a.y -= ny * push; }
          if (isFreeB) { b.x += nx * push; b.y += ny * push; }
          const hit = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (hit <= 0) continue;
          const impulse = hit * (isMixing ? 0.95 : 0.6);
          if (isFreeA) { a.vx -= nx * impulse; a.vy -= ny * impulse; }
          if (isFreeB) { b.vx += nx * impulse; b.vy += ny * impulse; }
        }
      }
      for (const b of balls) {
        if (isPulled(b, now)) continue;
        const d = length(b.x, b.y), limit = 1 - r;
        if (d <= limit) continue;
        const nx = b.x / d, ny = b.y / d;
        b.x = nx * limit; b.y = ny * limit;
        const out = b.vx * nx + b.vy * ny;
        if (out > 0) { b.vx -= nx * out * 1.6; b.vy -= ny * out * 1.6; }
      }
    }

    // 뽑기 캡슐. open: 위아래로 벌어진 정도(0~1)
    function capsule(ctx, x, y, radius, open = 0) {
      for (const side of [1, -1]) {
        ctx.save();
        ctx.globalAlpha *= 1 - open * open;
        ctx.translate(x - side * open * radius * 1.1, y + side * open * radius * 1.5);
        ctx.rotate(side * open * -0.9);
        ctx.beginPath();
        ctx.arc(0, 0, radius, side > 0 ? 0 : Math.PI, side > 0 ? Math.PI : Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = side > 0 ? '#fff6dc' : '#ef8fb5';
        ctx.fill();
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, radius * 0.07);
        ctx.strokeStyle = GameTools.INK;
        ctx.stroke();
        ctx.restore();
      }
      if (open > 0) return;
      GameTools.box(ctx, x - radius * 0.62, y - radius * 0.62, radius * 0.3, radius * 0.3, radius * 0.15, '#ffffffb0');
      GameTools.tag(ctx, '?', x, y + radius * 0.04, radius * 1.05, Infinity);
    }

    for (let i = 0; i < 240; i++) step(false); // 시작 전에는 바닥에 가라앉은 모습
    let simulated = 0;

    return {
      draw(ctx, w, h, elapsed, isRevealed, revealedMs) {
        while (simulated + STEP_MS <= elapsed) {
          simulated += STEP_MS;
          step(simulated < MIX_END + (goal - 1) * GAP, simulated);
        }
        // 공이 섞이는 소리, 관으로 빨려 드는 소리, 관에서 떨어지는 소리
        if (elapsed < MIX_END + (goal - 1) * GAP) Sfx.step('roll', Math.floor(elapsed / 170));
        if (winners.length) {
          Sfx.events('throw', winners.map((_, k) => MIX_END + k * GAP), elapsed);
          Sfx.events('bounce', winners.map((_, k) => TUBE_END + k * GAP), elapsed);
        }
        const clamp = v => Math.max(0, Math.min(1, v));
        const mix = (a, b, v) => a + (b - a) * v;
        // 통, 통 꼭대기에서 오른쪽으로 돌아 내려오는 관, 가운데 앞의 받침대
        const R = Math.min(h * 0.315, w * 0.35);
        const small = r * R, tube = Math.max(small * 1.25, 9), bigR = h * 0.105;
        const cx = w / 2 - tube, cy = h * 0.05 + tube * 2.2 + R;
        const topY = cy - R - tube * 1.1, side = cx + R + tube * 1.5, bend = tube * 1.9;
        const tubeEnd = cy + R * 0.72;
        const trayY = h * 0.985 - bigR, floorY = trayY + bigR;
        // 여럿이면 캡슐이 작아지고, 먼저 나온 것부터 왼쪽에 차례로 선다.
        const capR = goal === 1 ? bigR : bigR * Math.max(0.6, 1 - goal * 0.09), trayAt = k => w / 2 + (k - (goal - 1) / 2) * capR * 2.15, trayX = trayAt(goal - 1), firstX = trayAt(0);
        // 관의 가운데 선. 곧은 부분과 둥근 모서리를 잘게 나눈 점들이다.
        const path = [[cx, cy - R + small], [cx, topY + bend]];
        for (let a = 1; a <= 8; a++) path.push([cx + bend * (1 - Math.cos(a * Math.PI / 16)), topY + bend * (1 - Math.sin(a * Math.PI / 16))]);
        path.push([side - bend, topY]);
        for (let a = 1; a <= 8; a++) path.push([side - bend + bend * Math.sin(a * Math.PI / 16), topY + bend * (1 - Math.cos(a * Math.PI / 16))]);
        path.push([side, tubeEnd]);
        const along = distance => {
          for (let i = 1; i < path.length; i++) {
            const [x1, y1] = path[i - 1], [x2, y2] = path[i], d = Math.hypot(x2 - x1, y2 - y1);
            if (distance <= d || i === path.length - 1) return { x: mix(x1, x2, clamp(distance / d)), y: mix(y1, y2, clamp(distance / d)) };
            distance -= d;
          }
        };
        const total = path.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - path[i][0], y - path[i][1]), 0);
        // 관 꼭대기 가로 부분의 한가운데
        const holdAt = Math.abs(path[1][1] - path[0][1]) + bend * Math.PI / 2 + (side - cx - bend * 2) / 2;

        // 받침대
        ctx.fillStyle = '#17443f';
        ctx.beginPath();
        ctx.moveTo(cx - R * 0.35, cy + R * 0.85);
        ctx.lineTo(cx + R * 0.35, cy + R * 0.85);
        ctx.lineTo(cx + R * 0.5, h);
        ctx.lineTo(cx - R * 0.5, h);
        ctx.fill();

        // 관을 빠져나온 공이 굴러 내려오는 비탈
        const slopeAt = (p, bigR = capR) => {
          const q = 1 - p, radius = mix(small, bigR, p);
          const x = q * q * side + 2 * q * p * side + p * p * trayX;
          const floor = q * q * (tubeEnd + small) + 2 * q * p * floorY + p * p * floorY;
          return { x, y: floor - radius, radius, floor };
        };
        // k번째 캡슐이 비탈을 내려와 제자리까지 구르는 길. 하나만 뽑으면 비탈 끝이 곧 제자리다.
        const rollAt = (p, k) => {
          const eased = 1 - (1 - p) ** 2, flat = trayX - trayAt(k);
          if (goal === 1) return slopeAt(eased);
          const slope = Math.hypot(side - trayX, floorY - tubeEnd), gone = eased * (slope + flat);
          if (gone <= slope) return slopeAt(gone / slope);
          return { x: trayX - (gone - slope), y: floorY - capR, radius: capR };
        };
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i <= 16; i++) {
          const { x, floor } = slopeAt(i / 16);
          ctx.lineTo(x + tube * (1 - i / 16), floor + 2);
        }
        ctx.lineTo(firstX - capR * 1.3, trayY + bigR + 2);
        ctx.lineTo(firstX - capR * 1.3, trayY + bigR * 0.6);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#a9cdc8';
        ctx.stroke();

        const trace = (color, width) => {
          ctx.beginPath();
          for (const [x, y] of path) ctx.lineTo(x, y);
          ctx.lineCap = 'butt';
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.stroke();
        };
        trace('#a9cdc8', tube * 2 + 4);
        trace('#2b716b', tube * 2);
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.fillStyle = '#2b716b';
        ctx.fill();

        // 이름과 함께 색도 지운다. 색이 남으면 누구 공인지 짐작할 수 있기 때문이다.
        const hidden = Math.min(1, elapsed / HIDE_END);
        // 뽑힌 공이 내려오는 동안 남은 공들이 흐려진다.
        const dim = clamp((elapsed - (goal - 1) * GAP - TOP) / (TUBE_END - TOP));
        const shown = balls.map((b, i) => ({ x: cx + b.x * R, y: cy + b.y * R, i }))
          .filter(({ i }) => !(elapsed - balls[i].late >= MIX_END));
        for (const { x, y, i } of shown) {
          ctx.globalAlpha = 1 - 0.5 * dim;
          if (hidden < 1) GameTools.ball(ctx, x, y, small, GameTools.personColor(i));
          ctx.globalAlpha *= hidden;
          GameTools.ball(ctx, x, y, small, '#d6dfe6');
        }
        ctx.globalAlpha = 1 - hidden;
        const tagSize = Math.max(9, Math.min(14, small * 0.8));
        if (hidden < 1) for (const { x, y, i } of shown) GameTools.tag(ctx, participants[i].name, x, y, tagSize, w);
        ctx.globalAlpha = 1;

        // 통 테두리. 구멍은 공이 뽑힐 때만 열린다.
        const open = Math.max(0, ...winners.map((_, k) => clamp((elapsed - k * GAP - CATCH_START) / 250) - clamp((elapsed - k * GAP - MIX_END - 150) / 250)));
        const hole = Math.asin(Math.min(0.9, tube / R)) * open;
        ctx.beginPath();
        ctx.arc(cx, cy, R, -Math.PI / 2 + hole, Math.PI * 1.5 - hole);
        ctx.lineWidth = Math.max(3, R * 0.035);
        ctx.strokeStyle = '#a9cdc8';
        ctx.stroke();

        if (!winners.length || elapsed < MIX_END) return;
        const area = { left: 0, top: 0, width: w, height: h };
        if (isRevealed) {
          // 캡슐이 받침대에서 가운데로 나오며 커지고, 흔들리다가 열리면 당첨자가 튀어나온다.
          const out = clamp(revealedMs / 600), near = out * out * (3 - 2 * out);
          const y = mix(floorY - capR, h / 2, near), radius = mix(capR, goal === 1 ? Math.min(h * 0.22, w * 0.28) : Math.min(h * 0.2, w / goal * 0.4), near);
          let heads;
          ctx.globalAlpha = 0.6 * near;
          ctx.fillStyle = '#10202b';
          ctx.fillRect(0, 0, w, h);
          ctx.globalAlpha = 1;
          const xOf = k => mix(trayAt(k), w * (k + 0.5) / goal, near);
          winners.forEach((_, k) => GameTools.burst(ctx, w, h, revealedMs, {
            x: xOf(k), y, size: radius * 2, burst: BURST, end: LIGHT_END,
            item(isOpen, moveTo) {
              if (!isOpen) { moveTo(); capsule(ctx, 0, 0, radius); return; }
              const since = revealedMs - BURST, grow = clamp(since / 600);
              if (since < 900) capsule(ctx, xOf(k), y, radius, Math.max(0.001, 1 - (1 - since / 900) ** 2));
              if (k < goal - 1) return;   // 당첨자들은 빛줄기를 다 그린 뒤 한꺼번에 그린다
              heads = GameTools.heroes(ctx, area, {
                people: winners.map((i, j) => ({ name: participants[i].name, color: GameTools.personColor(i), from: { x: xOf(j), ground: y + radius * 0.5, size: radius } })),
                zoom: 1 - (1 - grow) ** 3, ms: since, shade: 0
              });
            }
          }));
          return heads;
        }
        // 뽑힌 공: 관을 타고 올라가 꼭대기에서 느려졌다가 스르륵 내려오고, 비탈을 구르며 커진다.
        const down = total - holdAt, slow = 0.3;   // slow: 꼭대기를 넘는 빠르기 (내려오는 평균 빠르기에 대한 비율)
        winners.forEach((_, k) => drawPicked(elapsed - k * GAP, k));
        function drawPicked(elapsed, k) {
          if (elapsed < MIX_END) return;
          let spot;
          if (elapsed < TOP) {
            const seconds = TOP - MIX_END, p = (elapsed - MIX_END) / seconds, q = 1 - p;
            const last = slow * down / (TUBE_END - TOP) * seconds;   // 꼭대기에서의 빠르기를 이어받게 한다
            spot = { ...along(holdAt * (p * p * (3 - 2 * p) + 2 * p * q * q) - last * p * p * q), radius: small };
          } else if (elapsed < TUBE_END) {
            const p = (elapsed - TOP) / (TUBE_END - TOP);
            spot = { ...along(holdAt + down * (slow * p + (1 - slow) * p * p)), radius: small };
          } else {
            const p = clamp((elapsed - TUBE_END) / (EXIT_END - TUBE_END));
            spot = rollAt(p, k);
          }
          const change = clamp((elapsed - TUBE_END) / 350);   // 관을 빠져나오며 캡슐로 바뀌는 정도
          if (change < 1) {
            ctx.beginPath();
            ctx.arc(spot.x, spot.y, spot.radius + 2, 0, Math.PI * 2);
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#ffd36b';
            ctx.stroke();
            GameTools.ball(ctx, spot.x, spot.y, spot.radius, '#fff');
          }
          ctx.globalAlpha = change;
          if (change > 0) capsule(ctx, spot.x, spot.y, spot.radius);
          ctx.globalAlpha = 1;
        }
      }
    };
  }
};
