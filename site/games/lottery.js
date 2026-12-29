// 로또 추첨 게임. 누구 공인지는 시작 후 3초에 걸쳐 가려진다.
// 실제 공기 혼합식 추첨기처럼, 바람으로 섞다가 위쪽 구멍이 열리면 공 하나가 관으로 빨려 올라가 붙잡힌다.
// 그 순간 바람이 꺼져 나머지는 가라앉고, 뽑힌 공은 투명한 관을 타고 내려와 받침대로 굴러 나온다.
//
// 새 추첨 게임을 추가하려면 이 파일처럼 GAMES에 등록하고 index.html, admin.html, test.html에 script를 추가한다.
// 게임 선정 목록과 룰렛에는 저절로 들어간다.
//   title       게임 이름. 화면에는 "로또 게임!"처럼 나온다
//   durationMs  시작부터 하나가 뽑힐 때까지의 시간. 판마다 다르면 durationMs(인원, seed) 함수로 만든다
//   create({ participants, winner, seed })
//     → { draw(ctx, 너비, 높이, 지난시간ms, 공개했는지, 공개한 뒤 지난시간ms) }
//   revealMs    (선택) 공개 연출의 길이. 이 시간이 지나야 문구와 당첨자 표에 결과가 나온다.
//               지정하면 공개한 뒤에도 계속 그려지므로, 연출이 끝난 뒤의 움직임도 넣을 수 있다
// 당첨자(winner, 0부터)는 미리 정해져 온다. 게임은 그 결과로 끝나는 장면을 보여 주기만 한다.
// 공개하기 전에는 누가 뽑혔는지 화면에 드러나지 않게 한다.
// 모든 화면이 같은 장면을 보도록 Math.random 대신 GameTools.random(seed)를 쓴다.
// 이전 결과에 이어서 계산하는 움직임이나 인원 배정에는 Math.sin, Math.hypot, ** 등도 쓰지 않는다.
// 브라우저마다 끝자리가 달라 점점 벌어진다. 사칙연산과 Math.sqrt는 어디서나 같다. (그 순간의 그리기에만 쓰는 것은 괜찮다.)
// 참가자가 확정되면 시작 전에도 지난시간 0으로 그려지며, 이때 winner는 아직 없다.
GAMES.lottery = {
  title: '로또',
  durationMs: 11500,

  create({ participants, winner, seed }) {
    const STEP_MS = 1000 / 60;
    const HIDE_END = 3000;
    const CATCH_START = 6000;  // 구멍이 열려 공 하나가 끌려가기 시작한다
    const MIX_END = 7000;      // 공이 구멍에 들어가고 바람이 꺼진다
    const TOP = 7400;          // 관 꼭대기에 붙잡힌다
    const GO_DOWN = 8900;      // 나머지가 잠잠해지면 내려오기 시작한다
    const TUBE_END = 10100;    // 관을 빠져나온다
    const EXIT_END = 11200;    // 받침대에 멈춘다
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

    // 뽑힐 공은 하던 움직임에서 부드럽게 이어져 위쪽 구멍으로 끌려간다. (곡선의 시작 속도 = 지금 속도)
    let caught = null;
    function pullToMouth(b, now) {
      caught ||= { x: b.x, y: b.y, vx: b.vx, vy: b.vy };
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
      const pulled = now > CATCH_START ? balls[winner] : null, isGone = now > MIX_END;
      if (pulled && !isGone) pullToMouth(pulled, now);
      for (const b of balls) {
        if (b === pulled) continue;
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
          if (isGone && (a === pulled || b === pulled)) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = length(dx, dy) || 0.0001;
          if (d >= r * 2) continue;
          const nx = dx / d, ny = dy / d, push = (r * 2 - d) / 2;
          // 끌려가는 공은 밀리지 않고 다른 공만 비켜난다.
          if (a !== pulled) { a.x -= nx * push; a.y -= ny * push; }
          if (b !== pulled) { b.x += nx * push; b.y += ny * push; }
          const hit = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (hit <= 0) continue;
          const impulse = hit * (isMixing ? 0.95 : 0.6);
          if (a !== pulled) { a.vx -= nx * impulse; a.vy -= ny * impulse; }
          if (b !== pulled) { b.vx += nx * impulse; b.vy += ny * impulse; }
        }
      }
      for (const b of balls) {
        if (b === pulled) continue;
        const d = length(b.x, b.y), limit = 1 - r;
        if (d <= limit) continue;
        const nx = b.x / d, ny = b.y / d;
        b.x = nx * limit; b.y = ny * limit;
        const out = b.vx * nx + b.vy * ny;
        if (out > 0) { b.vx -= nx * out * 1.6; b.vy -= ny * out * 1.6; }
      }
    }

    for (let i = 0; i < 240; i++) step(false); // 시작 전에는 바닥에 가라앉은 모습
    let simulated = 0;

    return {
      draw(ctx, w, h, elapsed, isRevealed) {
        while (simulated + STEP_MS <= elapsed) {
          simulated += STEP_MS;
          step(simulated < MIX_END, simulated);
        }
        const clamp = v => Math.max(0, Math.min(1, v));
        const mix = (a, b, v) => a + (b - a) * v;
        // 통, 통 꼭대기에서 오른쪽으로 돌아 내려오는 관, 가운데 앞의 받침대
        const R = Math.min(h * 0.315, w * 0.35);
        const small = r * R, tube = Math.max(small * 1.25, 9), bigR = h * 0.105;
        const cx = w / 2 - tube, cy = h * 0.05 + tube * 2.2 + R;
        const topY = cy - R - tube * 1.1, side = cx + R + tube * 1.5, bend = tube * 1.9;
        const tubeEnd = cy + R * 0.72;
        const trayX = w / 2, trayY = h * 0.985 - bigR;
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
        // 관 꼭대기 가로 부분의 한가운데에서 붙잡힌다.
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
        const slopeAt = p => {
          const q = 1 - p, radius = mix(small, bigR, p);
          const x = q * q * side + 2 * q * p * side + p * p * trayX;
          const floor = q * q * (tubeEnd + small) + 2 * q * p * (trayY + bigR) + p * p * (trayY + bigR);
          return { x, y: floor - radius, radius, floor };
        };
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i <= 16; i++) {
          const { x, floor } = slopeAt(i / 16);
          ctx.lineTo(x + tube * (1 - i / 16), floor + 2);
        }
        ctx.lineTo(trayX - bigR * 1.3, trayY + bigR + 2);
        ctx.lineTo(trayX - bigR * 1.3, trayY + bigR * 0.6);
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
        // 뽑힌 공이 내려오기 직전에 남은 공들이 흐려진다.
        const dim = clamp((elapsed - (GO_DOWN - 500)) / 500);
        const shown = balls.map((b, i) => ({ x: cx + b.x * R, y: cy + b.y * R, i }))
          .filter(({ i }) => !(i === winner && elapsed >= MIX_END));
        for (const { x, y, i } of shown) {
          ctx.globalAlpha = 1 - 0.5 * dim;
          if (hidden < 1) GameTools.ball(ctx, x, y, small, GameTools.color(i));
          ctx.globalAlpha *= hidden;
          GameTools.ball(ctx, x, y, small, '#d6dfe6');
        }
        ctx.globalAlpha = 1 - hidden;
        const tagSize = Math.max(9, Math.min(14, small * 0.8));
        if (hidden < 1) for (const { x, y, i } of shown) GameTools.tag(ctx, participants[i].name, x, y, tagSize, w);
        ctx.globalAlpha = 1;

        // 통 테두리. 구멍은 공이 뽑힐 때만 열린다.
        const open = winner === undefined ? 0 : clamp((elapsed - CATCH_START) / 250) - clamp((elapsed - MIX_END - 150) / 250);
        const hole = Math.asin(Math.min(0.9, tube / R)) * open;
        ctx.beginPath();
        ctx.arc(cx, cy, R, -Math.PI / 2 + hole, Math.PI * 1.5 - hole);
        ctx.lineWidth = Math.max(3, R * 0.035);
        ctx.strokeStyle = '#a9cdc8';
        ctx.stroke();

        if (winner === undefined || elapsed < MIX_END) return;
        // 뽑힌 공: 관을 타고 올라가 붙잡혔다가, 내려와 비탈을 구르며 커진다.
        let spot;
        if (elapsed < GO_DOWN) {
          const p = clamp((elapsed - MIX_END) / (TOP - MIX_END));
          const settle = Math.max(0, 1 - (elapsed - TOP) / 700);
          spot = { ...along(holdAt * (1 - (1 - p) ** 2) + (p < 1 ? 0 : Math.sin((elapsed - TOP) / 70) * small * 0.35 * settle)), radius: small };
        } else if (elapsed < TUBE_END) {
          const p = (elapsed - GO_DOWN) / (TUBE_END - GO_DOWN);
          spot = { ...along(mix(holdAt, total, p * p)), radius: small };
        } else {
          const p = clamp((elapsed - TUBE_END) / (EXIT_END - TUBE_END));
          spot = slopeAt(1 - (1 - p) ** 2);
        }
        const isOut = elapsed >= TUBE_END;
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, spot.radius + 2, 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffd36b';
        ctx.stroke();
        GameTools.ball(ctx, spot.x, spot.y, spot.radius,
          isRevealed ? GameTools.color(winner) : '#fff', isRevealed ? participants[winner].name : isOut ? '?' : '');
      }
    };
  }
};
