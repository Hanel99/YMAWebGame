// 가위바위보 토너먼트. 둘씩 겨뤄 이긴 사람만 올라간다. 홀수면 한 명은 부전승이다.
// 결승은 두 번 먼저 이겨야 한다. 2 대 0이면 바로 끝나고, 1 대 1이면 멈춰 기다리다가 공개할 때 마지막 승부를 낸다.
const RpsCup = {
  HANDS: ['✌️', '✊', '✋'],   // 다음 것이 앞의 것을 이긴다
  MOVE_MS: 900, SHAKE_MS: 850, SHOW_MS: 750, END_MS: 800,
  CHEER_MS: 900,     // 마지막 승부가 난 뒤 당첨자가 가운데로 나오기까지의 시간

  plan: GameKit.memo((count, seed) => {
    const random = GameTools.random(seed), rounds = [];
    let isHeld = false;   // 1 대 1이 되어 마지막 승부를 남겨 두고 기다리는 판인지
    let left = GameKit.shuffle(Array.from({ length: count }, (_, i) => i), random), at = 150 - RpsCup.MOVE_MS;   // 첫 판은 시작하기 전에 이미 자리를 잡았다
    // 한 번 낸 결과. win: 이긴 쪽(0, 1), 비기면 -1. hands: 두 사람이 낸 것
    const throwOf = win => {
      const hand = Math.floor(random() * 3), beats = (hand + 1) % 3;
      return { win, hands: win < 0 ? [hand, hand] : win === 0 ? [beats, hand] : [hand, beats] };
    };
    while (left.length > 1) {
      const isFinal = left.length === 2, matches = [];
      if (isFinal) isHeld = random() < 0.6;
      for (let i = 0; i < left.length; i += 2) {
        if (i + 1 === left.length) { matches.push({ seats: [left[i]], win: 0, throws: [] }); continue; }
        const win = random() < 0.5 ? 0 : 1, throws = [];
        if (isFinal) {
          for (const side of !isHeld ? [win, win] : random() < 0.5 ? [win, 1 - win] : [1 - win, win]) {
            if (random() < 0.3) throws.push(throwOf(-1));
            throws.push(throwOf(side));
          }
          if (isHeld) throws.push(throwOf(win));
        } else {
          if (random() < 0.3) throws.push(throwOf(-1));
          throws.push(throwOf(win));
        }
        matches.push({ seats: [left[i], left[i + 1]], win, throws });
      }
      const turns = Math.max(...matches.map(({ throws }) => throws.length));
      rounds.push({ start: at, matches, isFinal, turns, size: left.length });
      // 기다리는 판의 결승은 마지막 승부를 내기 직전까지만 센다.
      at += RpsCup.MOVE_MS + (isFinal && isHeld ? turns - 1 : turns) * (RpsCup.SHAKE_MS + RpsCup.SHOW_MS) + (isFinal ? 0 : RpsCup.END_MS);
      left = GameKit.shuffle(matches.map(({ seats, win }) => seats[win]), random);
    }
    return { rounds, isHeld, winner: left[0], finishMs: rounds.length ? at : 1200 };
  }),

  create({ participants, winner, seed }) {
    const count = participants.length, plan = this.plan(count, seed), { rounds, finishMs, isHeld } = plan;
    const personAt = GameKit.seat(count, seed, winner, plan.winner), { INTRO_MS, clamp, smooth, mix } = GameKit, START_MS = INTRO_MS + GameKit.LEAD_MS;   // 대진대로 자리를 잡으면 바로 겨룬다
    const order = rounds.length ? rounds[0].matches.flatMap(({ seats }) => seats) : [0];   // 첫 판에서 선 차례
    const TURN_MS = this.SHAKE_MS + this.SHOW_MS;

    return {
      draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
        // 공개하기 전에는 마지막 승부 직전에 멈춰 있고, 공개하면 이어서 승부를 낸다.
        const played = Math.max(0, elapsed - START_MS), wonMs = !isHeld ? played - finishMs : isRevealed ? Math.min(revealedMs - TURN_MS, this.CHEER_MS) : 0;
        const outMs = isHeld ? Math.max(0, revealedMs - TURN_MS - this.CHEER_MS) : revealedMs;   // 당첨자가 가운데로 나오기 시작한 뒤 지난 시간
        const t = (isHeld ? Math.min(finishMs, played) : played) + (isRevealed ? revealedMs : 0), isWaiting = isHeld && !isRevealed && t >= finishMs;
        const shownMs = isWaiting ? performance.now() : elapsed + (isRevealed ? revealedMs : 0);   // 기다리는 동안에도 떨리게 한다
        const k = rounds.length ? Math.max(0, rounds.findLastIndex(({ start }) => t >= start)) : -1, round = rounds[k];
        const inRound = round ? t - round.start : 0, playMs = inRound - this.MOVE_MS, isOut = GameKit.isOut(isRevealed, outMs);
        const turn = round ? Math.min(round.turns - 1, Math.floor(playMs / TURN_MS)) : -1, turnMs = playMs - turn * TURN_MS;
        const titleH = Math.max(34, h * 0.1);

        return GameKit.frame(ctx, w, h, '#274060', () => {
          // 대결 칸. 화면 비율에 맞춰 가장 커지는 칸 수를 고른다.
          const cardAt = (i, n) => {
            const areaW = w - 12, areaH = h - titleH - 8;
            let best = null;
            for (let cols = 1; cols <= n; cols++) {
              const rows = Math.ceil(n / cols), cw = areaW / cols, ch = areaH / rows, size = Math.min(cw / 1.9, ch);
              if (!best || size > best.size) best = { cols, rows, cw, ch, size };
            }
            const { cols, rows, cw, ch } = best, row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols;
            const width = Math.min(cw - 6, ch * 2.6), height = Math.min(ch - 6, cw * 0.95);
            return { x: 6 + (i % cols + 0.5 + (cols - inRow) / 2) * cw, y: titleH + (row + 0.5) * ch, w: width, h: height };
          };
          const slotIn = (r, seat) => {
            const i = r.matches.findIndex(({ seats }) => seats.includes(seat)), match = r.matches[i], card = cardAt(i, r.matches.length), side = match.seats.indexOf(seat);
            const isAlone = match.seats.length === 1, size = Math.min(card.h * 0.5, card.w * 0.3);
            return { x: card.x + (isAlone ? 0 : (side ? 1 : -1) * card.w * 0.26), y: card.y + card.h * 0.3, size, nameW: card.w * (isAlone ? 0.9 : 0.46), side, match, card, isAlone };
          };

          if (round) {
            const isMoving = k > 0 && inRound < this.MOVE_MS;
            round.matches.forEach((match, i) => {
              const card = cardAt(i, round.matches.length);
              ctx.globalAlpha = isMoving ? smooth(inRound / this.MOVE_MS) : 1;
              GameTools.box(ctx, card.x - card.w / 2, card.y - card.h / 2, card.w, card.h, Math.min(16, card.h * 0.12), match.seats.length === 1 ? '#35566f' : '#345b86');
              if (match.seats.length === 1) GameTools.text(ctx, '부전승', card.x, card.y - card.h * 0.38, Math.min(18, card.h * 0.13), '#ffd36b');
            });
            ctx.globalAlpha = 1;
          }

          const seats = round ? round.matches.flatMap(match => match.seats) : [0], spots = [];
          for (const seat of seats) {
            const person = personAt[seat];
            if (!round) { spots.push({ seat, person, x: w / 2, y: h * 0.75, size: h * 0.35, nameW: w * 0.8, alpha: 1 }); continue; }
            const to = slotIn(round, seat);
            const from = k > 0 ? slotIn(rounds[k - 1], seat) : slotIn(round, order[person]);
            const near = k > 0 ? smooth(inRound / (this.MOVE_MS - 150)) : winner === undefined ? 0 : smooth(elapsed / (INTRO_MS - 200));
            const shown = !to.isAlone && playMs >= 0 ? to.match.throws.slice(0, turn + (turnMs >= this.SHAKE_MS ? 1 : 0)) : [];
            const need = round.isFinal ? 2 : 1, wins = shown.filter(({ win }) => win === to.side).length, losses = shown.filter(({ win }) => win === 1 - to.side).length;
            const isWon = wins >= need, isLost = losses >= need;
            spots.push({ seat, person, ...to, x: mix(from.x, to.x, near), y: mix(from.y, to.y, near), size: mix(from.size, to.size, near), nameW: mix(from.nameW, to.nameW, near), isMoving: near > 0 && near < 1, isLeft: to.x < from.x, wins, isWon, isLost, shown });
          }
          const isGone = person => isOut && person === winner;
          for (const { person, seat, x, y, size, side, card, match, isAlone, isMoving, isLeft, isWon, isLost, shown, nameW, wins } of spots) {
            if (isGone(person)) continue;
            ctx.save();
            ctx.globalAlpha = 1;
            ctx.translate(x + (isWaiting ? Math.sin(shownMs / 26 + seat) * size * 0.012 : 0), y - (isWon ? Math.abs(Math.sin(shownMs / 130 + seat)) * size * 0.1 : 0));
            if (isMoving ? isLeft : side) ctx.scale(-1, 1);
            GameTools.person(ctx, 0, 0, size, isLost ? '#5f7389' : GameKit.color(person), seat + shownMs / 80, isMoving ? 'run' : isWon ? 'cheer' : 'ready', Math.max(1, size * 0.02));
            ctx.restore();
            ctx.globalAlpha = isLost ? 0.45 : 1;
            GameTools.name(ctx, participants[person].name, x, y + (card ? card.h * 0.1 : 24), nameW, card ? card.h * 0.17 : 30, isWon ? '#ffd36b' : '#fff', 24);

            // 손: 흔들다가 동시에 낸다. 먼저 끝난 대결은 마지막에 낸 손을 그대로 둔다.
            if (match && !isAlone && playMs >= 0) {
              const isPlaying = turn < match.throws.length && turnMs < this.SHAKE_MS, last = match.throws[Math.min(turn, match.throws.length - 1)];
              const handSize = Math.min(card.h * 0.26, card.w * 0.17) * (isPlaying ? 1 : 1 + 0.35 * (1 - clamp((turnMs - this.SHAKE_MS) / 200)) * (turn < match.throws.length ? 1 : 0));
              const bob = isWaiting ? Math.abs(Math.sin(shownMs / 260)) * card.h * 0.03 : isPlaying ? Math.abs(Math.sin(turnMs / this.SHAKE_MS * Math.PI * 3)) * card.h * 0.07 : 0;
              ctx.save();
              ctx.translate(card.x + (side ? 1 : -1) * card.w * 0.1, card.y - card.h * 0.33 - bob);
              GameTools.text(ctx, this.HANDS[isPlaying ? 1 : last.hands[side]], 0, 0, handSize, '#fff');
              ctx.restore();
            }
            ctx.globalAlpha = 1;
            if (round?.isFinal && card) for (let i = 0; i < 2; i++) GameTools.ball(ctx, x + (i - 0.5) * 24, card.y - card.h * 0.33, 9, i < wins ? '#ffd36b' : '#1f3a57');
          }
          if (round && playMs >= 0) round.matches.forEach((match, i) => {
            const last = match.throws[turn], card = cardAt(i, round.matches.length);
            if (last?.win === -1 && turnMs >= this.SHAKE_MS) GameTools.tag(ctx, '비겼다!', card.x, card.y - card.h * 0.08, Math.min(26, card.w * 0.13, card.h * 0.17), w, true);
          });

          if (round) {
            const isShaking = playMs >= 0 && turn < round.turns && turnMs < this.SHAKE_MS;
            const name = round.isFinal ? '결승전' : round.size <= 4 ? '준결승' : `${round.size}명 대결`;
            const chant = isShaking ? ['가위', '바위', '보!'].slice(0, 1 + Math.floor(turnMs / this.SHAKE_MS * 3)).join(' ') : '';
            GameTools.tag(ctx, isWaiting ? '마지막 승부!' : chant || name, w / 2, titleH / 2 + 2, Math.min(titleH * 0.62, w * 0.09), w, true);
          }
          if (round && playMs >= 0 && turn < round.turns) {
            Sfx.step('tick', k * 100 + turn * 4 + Math.min(3, 1 + Math.floor(turnMs / this.SHAKE_MS * 3)));
            Sfx.events('knock', [this.SHAKE_MS], turnMs);
          } else if (k <= 0) Sfx.step('tick', 0);
          if (winner === undefined) return undefined;
          const at = spots.find(({ person }) => person === winner);
          return GameKit.finale(ctx, w, h, { ms: wonMs, isRevealed, revealedMs: outMs, name: participants[winner].name, color: GameKit.color(winner), from: { x: at.x, ground: at.y, size: at.size } });
        });
      }
    };
  }
};

GAMES.rps = {
  title: '가위바위보',
  autoReveal: (count, seed) => !RpsCup.plan(count, seed).isHeld,
  revealMs: (count, seed) => RpsCup.plan(count, seed).isHeld ? RpsCup.SHAKE_MS + RpsCup.SHOW_MS + RpsCup.CHEER_MS + 1500 : GameKit.REVEAL_MS,
  durationMs: (count, seed) => GameKit.INTRO_MS + GameKit.LEAD_MS + RpsCup.plan(count, seed).finishMs + (RpsCup.plan(count, seed).isHeld ? 0 : GameKit.OUTRO_MS),
  create: game => RpsCup.create(game)
};
