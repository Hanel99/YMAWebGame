// 줄다리기. 두 편으로 나눠 줄을 당기고, 이긴 편끼리 다시 나눠 한 명이 남을 때까지 겨룬다.
const TugWar = {
  GATHER_MS: 1300, READY_MS: 700, FALL_MS: 1000,

  plan: GameKit.memo((count, seed) => {
    const random = GameTools.random(seed), rounds = [];
    let left = Array.from({ length: count }, (_, i) => i), at = -TugWar.GATHER_MS - TugWar.READY_MS;   // 첫 판은 출발 신호와 함께 바로 당긴다
    while (left.length > 1) {
      GameKit.shuffle(left, random);
      // 홀수면 한 명이 더 많은 편이 생긴다. 어느 쪽이 많을지는 그때그때 다르다.
      const cut = random() < 0.5 ? Math.ceil(left.length / 2) : Math.floor(left.length / 2), teams = [left.slice(0, cut), left.slice(cut)];
      const win = random() < 0.5 ? 0 : 1, pullMs = left.length === 2 ? 5200 : 2700 + random() * 1300;
      const waves = [1, 2, 3].map(n => ({ n: n + random() * 0.8, size: (0.35 + random() * 0.5) / n, phase: random() * 6 }));
      rounds.push({ start: at, teams, win, pullMs, waves });
      at += TugWar.GATHER_MS + TugWar.READY_MS + pullMs + TugWar.FALL_MS;
      left = teams[win];
    }
    // 혼자면 겨룰 상대가 없으므로 잠깐 서 있다가 이긴다.
    return { rounds, winner: left[0], finishMs: rounds.length ? at : 1200 };
  }),

  create({ participants, winner, seed }) {
    const count = participants.length, plan = this.plan(count, seed), { rounds, finishMs } = plan;
    const personAt = GameKit.seat(count, seed, winner, plan.winner), { INTRO_MS, START_MS, clamp, smooth, mix } = GameKit;
    const COLORS = ['#e8605a', '#4f8fe0'];
    const all = Array.from({ length: count }, (_, i) => i);

    return {
      draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
        const t = Math.max(0, elapsed - START_MS), shownMs = elapsed + (isRevealed ? revealedMs : 0);
        const k = rounds.length ? Math.max(0, rounds.findLastIndex(({ start }) => t >= start)) : -1, round = rounds[k];
        const inRound = round ? t - round.start : 0, pullStart = this.GATHER_MS + this.READY_MS;
        const pull = round ? clamp((inRound - pullStart) / round.pullMs) : 0, fall = round ? clamp((inRound - pullStart - round.pullMs) / this.FALL_MS) : 0;
        const isPulling = pull > 0 && pull < 1, isOut = GameKit.isOut(isRevealed, revealedMs), move = smooth(elapsed / (INTRO_MS - 300));
        // 줄이 움직인 정도. -1이면 왼쪽, 1이면 오른쪽 편이 이긴 것이다.
        const sway = round ? round.waves.reduce((sum, { n, size, phase }) => sum + size * (Math.sin(pull * n * 6.28 + phase) - Math.sin(phase)), 0) * 0.55 * (1 - smooth((pull - 0.7) / 0.3)) : 0;
        const shift = round ? sway + (round.win ? 1 : -1) * smooth((pull - 0.68) / 0.32) : 0;

        return GameKit.frame(ctx, w, h, '#86b874', () => {
          ctx.fillStyle = '#8fc1de';
          ctx.fillRect(0, 0, w, h * 0.17);
          const top = h * 0.33, bottom = h * 0.95, pit = Math.max(26, w * 0.07), slide = pit * 0.62;
          // 가운데 진흙 구덩이
          ctx.beginPath();
          ctx.roundRect(w / 2 - pit / 2, h * 0.24, pit, h * 0.74, pit * 0.4);
          ctx.fillStyle = '#6b4a2f';
          ctx.fill();

          const waitAt = i => { const s = GameKit.grid(i, count, w * 0.94, h * 0.7, 0.8); return { x: w * 0.03 + s.x, y: h * 0.24 + s.y + Math.min(s.h, s.w * 1.2, 110) * 0.4, size: Math.min(s.h * 0.66, s.w * 1.1, 110) }; };
          const rowsOf = r => { const n = Math.max(...r.teams.map(team => team.length)); return n <= 3 ? 1 : n <= 8 ? 2 : n <= 15 ? 3 : 4; };
          const placeIn = (r, seat) => {
            const side = r.teams[0].includes(seat) ? 0 : 1, team = r.teams[side], i = team.indexOf(seat), rows = rowsOf(r);
            const cols = Math.ceil(Math.max(...r.teams.map(({ length }) => length)) / rows), rowH = (bottom - top) / rows, room = w / 2 - pit / 2 - slide * 1.1;
            const gap = Math.min(room / (cols + 0.3), rowH * 0.95), size = Math.min(rowH * 0.62, gap * 1.35, h * 0.24);
            return { side, size, col: Math.floor(i / rows), row: i % rows, x: w / 2 + (side ? 1 : -1) * (pit / 2 + slide + gap * (Math.floor(i / rows) + 0.45)), y: top + rowH * (i % rows + 0.5) + size * 0.5 };
          };

          // 줄과 가운데 깃발
          if (round && inRound > this.GATHER_MS * 0.6 && fall < 1) {
            ctx.globalAlpha = clamp((k ? inRound - this.GATHER_MS * 0.6 : elapsed - INTRO_MS + 200) / 300) * (1 - fall);
            const rows = rowsOf(round), rowH = (bottom - top) / rows, tremble = isPulling ? Math.sin(shownMs / 25) * 1.5 : 0;
            for (let row = 0; row < rows; row++) {
              const mates = [0, 1].map(side => round.teams[side].filter((_, i) => i % rows === row).map(seat => placeIn(round, seat)));
              const ends = mates.map((list, side) => list.length ? list[list.length - 1].x + (side ? 1 : -1) * list[0].size * 0.3 : w / 2 + (side ? 1 : -1) * pit);
              const size = (mates[0][0] || mates[1][0]).size, y = top + rowH * (row + 0.5) + size * 0.5 - size * 0.52 + tremble;
              ctx.beginPath();
              ctx.moveTo(ends[0] + shift * slide, y);
              ctx.lineTo(ends[1] + shift * slide, y);
              ctx.lineWidth = Math.max(4, size * 0.07);
              ctx.strokeStyle = '#7a5a30';
              ctx.stroke();
              ctx.lineWidth = Math.max(2, size * 0.04);
              ctx.strokeStyle = '#e6c88a';
              ctx.stroke();
              GameTools.box(ctx, w / 2 + shift * slide - 4, y - 4, 8, size * 0.3 + 6, 2, '#ffd23f');
            }
            ctx.globalAlpha = 1;
          }

          const spots = [];
          for (const seat of all) {
            const person = personAt[seat];
            if (!round) { spots.push({ seat, person, ...waitAt(person), side: 0, lean: 0, out: 0, isMoving: false }); continue; }
            const last = rounds.findIndex(r => r.teams[1 - r.win].includes(seat));
            if (last >= 0 && last < k) continue;
            const to = placeIn(round, seat), isLoser = last === k;
            let from = to, near = 1;
            if (k === 0) {
              // 첫 판: 참가자 순서로 서 있다가 편을 나눠 선다.
              from = waitAt(personAt[seat]);
              near = smooth((elapsed - 100) / (INTRO_MS - 200));
            } else {
              from = placeIn(rounds[k - 1], seat);
              near = smooth(inRound / (this.GATHER_MS - 200));
              from = { ...from, x: from.x + (rounds[k - 1].win ? 1 : -1) * slide };
            }
            const holding = near >= 1 ? 1 : 0, gone = isLoser ? fall : 0;
            let x = mix(from.x, to.x, near) + shift * slide * holding, y = mix(from.y, to.y, near);
            const size = mix(from.size, to.size, near);
            if (gone > 0) { x = mix(x, w / 2, smooth(gone * 1.4)); y += Math.sin(gone * Math.PI) * -size * 0.25 + gone * size * 0.2; }
            spots.push({ seat, person, x, y, size, side: to.side, col: to.col, out: gone, isMoving: near > 0 && near < 1, isLeft: to.x < from.x, lean: holding * (isPulling ? 0.36 + Math.sin(shownMs / 110 + seat) * 0.06 : inRound > this.GATHER_MS && fall === 0 ? 0.16 : 0), isHappy: fall > 0 && !isLoser });
          }
          spots.sort((a, b) => a.y - b.y);
          const isGone = person => isOut && person === winner;
          for (const { person, seat, x, y, size, side, lean, out, isMoving, isLeft, isHappy } of spots) {
            if (isGone(person)) continue;
            ctx.save();
            ctx.globalAlpha = 1 - clamp((out - 0.55) / 0.45);
            ctx.translate(x, y - (isHappy ? Math.abs(Math.sin(shownMs / 120 + seat)) * size * 0.12 : 0));
            // 줄을 잡은 손은 가운데 쪽, 몸은 바깥쪽으로 눕는다.
            const inward = side ? -1 : 1;
            if (isMoving ? isLeft : side) ctx.scale(-1, 1);
            ctx.rotate(out > 0 ? out * 2.6 : -lean);
            GameTools.person(ctx, 0, 0, size, GameKit.color(person), seat + shownMs / 80, isMoving ? 'run' : isHappy ? 'cheer' : 'ready', Math.max(1, size * 0.02));
            if (lean > 0 && inward) {
              ctx.strokeStyle = GameKit.color(person);
              ctx.lineWidth = Math.max(2, size * 0.1);
              ctx.beginPath();
              ctx.moveTo(0, -size * 0.66);
              ctx.lineTo(size * 0.3, -size * 0.6);
              ctx.stroke();
            }
            ctx.restore();
          }
          for (const { person, x, y, size, out, side, col } of spots) {
            if (isGone(person)) continue;
            const tagSize = Math.max(9, Math.min(20, size * 0.23));
            ctx.globalAlpha = 1 - clamp((out - 0.55) / 0.45);
            if (round && elapsed > INTRO_MS) GameTools.ball(ctx, x, y + tagSize * 0.35, tagSize * 0.28, COLORS[side]);
            GameTools.tag(ctx, participants[person].name, x, y - size * (1.12 + GameTools.hatRoom) - (col % 2 ? tagSize * 1.05 : 0), tagSize, w, spots.length <= 8);
          }
          ctx.globalAlpha = 1;

          // 위: 두 편의 인원과 지금 어느 쪽이 우세한지
          if (round && elapsed > INTRO_MS) {
            const barW = Math.min(w * 0.8, 520), x = (w - barW) / 2, y = h * 0.045, barH = Math.max(18, h * 0.045);
            GameTools.box(ctx, x, y, barW, barH, barH / 2, COLORS[1]);
            const ratio = clamp(0.5 - shift * 0.42);
            GameTools.box(ctx, x, y, barW * ratio, barH, barH / 2, COLORS[0]);
            GameTools.tag(ctx, `왼쪽 ${round.teams[0].length}명`, x + barW * 0.13, y + barH / 2, barH * 0.62, w, true);
            GameTools.tag(ctx, `오른쪽 ${round.teams[1].length}명`, x + barW * 0.87, y + barH / 2, barH * 0.62, w, true);
            const isLast = round.teams[0].length + round.teams[1].length === 2, big = Math.min(w, h) * 0.13;
            const title = isLast ? '결승전!' : `${k + 1}번째 판`;
            Sfx.events('go', [pullStart], k > 0 ? inRound : -1);
            Sfx.events('fall', [0], inRound - pullStart - round.pullMs);
            GameKit.pop(ctx, w, h * 0.21, title, big * 0.75, inRound, this.GATHER_MS);
            if (k > 0) GameKit.pop(ctx, w, h * 0.21, 'Start!', big, inRound - pullStart, 900);
            if (fall > 0 && !isLast) GameKit.pop(ctx, w, h * 0.21, `${round.win ? '오른쪽' : '왼쪽'} 승리!`, big * 0.85, fall * this.FALL_MS);
          }
          GameTools.countdown(ctx, 0, 0, w, h, elapsed - INTRO_MS);
          if (winner === undefined) return undefined;
          const at = spots.find(({ person }) => person === winner);
          return GameKit.finale(ctx, w, h, { ms: t - finishMs, isRevealed, revealedMs, name: participants[winner].name, color: GameKit.color(winner), from: { x: at.x, ground: at.y, size: at.size } });
        });
      }
    };
  }
};

GAMES.tug = {
  title: '줄다리기',
  autoReveal: true,
  revealMs: GameKit.REVEAL_MS,
  durationMs: (count, seed) => GameKit.START_MS + TugWar.plan(count, seed).finishMs + GameKit.OUTRO_MS,
  create: game => TugWar.create(game)
};
