// 달리기 게임. 사람들이 닉네임을 달고 달린다. 결승선 앞은 공개할 때까지 가려 둔다.
// 공개하면 가림막이 걷히고, 1등이 가운데로 나오며 좋아한다. 당첨자가 여럿이면 모두 결승선에 닿아 있다.
GAMES.race = {
  title: '달리기',
  durationMs: 17000 + GameTools.COUNTDOWN_MS,
  revealMs: 2200,
  isMulti: true,

  create({ participants, winner, more, seed }) {
    const winners = GameTools.winnersOf({ winner, more }), isWinning = i => winners.includes(i);
    const RUN_MS = 16500;
    // 가림막은 모두 멈췄을 때 몸 전체가 가려지는 위치여야 한다.
    const CURTAIN_FROM = 0.68;
    const random = GameTools.random(seed);
    const runners = participants.map((_, i) => {
      const end = 0.86 + random() * 0.1;
      return {
        end: isWinning(i) ? 1 : end,
        stride: random() * Math.PI * 2,
        waves: [1, 2, 3, 5].map(k => ({ k, size: 0.24 * random(), phase: random() * Math.PI * 2 }))
      };
    });
    // 빨라졌다 느려졌다 하지만 뒤로 가지는 않으며, p가 0이면 0, 1이면 1이 된다.
    const progress = (runner, p) => runner.end * runner.waves.reduce((sum, { k, size, phase }) =>
      sum + size * (Math.sin(2 * Math.PI * k * p + phase) - Math.sin(phase)) / (2 * Math.PI * k), p);

    return {
      draw(ctx, w, h, time, isRevealed, revealedMs) {
        const elapsed = Math.max(0, time - GameTools.COUNTDOWN_MS);
        const p = Math.min(1, elapsed / RUN_MS);
        const clamp = v => Math.max(0, Math.min(1, v));
        const opened = isRevealed ? clamp(revealedMs / 500) : 0;                    // 가림막이 걷힌 정도
        const near = isRevealed ? clamp((revealedMs - 1000) / 900) : 0, zoom = near * near * (3 - 2 * near);
        // 인원이 많으면 사람이 레인보다 커서 위로 솟으므로, 첫 레인 위에 그만큼 자리를 둔다.
        const bottom = h * 0.96, top = Math.max(h * 0.04, 28 - bottom / runners.length), laneH = (bottom - top) / runners.length;
        // 레인 위쪽은 닉네임, 아래쪽은 사람. 인원이 많으면 옆 레인과 조금 겹친다.
        const size = Math.max(18, Math.min(52, laneH * 0.68));
        const tagSize = Math.max(9, Math.min(14, laneH * 0.26));
        const start = size * 0.5 + 6, finish = w - size * 0.5 - 8;
        const curtain = w * CURTAIN_FROM;
        ctx.fillStyle = '#2b716b';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#4a8a84';
        for (let i = 1; i < runners.length; i++) ctx.fillRect(0, top + laneH * i, w, 1);
        ctx.fillStyle = '#fff';
        ctx.fillRect(finish, top, 3, bottom - top);

        // 우승자는 맨 위에 그려 겹쳐도 보이게 한다.
        const all = runners.map((_, i) => i), order = isRevealed ? [...all.filter(i => !isWinning(i)), ...winners] : all, heroes = [];
        for (const i of order) {
          const runner = runners[i], x = start + (finish - start) * progress(runner, p);
          const ground = top + laneH * (i + 1) - Math.min(4, laneH * 0.06);
          const isWinner = isRevealed && isWinning(i);
          if (isWinner && near > 0) { heroes.push({ name: participants[i].name, color: GameTools.personColor(i), from: { x, ground, size } }); continue; }
          const pose = elapsed <= 0 ? 'ready' : isWinner ? 'cheer' : p < 1 ? 'run' : 'stop';
          const alpha = isRevealed && !isWinner ? 1 - 0.6 * opened : 1;
          ctx.globalAlpha = alpha;
          GameTools.person(ctx, x, ground, size, GameTools.personColor(i), runner.stride + elapsed / 75, pose);
          // 가림막에 다가가면 닉네임이 사라져, 이름표만 밖으로 삐져나오지 않는다.
          ctx.globalAlpha = Math.max(isRevealed ? alpha * opened : 0, clamp((curtain - x) / size - 0.3));
          if (ctx.globalAlpha > 0) {
            const tagY = Math.max(top + tagSize * 0.7, ground - size * (1.02 + GameTools.hatRoom) - tagSize * (isWinner ? 0.9 : 0.5));
            GameTools.tag(ctx, participants[i].name, x, tagY, isWinner ? Math.max(14, tagSize) : tagSize, w, isWinner);
          }
        }
        ctx.globalAlpha = 1;
        // 가림막은 맨 위부터 맨 아래까지 가리고, 공개하면 위로 걷힌다.
        if (opened < 1) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, w, h);
          ctx.clip();
          ctx.translate(0, -h * opened * opened);
          ctx.fillStyle = '#17443f';
          ctx.fillRect(curtain, 0, w - curtain, h);
          GameTools.text(ctx, '?', (curtain + w) / 2, h / 2, Math.min(64, w * 0.14), '#a9cdc8');
          ctx.restore();
        }
        if (winner !== undefined) GameTools.countdown(ctx, 0, 0, w, h, time);
        if (heroes.length) return GameTools.heroes(ctx, { left: 0, top: 0, width: w, height: h }, { people: heroes, zoom, ms: revealedMs - 1000 });
      }
    };
  }
};
