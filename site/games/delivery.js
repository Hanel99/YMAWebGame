// 산타 선물 배달. 산타가 지나가며 던지는 상자는 거의 다 가짜다. 마지막 진짜 선물은 낙하산을 타고 남은 사람들 사이를 떠다니다 한 명에게 내려앉는다.
const FAKES = ['석탄!', '빈 상자!', '돌멩이!', '짝짝이 양말!', '당근!', '눈덩이!'];

GAMES.delivery = Xmas.game({
  title: '산타 선물 배달',
  plan: (count, random) => {
    const made = Xmas.knockout(count, random, { keep: Math.min(3, count), pace: 2900 }), dropAt = made.finishMs + 900;
    // 낙하산이 지나갈 자리. 이긴 자리에 내리기 전에 다른 사람 위도 들른다.
    const last = made.order.slice(-Math.min(3, count)), visits = [];
    for (let i = 0; i < (last.length > 1 ? 4 : 1); i++) {
      const others = last.filter(seat => seat !== visits.at(-1));
      visits.push(others.length ? others[Math.floor(random() * others.length)] : last[0]);
    }
    const winner = last[Math.floor(random() * last.length)];
    if (visits.at(-1) !== winner) visits.push(winner);
    return { ...made, last, visits, dropAt, winner, fake: Array.from({ length: count }, () => Math.floor(random() * FAKES.length)), finishMs: dropAt + 1000 + visits.length * 1300 };
  },

  draw(s) {
    const { ctx, w, h, t, shown, plan } = s, FLY = 750;
    Xmas.night(ctx, w, h, shown, 0.3);
    for (let i = 0; i < 9; i++) Xmas.tree(ctx, w * (i + 0.5) / 9, h * 0.33, h * (0.09 + (i * 7 % 4) * 0.015), '#23664a');
    const big = Math.min(w * 0.13, h * 0.13), list = s.slots(Xmas.rows(w, h, { top: 0.33, bottom: 0.04, scale: 0.6, max: 0.24 }));
    // 산타는 하늘을 오가다, 진짜 선물을 떨어뜨리고 나면 떠난다.
    const PASS = 3600, santaAt = time => { const k = Math.floor(time / PASS), p = (time / PASS - k) * 1.3 - 0.15; return { x: (k % 2 ? 1 - p : p) * w, y: h * 0.17, isLeft: k % 2 === 1 }; };
    const santa = santaAt(t);
    const isAway = t > plan.dropAt + PASS && Math.floor(t / PASS) > Math.floor(plan.dropAt / PASS);
    if (!isAway) {
      GameTools.ball(ctx, w * 0.86, h * 0.13, h * 0.07, '#fdf3cf');
      Xmas.santa(ctx, santa.x + (santa.isLeft ? 1 : -1) * big * 0.1, santa.y - big * 0.12, big * 0.85, 'ready');
      Xmas.sleigh(ctx, santa.x, santa.y, big, Xmas.RED, shown, santa.isLeft);
    }
    const isEnd = t >= plan.finishMs;
    for (const { seat, x, y, size, outMs } of list) {
      if (outMs > 1500) continue;
      const alpha = GameKit.clamp((1500 - Math.max(0, outMs)) / 350), ground = y + size * 0.55, isHoping = plan.last.includes(seat) && t > plan.dropAt;
      s.person(seat, x, ground, size, { alpha, pose: (isEnd && seat === plan.winner) || (isHoping && !isEnd) ? 'cheer' : 'ready', color: outMs > 0 ? '#565d68' : undefined });
      ctx.globalAlpha = alpha;
      s.tag(seat, x, ground + Xmas.label(size) * 0.7, Xmas.label(size), list.length <= 12);
      if (outMs > 0) { Xmas.gift(ctx, x, ground - size * 0.22, size * 0.36, Xmas.GIFTS[seat % 5], GameKit.clamp(outMs / 200)); GameTools.tag(ctx, FAKES[plan.fake[seat]], x, ground - size * (0.75 + GameKit.clamp(outMs / 400) * 0.45), Math.max(10, size * 0.24), w, true); }
      ctx.globalAlpha = 1;
    }
    for (const { seat, x, y, size, outMs } of list) {
      if (outMs < -FLY || outMs >= 0) continue;
      const p = 1 + outMs / FLY, from = santaAt(plan.outAt[seat] - FLY), startX = Math.max(0, Math.min(w, from.x));
      ctx.save();
      ctx.translate(GameKit.mix(startX, x, p), GameKit.mix(from.y, y + size * 0.3, p * p));
      ctx.rotate(p * 6);
      Xmas.gift(ctx, 0, 0, Math.max(9, size * 0.36), Xmas.GIFTS[seat % 5]);
      ctx.restore();
    }
    // 진짜 선물
    if (t > plan.dropAt) {
      const k = (t - plan.dropAt - 700) / 1300, spot = seat => { const at = list.find(one => one.seat === seat); return at || list[0]; };
      const i = Math.max(0, Math.min(plan.visits.length - 1, Math.floor(k))), to = spot(plan.visits[i]), from = i > 0 ? spot(plan.visits[i - 1]).x : Math.max(0, Math.min(w, santaAt(plan.dropAt).x));
      const p = GameKit.clamp((t - plan.dropAt) / (plan.finishMs - plan.dropAt)), size = Math.min(w, h) * 0.13;
      const x = GameKit.mix(from, to.x, GameKit.smooth(i === 0 ? (t - plan.dropAt) / 1700 : (k - i) / 0.85)), y = GameKit.mix(h * 0.17, to.y + to.size * 0.55 - to.size * 1.15 - size * 0.4, p);
      if (!s.isGone(plan.winner)) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(shown / 420) * 0.14 * (1 - p * 0.6));
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(side * size * 0.75, -size * 1.05); ctx.lineTo(0, -size * 0.3); ctx.stroke(); }
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, -size * 1.05); ctx.arc(0, -size * 1.05, size * 0.78, Math.PI * (1 + i / 4), Math.PI * (1.25 + i / 4)); ctx.fillStyle = i % 2 ? '#fff' : Xmas.RED; ctx.fill(); }
        GameTools.light(ctx, 0, 0, size * 1.1, 0.1, 0.7);
        Xmas.gift(ctx, 0, 0, size * 0.7, Xmas.RED);
        ctx.restore();
      }
      GameKit.pop(ctx, w, h * 0.1, '이번엔 진짜 선물!', Math.min(w, h) * 0.085, t - plan.dropAt, 2600);
    }
    Xmas.flakes(ctx, w, h, shown);
    Sfx.events('out', plan.outAt, t);
    Sfx.events('ding', [plan.dropAt], t);
    GameKit.badge(ctx, `남은 사람 ${s.left()}명`);
  }
});
