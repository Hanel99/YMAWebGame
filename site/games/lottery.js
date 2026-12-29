// 로또 추첨 게임. 참가자 공을 섞다가 하나를 뽑는다. 누구 공인지는 시작 후 3초에 걸쳐 가려진다.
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
  durationMs: 10000,

  create({ participants, winner, seed }) {
    const STEP_MS = 1000 / 60;
    const HIDE_END = 3000;
    const MIX_END = 6000;
    const EXIT_START = 8500;   // 섞기를 멈추고 공이 가라앉아 잠잠해질 때까지 기다린다
    const EXIT_END = 9600;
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

    function step(isMixing) {
      const dt = STEP_MS / 1000;
      for (const b of balls) {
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
          const dx = b.x - a.x, dy = b.y - a.y, d = length(dx, dy) || 0.0001;
          if (d >= r * 2) continue;
          const nx = dx / d, ny = dy / d, push = (r * 2 - d) / 2;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
          const hit = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (hit <= 0) continue;
          const impulse = hit * (isMixing ? 0.95 : 0.6);
          a.vx -= nx * impulse; a.vy -= ny * impulse;
          b.vx += nx * impulse; b.vy += ny * impulse;
        }
      }
      for (const b of balls) {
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
          step(simulated < MIX_END);
        }
        const R = Math.min(h * 0.37, w * 0.46);
        const cx = w / 2, cy = h * 0.03 + R;
        // 뽑기 직전에 남은 공들이 흐려진다.
        const dim = Math.max(0, Math.min(1, (elapsed - (EXIT_START - 400)) / 400));

        ctx.fillStyle = '#17443f';
        ctx.fillRect(cx - R * 0.2, cy + R * 0.94, R * 0.4, R * 0.22);
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.fillStyle = '#2b716b';
        ctx.fill();

        // 이름과 함께 색도 지운다. 색이 남으면 누구 공인지 짐작할 수 있기 때문이다.
        const hidden = Math.min(1, elapsed / HIDE_END);
        const shown = balls.map((b, i) => ({ x: cx + b.x * R, y: cy + b.y * R, i }))
          .filter(({ i }) => !(i === winner && elapsed >= EXIT_START));
        for (const { x, y, i } of shown) {
          ctx.globalAlpha = 1 - 0.65 * dim;
          if (hidden < 1) GameTools.ball(ctx, x, y, r * R, GameTools.color(i));
          ctx.globalAlpha *= hidden;
          GameTools.ball(ctx, x, y, r * R, '#d6dfe6');
        }
        ctx.globalAlpha = 1 - hidden;
        const tagSize = Math.max(9, Math.min(14, r * R * 0.8));
        if (hidden < 1) for (const { x, y, i } of shown) GameTools.tag(ctx, participants[i].name, x, y, tagSize, w);
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(3, R * 0.035);
        ctx.strokeStyle = '#a9cdc8';
        ctx.stroke();

        if (elapsed < EXIT_START) return;
        const p = Math.min(1, (elapsed - EXIT_START) / (EXIT_END - EXIT_START));
        const fall = p < 0.6 ? (p / 0.6) ** 2 : 1 - 0.22 * Math.sin((p - 0.6) / 0.4 * Math.PI);
        const bigR = h * 0.1;
        const from = cy + R, to = h * 0.97 - bigR;
        GameTools.ball(ctx, cx, from + (to - from) * fall, bigR * (0.5 + 0.5 * Math.min(1, p / 0.6)),
          isRevealed ? GameTools.color(winner) : '#fff', isRevealed ? participants[winner].name : '?');
      }
    };
  }
};
