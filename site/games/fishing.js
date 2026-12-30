// 낚시 대회. 정해진 시간 동안 낚은 것 중 가장 큰 물고기로 겨룬다. 큰 물고기는 뒤로 갈수록 잘 잡혀, 막판에 자주 뒤집힌다.
const FishingCup = {
  RUN_MS: 27000,
  FIGHT_MS: 1000,    // 입질이 온 뒤 끌어 올리는 시간
  SHOW_MS: 1900,     // 잡은 것을 들어 보이는 시간
  KINDS: [[12, '멸치', '#b9c9d6'], [25, '붕어', '#c9a15a'], [45, '고등어', '#5b93b8'], [70, '광어', '#a98a5c'], [100, '참돔', '#ee7d72'], [Infinity, '참치', '#4a6fae']],
  BOATS: ['#f4b942', '#cf9340', '#ab763a'],   // 1·2·3등의 배. 금빛이 갈수록 옅어져 보통 배의 나무색에 가까워진다
  JUNK: ['장화', '빈 깡통', '미역'],

  // goal: 뽑는 사람 수. 저마다 낚은 것 중 가장 큰 물고기로 순위를 매겨 앞의 goal명이 이긴다
  plan: GameKit.memo((count, seed, goal) => {
    const random = GameTools.random(seed);
    let best = null;
    for (let i = 0; i < 40; i++) {
      const catches = [];
      for (let seat = 0; seat < count; seat++) {
        let at = 2200 + random() * 6500;
        while (at < FishingCup.RUN_MS - 150) {
          const luck = random(), late = at / FishingCup.RUN_MS;
          // 길이는 0.1cm 단위의 정수로 정한다. junk면 쓰레기를 건진 것이다.
          const junk = random() < 0.13 ? Math.floor(random() * 3) : -1;
          catches.push({ seat, at, junk, size: junk >= 0 ? 0 : 60 + Math.floor((luck * luck * luck * 0.85 + luck * 0.15) * (400 + late * 850)) });
          at += FishingCup.SHOW_MS + FishingCup.FIGHT_MS + 1500 + random() * 5500;
        }
      }
      catches.sort((a, b) => a.at - b.at || a.seat - b.seat);
      // 1등이 자주, 특히 끝나기 직전에 바뀐 판이 좋다.
      let top = null, changes = 0, lastChange = 0;
      for (const fish of catches) if (fish.size > (top?.size || 0)) { if (top?.seat !== fish.seat) { changes++; lastChange = fish.at; } top = fish; }
      if (!top) continue;
      const { ranked, lastCut } = FishingCup.rank(catches, goal);
      if (ranked.length < goal) continue;
      const penalty = count < 2 ? 0 : Math.max(0, 4 - changes) * 2 + Math.max(0, FishingCup.RUN_MS - 7000 - (goal > 1 ? lastCut : lastChange)) / 1000;
      if (!best || penalty < best.penalty) best = { catches, winner: top.seat, top, penalty };
      if (penalty === 0) break;
    }
    // 아무도 물고기를 낚지 못한 판뿐이면(혼자일 때 드물게) 하나를 쥐여 준다.
    if (!best) { const catches = Array.from({ length: goal }, (_, seat) => ({ seat, at: 12000 + seat * 900, junk: -1, size: 523 - seat * 31 })); best = { catches, winner: 0, top: catches[0] }; }
    // 1등과 크기가 같은 물고기가 없게 한다.
    for (const fish of best.catches) if (fish !== best.top && fish.size === best.top.size) fish.size--;
    // 당첨권 끝자리와 크기가 같아서 아깝게 떨어지는 사람도 없게 한다.
    const { ranked } = FishingCup.rank(best.catches, goal), winners = ranked.slice(0, goal), cut = winners.at(-1).best;
    for (const fish of best.catches) if (fish.size >= cut && !winners.some(({ seat }) => seat === fish.seat)) fish.size = cut - 1;
    return { ...best, winners, bySeat: Array.from({ length: count }, (_, seat) => best.catches.filter(fish => fish.seat === seat)) };
  }),

  // 가장 큰 물고기 순서의 순위와, 앞의 goal명이 마지막으로 바뀐 때
  rank(catches, goal) {
    const bests = new Map(), sorted = () => [...bests].map(([seat, best]) => ({ seat, best })).sort((a, b) => b.best - a.best || a.seat - b.seat);
    let ranked = [], before = '', lastCut = 0;
    for (const fish of catches) {
      if (fish.size <= (bests.get(fish.seat) || 0)) continue;
      bests.set(fish.seat, fish.size);
      ranked = sorted();
      const now = ranked.slice(0, goal).map(({ seat }) => seat).sort((a, b) => a - b).join();
      if (now !== before) { before = now; lastCut = fish.at; }
    }
    return { ranked, lastCut };
  },

  cm: size => `${(size / 10).toFixed(1)}cm`,

  // 물고기. (x, y)가 가운데, length가 길이
  drawFish(ctx, x, y, length, size, angle = 0) {
    const [, , color] = this.KINDS.find(([limit]) => size / 10 < limit);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.strokeStyle = GameTools.INK;
    ctx.lineWidth = Math.max(1, length * 0.025);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-length * 0.25, 0);
    ctx.lineTo(-length * 0.5, -length * 0.17);
    ctx.lineTo(-length * 0.44, 0);
    ctx.lineTo(-length * 0.5, length * 0.17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(length * 0.08, 0, length * 0.4, length * 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    GameTools.ball(ctx, length * 0.3, -length * 0.04, length * 0.045, '#fff');
    GameTools.ball(ctx, length * 0.31, -length * 0.04, length * 0.024, GameTools.INK);
    ctx.restore();
  },

  create(game) {
    const { participants, seed } = game, winners = GameTools.winnersOf(game), goal = GameTools.goalOf(game), count = participants.length, plan = this.plan(count, seed, goal), { catches, bySeat } = plan;
    const personAt = GameKit.seat(count, seed, winners, plan.winners.map(({ seat }) => seat)), { clamp, smooth } = GameKit, START_MS = GameTools.COUNTDOWN_MS;

    return {
      draw: (ctx, w, h, elapsed, isRevealed, revealedMs) => {
        const t = Math.max(0, elapsed - START_MS), shownMs = elapsed + (isRevealed ? revealedMs : 0), isOver = t >= this.RUN_MS;
        const isOut = GameKit.isOut(isRevealed, revealedMs);
        const bestOf = seat => bySeat[seat].reduce((best, fish) => fish.at <= t && fish.size > best ? fish.size : best, 0);
        const ranking = bySeat.map((_, seat) => ({ seat, best: bestOf(seat) })).filter(({ best }) => best > 0).sort((a, b) => b.best - a.best || a.seat - b.seat);

        return GameKit.frame(ctx, w, h, '#2f7fa8', () => {
          const boardW = Math.max(118, Math.min(190, w * 0.27)), rowH = Math.max(18, Math.min(30, h * 0.04)), areaW = w - boardW - 10;
          // 물결
          ctx.strokeStyle = '#ffffff30';
          ctx.lineWidth = 2;
          for (let y = 18; y < h; y += 34) {
            ctx.beginPath();
            for (let x = 0; x <= w; x += 14) ctx.lineTo(x, y + Math.sin(x / 32 + shownMs / 600 + y) * 4);
            ctx.stroke();
          }
          const place = i => { const s = GameKit.grid(i, count, areaW - 8, h * 0.85, 1); return { x: 4 + s.x, y: h * 0.13 + s.y, size: Math.min(s.w * 0.62, s.h * 0.58, h * 0.24) }; };
          const spots = bySeat.map((list, seat) => {
            const person = personAt[seat], spot = place(person), sway = Math.sin(shownMs / 500 + person * 1.7) * spot.size * 0.03;
            const last = list.findLast(fish => fish.at <= t), next = list.find(fish => fish.at > t);
            return { seat, person, x: spot.x, y: spot.y + sway, size: spot.size,
              caught: last && (t - last.at < this.SHOW_MS) ? last : null, caughtMs: last ? t - last.at : 0, fight: next && next.at - t < this.FIGHT_MS ? 1 - (next.at - t) / this.FIGHT_MS : 0 };
          });
          const isGone = person => isOut && winners.includes(person);
          for (const { seat, person, x, y, size, caught, caughtMs, fight } of spots) {
            const personSize = size * 0.72, feet = y + size * 0.24;
            if (!isGone(person)) {
              ctx.save();
              ctx.translate(x - size * 0.12, feet);
              if (fight) ctx.rotate(-0.12 + Math.sin(shownMs / 28) * 0.05);
              GameTools.person(ctx, 0, 0, personSize, GameKit.color(person), 0, caught && caught.junk < 0 ? 'cheer' : 'ready', Math.max(1, size * 0.015));
              ctx.restore();
            }
            // 배. 1·2·3등은 금빛이고 등수가 적혀 있다
            const rank = ranking.findIndex(entry => entry.seat === seat);
            ctx.beginPath();
            ctx.moveTo(x - size * 0.52, y + size * 0.16);
            ctx.lineTo(x + size * 0.52, y + size * 0.16);
            ctx.lineTo(x + size * 0.36, y + size * 0.42);
            ctx.lineTo(x - size * 0.36, y + size * 0.42);
            const isMedal = rank >= 0 && rank < Math.max(goal, this.BOATS.length);
            ctx.fillStyle = goal > 1 ? rank >= 0 && rank < goal ? this.BOATS[0] : '#8a5a34' : this.BOATS[rank] || '#8a5a34';
            ctx.fill();
            if (isMedal) GameTools.text(ctx, String(rank + 1), x, y + size * 0.29, Math.max(9, size * 0.2), rank >= goal ? '#fff' : GameTools.INK);
            // 낚싯대와 찌
            if (!caught && !isGone(person)) {
              const tipX = x + size * 0.42, tipY = y - size * (fight ? 0.18 : 0.3), floatX = x + size * 0.6 + (fight ? Math.sin(shownMs / 35) * size * 0.05 : 0), floatY = y + size * (fight ? 0.37 : 0.33);
              ctx.beginPath();
              ctx.moveTo(x - size * 0.05, y - size * 0.05);
              ctx.quadraticCurveTo(x + size * 0.2, y - size * 0.35, tipX, tipY);
              ctx.lineWidth = Math.max(1.5, size * 0.03);
              ctx.strokeStyle = '#e6c88a';
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(tipX, tipY);
              ctx.lineTo(floatX, floatY);
              ctx.lineWidth = 1;
              ctx.strokeStyle = '#ffffffc0';
              ctx.stroke();
              GameTools.ball(ctx, floatX, floatY, Math.max(2, size * 0.04), '#ff5a46');
              if (fight) GameTools.tag(ctx, '!', x + size * 0.15, y - size * 0.62, Math.max(14, size * 0.34), w, true);
            }
          }
          for (const { person, x, y, size } of spots) if (!isGone(person)) GameTools.tag(ctx, participants[person].name, x, y + size * 0.55, Math.max(9, Math.min(18, size * 0.17)), w, count <= 12);
          for (const { x, y, size, caught, caughtMs } of spots) {
            if (!caught || isOver) continue;
            const up = smooth(caughtMs / 260), fishY = y + size * 0.3 - up * size * 0.92, textSize = Math.max(10, Math.min(24, size * 0.2));
            ctx.globalAlpha = clamp((this.SHOW_MS - caughtMs) / 250);
            if (caught.junk >= 0) GameTools.tag(ctx, this.JUNK[caught.junk], x, fishY, textSize * 1.1, w, true);
            else {
              this.drawFish(ctx, x, fishY, size * (0.34 + Math.min(1, caught.size / 1200) * 0.85), caught.size, Math.sin(caughtMs / 60) * 0.18);
              GameTools.tag(ctx, this.cm(caught.size), x, fishY - size * 0.2 - textSize * 0.4, textSize, w, true);
            }
          }
          ctx.globalAlpha = 1;

          // 오른쪽: 남은 시간과 순위
          const px = w - boardW - 6, rows = Math.min(count, h >= 420 ? 10 : 5), left = Math.max(0, this.RUN_MS - t);
          GameTools.box(ctx, px, 6, boardW, 48 + rows * rowH + 6, 10, '#0b2436dd');
          GameTools.text(ctx, isOver ? '끝!' : `${Math.ceil(left / 1000)}초`, px + boardW / 2, 30, 26, left < 6000 && !isOver && Math.sin(shownMs / 90) > 0 ? '#ff7a66' : '#fff');
          for (let i = 0; i < rows; i++) {
            const y = 50 + rowH * (i + 0.5), entry = ranking[i];
            GameTools.text(ctx, String(i + 1), px + 13, y, 12, i >= goal ? '#9fc4d8' : '#ffd36b');
            if (!entry) continue;
            GameTools.name(ctx, participants[personAt[entry.seat]].name, px + 23 + (boardW - 82) / 2, y, boardW - 82, rowH - 3, i >= goal ? '#fff' : '#ffd36b', 14);
            GameTools.text(ctx, this.cm(entry.best), px + boardW - 30, y, 12, i >= goal ? '#cfe3ee' : '#ffd36b');
          }
          // 당첨권과 나머지를 가르는 선
          if (goal > 1 && goal < rows) { ctx.fillStyle = '#ffd36b'; ctx.fillRect(px + 6, 50 + rowH * goal - 1, boardW - 12, 2); }
          // 1등이 바뀌면 크게 알린다. 여럿을 뽑으면 당첨권에 새로 든 사람을 알린다.
          let top = 0, news = null, before = -1, newsRank = 1;
          if (goal > 1) {
            const bests = new Map();
            for (const fish of catches) {
              if (fish.at > t) break;
              const placeOf = size => [...bests].filter(([seat, best]) => seat !== fish.seat && best >= size).length + 1, old = bests.get(fish.seat) || 0;
              if (fish.size <= old) continue;
              const place = placeOf(fish.size), wasIn = old > 0 && placeOf(old) <= goal, isFull = bests.size >= goal;
              bests.set(fish.seat, fish.size);
              if (isFull && place <= goal && !wasIn) { news = fish; newsRank = place; }
            }
          } else for (const fish of catches) {
            if (fish.at > t) break;
            if (fish.size > top) { top = fish.size; if (before !== fish.seat && before >= 0) news = fish; before = fish.seat; }
          }
          if (news && !isOver) {
            const [, kind] = this.KINDS.find(([limit]) => news.size / 10 < limit);
            GameKit.pop(ctx, areaW, h * 0.055, `${participants[personAt[news.seat]].name} ${kind} ${this.cm(news.size)} ${newsRank}등!`, Math.min(w, h) * 0.065, t - news.at, 1700);
          }
          if (!winners.length) return undefined;
          GameTools.countdown(ctx, 0, 0, areaW, h, elapsed);
          const people = winners.map(winner => { const at = spots.find(({ person }) => person === winner); return { name: participants[winner].name, color: GameKit.color(winner), from: { x: at.x, ground: at.y + at.size * 0.24, size: at.size * 0.72 } }; });
          return GameKit.finale(ctx, w, h, { ms: t - this.RUN_MS, isRevealed, revealedMs, people,
            carry: (big, i) => { const { best } = plan.winners[i]; this.drawFish(ctx, 0, -big * 1.24, big * 0.8, best); GameTools.text(ctx, this.cm(best), -big * 0.01, -big * 1.235, big * 0.1, '#fff'); } });
        });
      }
    };
  }
};

GAMES.fishing = {
  title: '낚시 대회',
  isMulti: true,
  autoReveal: true,
  revealMs: GameKit.REVEAL_MS,
  durationMs: () => GameTools.COUNTDOWN_MS + FishingCup.RUN_MS + GameKit.OUTRO_MS,
  create: game => FishingCup.create(game)
};
