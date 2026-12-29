// 달리기 게임. 사람들이 닉네임을 달고 달린다. 결승선 앞은 공개할 때까지 가려 둔다.
GAMES.race = {
  title: '달리기',
  durationMs: 9000,

  create({ participants, winner, seed }) {
    const RUN_MS = 8500;
    // 가림막은 모두 멈췄을 때 몸 전체가 가려지는 위치여야 한다.
    const CURTAIN_FROM = 0.68;
    const random = GameTools.random(seed);
    const runners = participants.map((_, i) => {
      const end = 0.86 + random() * 0.1;
      return {
        end: i === winner ? 1 : end,
        stride: random() * Math.PI * 2,
        waves: [1, 2, 3].map(k => ({ k, size: 0.3 * random(), phase: random() * Math.PI * 2 }))
      };
    });
    // 빨라졌다 느려졌다 하지만 뒤로 가지는 않으며, p가 0이면 0, 1이면 1이 된다.
    const progress = (runner, p) => runner.end * runner.waves.reduce((sum, { k, size, phase }) =>
      sum + size * (Math.sin(2 * Math.PI * k * p + phase) - Math.sin(phase)) / (2 * Math.PI * k), p);

    return {
      draw(ctx, w, h, elapsed, isRevealed) {
        const p = Math.min(1, elapsed / RUN_MS);
        const top = h * 0.04, bottom = h * 0.96, laneH = (bottom - top) / runners.length;
        // 레인 위쪽은 닉네임, 아래쪽은 사람. 인원이 많으면 옆 레인과 조금 겹친다.
        const size = Math.max(18, Math.min(52, laneH * 0.68));
        const tagSize = Math.max(9, Math.min(14, laneH * 0.26));
        const start = size * 0.5 + 6, finish = w - size * 0.5 - 8;
        const curtain = w * CURTAIN_FROM;
        ctx.fillStyle = '#2b716b';
        ctx.fillRect(0, top, w, bottom - top);
        ctx.fillStyle = '#4a8a84';
        for (let i = 1; i < runners.length; i++) ctx.fillRect(0, top + laneH * i, w, 1);
        ctx.fillStyle = '#fff';
        ctx.fillRect(finish, top, 3, bottom - top);

        // 우승자는 맨 위에 그려 겹쳐도 보이게 한다.
        const order = runners.map((_, i) => i);
        if (isRevealed) order.push(...order.splice(winner, 1));
        for (const i of order) {
          const runner = runners[i], x = start + (finish - start) * progress(runner, p);
          const ground = top + laneH * (i + 1) - Math.min(4, laneH * 0.06);
          const isWinner = isRevealed && i === winner;
          const pose = elapsed <= 0 ? 'ready' : isWinner ? 'cheer' : p < 1 ? 'run' : 'stop';
          const alpha = isRevealed && !isWinner ? 0.4 : 1;
          ctx.globalAlpha = alpha;
          GameTools.person(ctx, x, ground, size, GameTools.color(i), runner.stride + elapsed / 75, pose);
          // 가림막에 다가가면 닉네임이 사라져, 이름표만 밖으로 삐져나오지 않는다.
          ctx.globalAlpha = isRevealed ? alpha : Math.max(0, Math.min(1, (curtain - x) / size - 0.3));
          if (ctx.globalAlpha > 0) {
            const tagY = Math.max(top + tagSize * 0.7, ground - size * 1.02 - tagSize * (isWinner ? 0.9 : 0.5));
            GameTools.tag(ctx, participants[i].name, x, tagY, isWinner ? Math.max(14, tagSize) : tagSize, w, isWinner);
          }
        }
        ctx.globalAlpha = 1;
        if (isRevealed) return;
        ctx.fillStyle = '#17443f';
        ctx.fillRect(curtain, top, w - curtain, bottom - top);
        GameTools.text(ctx, '?', (curtain + w) / 2, h / 2, Math.min(64, w * 0.14), '#a9cdc8');
      }
    };
  }
};
