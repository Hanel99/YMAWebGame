// 달리기 게임. 닉네임이 적힌 말이 달린다. 결승선 앞은 공개할 때까지 가려 둔다.
GAMES.race = {
  title: '달리기',
  durationMs: 9000,

  create({ participants, winner, seed }) {
    // 가림막은 말이 모두 멈췄을 때 몸통 전체가 가려지는 위치여야 한다.
    const CURTAIN_FROM = 0.56;
    const random = GameTools.random(seed);
    const runners = participants.map((_, i) => {
      const end = 0.86 + random() * 0.1;
      return {
        end: i === winner ? 1 : end,
        waves: [1, 2, 3].map(k => ({ k, size: 0.3 * random(), phase: random() * Math.PI * 2 }))
      };
    });
    // 빨라졌다 느려졌다 하지만 뒤로 가지는 않으며, p가 0이면 0, 1이면 1이 된다.
    const progress = (runner, p) => runner.end * runner.waves.reduce((sum, { k, size, phase }) =>
      sum + size * (Math.sin(2 * Math.PI * k * p + phase) - Math.sin(phase)) / (2 * Math.PI * k), p);

    return {
      draw(ctx, w, h, elapsed, isRevealed) {
        const p = Math.min(1, elapsed / (GAMES.race.durationMs - 500));
        const top = h * 0.04, laneH = h * 0.92 / runners.length;
        const bodyW = Math.min(w * 0.26, 120), bodyH = Math.min(laneH * 0.82, 44);
        const finish = w - 12, start = bodyW + 6;  // 말의 앞쪽(오른쪽 끝) 기준
        ctx.fillStyle = '#2b716b';
        ctx.fillRect(0, top, w, h * 0.92);
        ctx.fillStyle = '#a9cdc8';
        for (let i = 1; i < runners.length; i++) ctx.fillRect(0, top + laneH * i, w, 1);
        ctx.fillStyle = '#fff';
        ctx.fillRect(finish, top, 4, h * 0.92);
        runners.forEach((runner, i) => {
          ctx.globalAlpha = isRevealed && i !== winner ? 0.4 : 1;
          const front = start + (finish - start) * progress(runner, p), y = top + laneH * (i + 0.5);
          GameTools.box(ctx, front - bodyW, y - bodyH / 2, bodyW, bodyH, bodyH / 2, GameTools.color(i));
          GameTools.name(ctx, participants[i].name, front - bodyW / 2, y, bodyW - bodyH * 0.6, bodyH * 0.86, GameTools.INK, 18);
        });
        ctx.globalAlpha = 1;
        if (isRevealed) return;
        const x = w * CURTAIN_FROM;
        ctx.fillStyle = '#17443f';
        ctx.fillRect(x, top, w - x, h * 0.92);
        GameTools.text(ctx, '?', (x + w) / 2, h / 2, Math.min(64, w * 0.14), '#a9cdc8');
      }
    };
  }
};
