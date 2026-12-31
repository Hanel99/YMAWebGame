// 무궁화 꽃이 피었습니다. 술래가 등을 돌린 동안 다가가고, 돌아볼 때 움직인 사람은 탈락한다.
// 마지막에 남은 몇 명 중 술래를 가장 먼저 건드린 한 명이 이긴다.
const FreezeGame = {
  CHANT: [...'무궁화 꽃이 피었습니다'],
  TURN_MS: 200, SCAN_MS: 800, CAUGHT_MS: 900, FINAL_MS: 2500,

  // 라운드마다 누가 걸리고 어디까지 갔는지. 자리 번호로 정한다.
  plan: GameKit.memo((count, seed) => {
    const random = GameTools.random(seed), seats = GameKit.shuffle(Array.from({ length: count }, (_, i) => i), random);
    const rounds = [], finalists = count <= 3 ? count : 2 + Math.floor(random() * 2);
    let left = [...seats], at = 0;
    // 인원과 상관없이 15~20초쯤 걸리도록, 술래는 서너 번만 돌아본다. 적은 인원이면 아무도 걸리지 않는 판도 있다.
    const total = count >= 6 && random() < 0.5 ? 4 : 3;
    while (rounds.length < total) {
      const excess = left.length - finalists, isLast = rounds.length === total - 1;
      // 남은 판에 나눠 떨어뜨리되 앞에서 조금 더 많이 떨어뜨린다.
      const out = isLast ? excess : Math.min(excess, Math.round(excess * (0.9 + random() * 0.5) / (total - rounds.length)));
      const chantMs = (total === 4 ? 700 : 1100) + random() * 800, caught = left.slice(0, out);
      rounds.push({ start: at, chantMs, caught, bend: 0.6 + random() * 1.1, scanFrom: random() < 0.5 ? -1 : 1 });
      left = GameKit.shuffle(left.slice(out), random);
      at += chantMs + FreezeGame.TURN_MS + FreezeGame.SCAN_MS + FreezeGame.CAUGHT_MS;
    }
    const winner = left[Math.floor(random() * left.length)], rows = Math.ceil(count / 11);
    // steps[k][자리]: k번째 라운드가 끝났을 때 나아간 정도(0~1)
    const people = seats.map((_, seat) => ({ slot: (Math.floor(seat / rows) + 0.5 + (seat % rows) / rows * 0.5) / Math.ceil(count / rows), row: seat % rows / Math.max(1, rows) }));
    const steps = [people.map(({ row }) => 0.14 - row * 0.16)];
    rounds.forEach((_, k) => {
      const goal = 0.1 + 0.68 * (k + 1) / (rounds.length + 0.4);
      steps.push(people.map(({ row }, seat) => Math.max(steps[k][seat] + 0.02, goal + 0.03 - row * 0.16 + (random() - 0.5) * 0.12)));
    });
    steps.push(people.map((_, seat) => seat === winner ? 1 : 0.9 + random() * 0.06));
    return { rounds, winner, people, steps, finalists: left, finalAt: at, finishMs: at + FreezeGame.FINAL_MS };
  }),

  drawTagger(ctx, x, ground, size, isLooking, ms) {
    // 나무
    GameTools.box(ctx, x - size * 0.2, ground - size * 1.3, size * 0.4, size * 1.3, size * 0.08, '#6b4a2f');
    const leaves = GameTools.random(5);
    for (let i = 0; i < 16; i++) GameTools.ball(ctx, x + (leaves() - 0.5) * size * 2.4, ground - size * (0.95 + leaves() * 0.45), size * (0.2 + leaves() * 0.14), i % 4 ? '#3f8a4c' : '#f29ac0');
    const y = ground + size * 0.16;
    GameTools.person(ctx, x, y, size, '#e8503f', 0, 'ready', Math.max(1.5, size * 0.025));
    if (!isLooking) return;
    for (const side of [-1, 1]) {
      GameTools.ball(ctx, x + side * size * 0.055, y - size * 0.86, size * 0.045, '#fff');
      GameTools.ball(ctx, x + side * size * 0.055 + Math.sin(ms / 160) * size * 0.018, y - size * 0.855, size * 0.022, GameTools.INK);
    }
  },

  create({ participants, winner, seed }) {
    const count = participants.length, plan = this.plan(count, seed), { rounds, people, steps, finalAt, finishMs, finalists } = plan;
    const personAt = GameKit.seat(count, seed, winner, plan.winner), { clamp, smooth, mix } = GameKit, START_MS = GameTools.COUNTDOWN_MS;
    const seats = people.map((_, seat) => seat);
    const finalLine = [...finalists].sort((a, b) => people[personAt[a]].slot - people[personAt[b]].slot);
    const caughtAt = seats.map(seat => rounds.findIndex(({ caught }) => caught.includes(seat)));

    return {
      draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
        const t = Math.max(0, elapsed - START_MS), shownMs = elapsed + (isRevealed ? revealedMs : 0);
        const isFinal = t >= finalAt, k = isFinal ? rounds.length : rounds.findIndex(({ start }, i) => t >= start && (i === rounds.length - 1 || t < rounds[i + 1].start));
        const round = rounds[k], inRound = isFinal ? t - finalAt : t - round.start, chantMs = isFinal ? this.FINAL_MS : round.chantMs;
        const p = clamp(inRound / chantMs), bend = isFinal ? 1.25 : round.bend, isLooking = !isFinal && inRound > chantMs;
        const scanMs = inRound - chantMs - this.TURN_MS, caughtMs = scanMs - this.SCAN_MS;
        const isOut = GameKit.isOut(isRevealed, revealedMs);

        return GameKit.frame(ctx, w, h, '#c9b27c', () => {
          ctx.fillStyle = '#8fc1de';
          ctx.fillRect(0, 0, w, h * 0.2);
          ctx.fillStyle = '#7fae62';
          ctx.fillRect(0, h * 0.17, w, h * 0.05);
          const base = Math.max(26, Math.min(h * 0.17, 105, Math.min(w, h * 1.3) * 0.8 / Math.sqrt(count))), taggerSize = Math.min(h * 0.17, 120);
          const goalY = h * 0.32, startY = h * 0.965;
          ctx.fillStyle = '#ffffff70';
          ctx.fillRect(0, startY - (startY - goalY) * 0.07, w, 2);
          this.drawTagger(ctx, w / 2, h * 0.25, taggerSize, isLooking, shownMs);

          // 돌아본 술래의 눈길이 이쪽저쪽을 훑는다.
          if (isLooking && scanMs > 0 && caughtMs < 0) {
            const sweep = round.scanFrom * Math.cos(clamp(scanMs / this.SCAN_MS) * Math.PI * 2) * w * 0.4;
            ctx.beginPath();
            ctx.moveTo(w / 2, h * 0.13);
            ctx.lineTo(w / 2 + sweep - w * 0.13, h);
            ctx.lineTo(w / 2 + sweep + w * 0.13, h);
            ctx.fillStyle = '#ff5a4650';
            ctx.fill();
          }

          // 처음 선 자리(참가자 순서)를 지키도록, 몇째 줄에서 출발했는지에 맞춰 나아간 정도를 옮긴다. 마지막에는 모두 술래 앞까지 간다.
          const stepAt = (i, seat) => steps[i][seat] + (i <= rounds.length ? (people[seat].row - people[personAt[seat]].row) * 0.16 : 0);
          const progress = seat => mix(stepAt(k, seat), stepAt(k + 1, seat), isFinal && seat !== plan.winner
            ? Math.min(1, p * 1.02) ** bend : p ** bend);
          const place = seat => {
            const at = progress(seat), size = base * mix(1, 0.78, clamp(at));
            // 마지막에는 술래가 있는 가운데로 모인다.
            const order = finalLine.indexOf(seat), lane = 0.5 + (order - (finalists.length - 1) / 2) * 0.3, isTouching = seat === plan.winner ? smooth((p - 0.8) / 0.2) : 0;
            const goal = mix(lane, 0.5 + (lane <= 0.5 ? -0.06 : 0.06), isTouching);
            const x = mix(0.05 + people[personAt[seat]].slot * 0.9, goal, isFinal ? smooth(p * 1.6) : 0);
            return { x: x * w, y: mix(startY, goalY, at), size };
          };
          const spots = seats.filter(seat => caughtAt[seat] < 0 || caughtAt[seat] >= k).map(seat => {
            const person = personAt[seat], spot = place(seat);
            const out = !isFinal && caughtAt[seat] === k ? clamp((caughtMs - 100 - round.caught.indexOf(seat) / round.caught.length * 350) / 500) : 0;
            return { seat, person, ...spot, out };
          }).sort((a, b) => a.y - b.y);
          const isGone = person => isOut && person === winner;
          for (const { person, x, y, size, out, seat } of spots) {
            if (isGone(person) || out >= 1) continue;
            const isWalking = t > 0 && !isLooking && t < finishMs;
            // 돌아보는 동안에는 모두 아슬아슬하게 떨고, 누가 걸릴지는 티 나지 않는다.
            const shake = isLooking && caughtMs < 0 ? Math.sin(shownMs / 22 + seat * 2) * size * 0.012 : 0;
            ctx.save();
            ctx.globalAlpha = 1 - out;
            ctx.translate(x + shake, y + out * size * 0.3);
            ctx.rotate(smooth(out * 1.6) * 1.5);
            GameTools.person(ctx, 0, 0, size, out > 0 ? '#ff5a46' : GameKit.color(person), isWalking || t === 0 ? seat + shownMs / 80 : seat, isWalking || (isLooking && out === 0) ? 'run' : t >= finishMs && person === winner ? 'cheer' : 'ready', Math.max(1, size * 0.02));
            ctx.restore();
          }
          const tagSize = Math.max(9, Math.min(17, base * 0.24));
          for (const { person, x, y, size, out } of spots) {
            if (isGone(person) || out >= 1) continue;
            ctx.globalAlpha = 1 - out;
            GameTools.tag(ctx, participants[person].name, x, y - size * (1.13 + GameTools.hatRoom), tagSize, w, spots.length <= 8);
            if (out > 0) GameTools.tag(ctx, '탈락!', x, y - size * (0.5 + out * 0.3), tagSize * 1.3, w, true);
          }
          ctx.globalAlpha = 1;

          Sfx.events('whistle', [chantMs], isFinal ? -1 : inRound);
          Sfx.events('out', [100], !isFinal && round.caught.length ? caughtMs : -1);
          if (!isLooking && t < finishMs) Sfx.step('tick', t > 0 ? k * 100 + Math.ceil(p ** bend * this.CHANT.length / 2) : 0);
          const left = spots.filter(({ out }) => out < 0.3).length;
          GameKit.badge(ctx, `남은 사람 ${left}명`);
          const big = Math.min(w * 0.065, h * 0.075, 44), textY = h * (0.1 + 0.68 * k / (rounds.length + 0.4) > 0.3 ? 0.9 : 0.42);
          if (t > 0 && t < finishMs) {
            if (isLooking) GameKit.pop(ctx, w, textY, caughtMs > 0 ? round.caught.length ? `${round.caught.length}명 탈락!` : '모두 통과!' : '멈춰!', big * 1.35, caughtMs > 0 ? caughtMs : inRound - chantMs);
            else {
              const text = this.CHANT.slice(0, Math.ceil(p ** bend * this.CHANT.length * (isFinal ? 0.92 : 1))).join('');
              if (text.trim()) GameTools.tag(ctx, text, w / 2, textY, big, w, true);
            }
          }
          if (winner === undefined) return undefined;
          GameTools.countdown(ctx, 0, 0, w, h, elapsed);
          const at = spots.find(({ person }) => person === winner);
          return GameKit.finale(ctx, w, h, { ms: t - finishMs, isRevealed, revealedMs, name: participants[winner].name, color: GameKit.color(winner), from: { x: at.x, ground: at.y, size: at.size } });
        });
      }
    };
  }
};

GAMES.freeze = {
  title: '무궁화 꽃',
  autoReveal: true,
  revealMs: GameKit.REVEAL_MS,
  durationMs: (count, seed) => GameTools.COUNTDOWN_MS + FreezeGame.plan(count, seed).finishMs + GameKit.OUTRO_MS,
  create: game => FreezeGame.create(game)
};
