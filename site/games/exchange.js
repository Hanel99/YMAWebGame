// 선물 교환. 둥글게 서서 캐럴에 맞춰 선물을 옆으로 돌린다. 멈출 때마다 몇 상자가 열리고, 꽝을 든 사람은 빠진다.
// 두 명이 남으면 상자를 든 채 기다리고, 공개하면 함께 연다.
const EXCHANGE = { GATHER_MS: 700, BEAT_MS: 430, OPEN_MS: 1700 };

GAMES.exchange = Xmas.game({
  title: '선물 교환',
  isHeld: true,
  plan: (count, random) => {
    const rounds = [];
    let seats = Array.from({ length: count }, (_, i) => i), at = 0;
    while (seats.length > 1) {
      const n = seats.length, isLast = n === 2, beats = (isLast ? 9 : 4) + Math.floor(random() * 3), k = isLast ? 1 : n <= 4 ? 1 : Math.min(n - 2, Math.round(n * 0.5)), out = GameKit.shuffle([...seats], random).slice(0, k);
      rounds.push({ at, seats, out, beats, isLast });
      at += EXCHANGE.GATHER_MS + beats * EXCHANGE.BEAT_MS + (isLast ? 900 : EXCHANGE.OPEN_MS);
      seats = seats.filter(seat => !out.includes(seat));
    }
    return { rounds, winner: seats[0], finishMs: count < 2 ? 1000 : at, openMs: 2500 };
  },

  draw(s) {
    const { ctx, w, h, t, shown, plan, count } = s, k = plan.rounds.findLastIndex(({ at }) => t >= at), round = plan.rounds[k], prev = plan.rounds[k - 1];
    Xmas.night(ctx, w, h, shown, 0.3);
    Xmas.tree(ctx, w / 2, h * 0.68, h * 0.4);
    Xmas.star(ctx, w / 2, h * 0.28, h * 0.035);
    for (let i = 0; i < 9; i++) GameTools.ball(ctx, w / 2 + Math.sin(i * 2.4) * h * 0.02 * (i + 1), h * (0.33 + i * 0.028), h * 0.011, Math.sin(shown / 200 + i * 2) > 0 ? '#ffe48a' : Xmas.GIFTS[i % 5]);
    if (!round) { const size = h * 0.22, lid = GameKit.smooth((t - 2000) / 400); s.person(0, w / 2, h * 0.85, size, { pose: s.isDone ? 'cheer' : 'ready' }); Xmas.gift(ctx, w / 2 + size * 0.45, h * 0.8, size * 0.4, Xmas.RED, lid); s.tag(0, w / 2, h * 0.89, 18, true); return; }
    const inRound = t - round.at, n = round.seats.length, beat = Math.max(0, Math.min(round.beats, (inRound - EXCHANGE.GATHER_MS) / EXCHANGE.BEAT_MS)), step = Math.floor(beat) + GameKit.smooth((beat % 1) / 0.6), isStop = beat >= round.beats;
    const openMs = round.isLast ? t - plan.finishMs - 1000 : inRound - EXCHANGE.GATHER_MS - round.beats * EXCHANGE.BEAT_MS - 450, near = GameKit.smooth(inRound / (EXCHANGE.GATHER_MS - 150));
    const place = (i, m) => Xmas.ring(w, h, i / m, m), before = prev && s.inOrder(prev.seats), people = s.inOrder(round.seats).map((seat, i) => ({ seat, i, ...(before ? s.blend(place(before.indexOf(seat), before.length), place(i, n), near) : place(i, n)) })).sort((a, b) => a.y - b.y);
    for (const { seat, i, x, y, size } of people) {
      const isOut = round.out.includes(seat) && openMs > 0, isWin = round.isLast && !round.out.includes(seat) && openMs > 0, alpha = isOut && !round.isLast ? GameKit.clamp(1 - (openMs - 750) / 450) : 1;
      s.person(seat, x, y, size, { pose: isWin ? 'cheer' : 'ready', alpha, color: isOut ? '#5c6672' : undefined });
      ctx.globalAlpha = alpha;
      s.tag(seat, x, y + Xmas.label(size) * 0.8, Xmas.label(size), n <= 10);
      ctx.globalAlpha = 1;
    }
    // 상자는 한 박자에 한 칸씩 옆으로 간다.
    for (let b = 0; b < n; b++) {
      const at = b + step, lift = Math.sin((at % 1) * Math.PI), from = people.find(({ i }) => i === Math.floor(at) % n), to = people.find(({ i }) => i === (Math.floor(at) + 1) % n), p = at % 1;
      const x = GameKit.mix(from.x, to.x, p), size = GameKit.mix(from.size, to.size, p), y = GameKit.mix(from.y, to.y, p) - size * (0.36 + lift * (n === 2 ? 0.9 * (b ? 1 : 0.35) : 0.35)), holder = isStop ? from.seat : -1, isOut = round.out.includes(holder);
      const isOpen = isStop && openMs > 0 && (isOut || round.isLast), lid = isOpen ? GameKit.smooth(openMs / 300) : 0, alpha = isOut && !round.isLast ? GameKit.clamp(1 - (openMs - 750) / 450) : 1;
      const shake = isStop && !isOpen && (isOut || round.isLast) ? Math.sin(shown / 22 + b) * size * 0.02 : 0;
      ctx.globalAlpha = alpha;
      if (isOpen && !isOut) GameTools.light(ctx, x, y - size * 0.1, size * 0.8 * lid, 0.15, 0.5);
      ctx.globalAlpha = alpha;
      Xmas.gift(ctx, x + shake, y, size * 0.4, Xmas.GIFTS[b % 5], lid);
      if (isOpen && isOut) { Xmas.coal(ctx, x, y - size * 0.35 * lid, size * 0.13); GameTools.tag(ctx, '꽝!', x, y - size * 0.75, Math.max(12, size * 0.27), w, true); }
      if (isOpen && !isOut) Xmas.star(ctx, x, y - size * 0.45 * lid, size * 0.16, '#ffd84d', shown / 500);
      ctx.globalAlpha = 1;
    }
    if (t > 0 && !isStop) for (let i = 0; i < 6; i++) { const p = (shown / 1900 + i / 6) % 1; ctx.globalAlpha = Math.sin(p * Math.PI); GameTools.text(ctx, i % 2 ? '♪' : '♫', w * (0.3 + i * 0.08) + Math.sin(shown / 300 + i) * 8, h * (0.2 - p * 0.14), Math.min(w, h) * 0.055, '#ffd36b'); ctx.globalAlpha = 1; }
    if (t > 0 && !isStop) Sfx.step('throw', k * 100 + Math.floor(beat));
    Sfx.events('whistle', [round.beats * EXCHANGE.BEAT_MS], inRound - EXCHANGE.GATHER_MS);
    Sfx.events('out', [0], openMs);
    GameKit.badge(ctx, `남은 상자 ${openMs > 0 ? n - round.out.length : n}개`);
    if (round.isLast) GameKit.pop(ctx, w, h * 0.12, isStop ? '누가 진짜일까?' : '마지막 두 상자!', Math.min(w, h) * 0.09, isStop ? inRound - EXCHANGE.GATHER_MS - round.beats * EXCHANGE.BEAT_MS : inRound, t > plan.finishMs ? 0 : Infinity);
    else GameKit.pop(ctx, w, h * 0.5, '멈춤!', Math.min(w, h) * 0.11, openMs + 450, 900);
  }
});
