// 달리기 게임. 번호가 적힌 말이 달린다. 결승선 앞은 공개할 때까지 가려 둔다.
GAMES.race = {
  title: '달리기',
  durationMs: 9000,

  create({ participants, winner, seed }) {
    const CURTAIN_FROM = 0.66;
    const random = GameTools.random(seed);
    const runners = participants.map((_, i) => {
      const end = 0.8 + random() * 0.15;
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
        const radius = Math.min(laneH * 0.44, 22);
        const from = radius + 6, length = w - radius * 2 - 18;
        ctx.fillStyle = '#2b716b';
        ctx.fillRect(0, top, w, h * 0.92);
        ctx.fillStyle = '#a9cdc8';
        for (let i = 1; i < runners.length; i++) ctx.fillRect(0, top + laneH * i, w, 1);
        ctx.fillStyle = '#fff';
        ctx.fillRect(from + length + radius, top, 4, h * 0.92);
        runners.forEach((runner, i) => {
          ctx.globalAlpha = isRevealed && i !== winner ? 0.4 : 1;
          GameTools.ball(ctx, from + length * progress(runner, p), top + laneH * (i + 0.5), radius, GameTools.color(i), String(i + 1));
        });
        ctx.globalAlpha = 1;
        if (isRevealed) return;
        const x = from + length * CURTAIN_FROM;
        ctx.fillStyle = '#17443f';
        ctx.fillRect(x, top, w - x, h * 0.92);
        GameTools.text(ctx, '?', (x + w) / 2, h / 2, Math.min(64, w * 0.14), '#a9cdc8');
      }
    };
  }
};
