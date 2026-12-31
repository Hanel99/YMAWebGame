// 대기실. 모집할 때부터 게임을 고르기 전까지, 참가하는 사람의 캐릭터가 게임 화면에 나타나 돌아다닌다. 취소하면 사라진다.
const Lobby = {
  MAX_SIZE: 120,    // 가장 큰 키
  STAY_MS: 3600,    // 갈 곳을 새로 정하는 간격
  POP_MS: 450,      // 나타나는 시간
  GONE_MS: 350,     // 사라지는 시간
  PUFF_MS: 600,     // 나타나거나 사라질 때 튀는 조각이 남는 시간

  // 사람마다 돌아다닐 구역을 바둑판처럼 나눈다. 캐릭터가 가장 커지는 줄 수를 고른다.
  layout(count, w, h) {
    let best = null;
    for (let cols = 1; cols <= count; cols++) {
      const rows = Math.ceil(count / cols), cellW = w / cols, cellH = h / rows;
      const size = Math.min(this.MAX_SIZE, h * 0.32, cellH * 0.6, cellW * 0.95);
      if (!best || size > best.size) best = { cols, rows, cellW, cellH, size };
    }
    return best;
  },

  // 지금 갈 곳. 사람과 시각으로만 정해서 어느 화면에서나 거의 같은 곳을 돌아다닌다.
  // 사람이 적으면 옆 구역까지 넘나들고, 많으면 이름이 겹치지 않게 제자리 가까이에서만 움직인다.
  goalOf(id, i, count, { cols, rows, cellW, cellH, size }, w, h, at) {
    const seed = [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
    const random = GameTools.random(seed + Math.floor(at / this.STAY_MS + (seed % 97) / 97) * 7919);
    const row = Math.floor(i / cols), inRow = Math.min(cols, count - row * cols), roam = count > 16 ? 0.12 : count > 8 ? 0.4 : 0.9;
    const x = w / 2 + (i % cols - (inRow - 1) / 2) * cellW + (random() * 2 - 1) * roam * cellW;
    const ground = (row + 0.8) * cellH + (random() * 2 - 1) * roam * cellH * 0.6;
    const side = Math.min(w / 2, size * 0.45);
    return { x: Math.max(side, Math.min(w - side, x)), ground: Math.max(Math.min(size * 1.3, h * 0.8), Math.min(h - Math.min(28, cellH * 0.2), ground)) };
  },

  // getPeople: 지금 참가하는 사람들 [{ id, name, number: 색 번호, isMe }]. 드나들 수 있어서 그릴 때마다 새로 묻는다.
  create(getPeople, getActions = () => ({})) {
    const walkers = new Map();
    const effects = new Map(), seen = new Map();
    let drawnAt = null, drawnW = 0, drawnH = 0;

    return {
      draw(ctx, w, h) {
        const people = getPeople(), now = performance.now(), isFirst = drawnAt === null;
        const seconds = isFirst ? 0 : Math.min(100, now - drawnAt) / 1000, isResized = w !== drawnW || h !== drawnH;
        [drawnAt, drawnW, drawnH] = [now, w, h];
        const area = Lobby.layout(people.length, w, h), ids = new Set(people.map(({ id }) => id));

        people.forEach((person, i) => {
          const goal = Lobby.goalOf(person.id, i, people.length, area, w, h, store.now());
          let walker = walkers.get(person.id);
          if (!isFirst && (!walker || walker.goneAt)) Sfx.play('join');
          if (!walker || walker.goneAt) walkers.set(person.id, walker = { ...goal, size: area.size, bornAt: isFirst ? -Infinity : now, steps: 0, side: 1 });
          Object.assign(walker, person, { cellW: area.cellW });
          walker.size += (area.size - walker.size) * (isResized ? 1 : 1 - Math.exp(-seconds * 8));
          Lobby.walk(walker, goal, seconds, isResized);
          if (walker.runUntil > now) walker.steps += seconds * 13;
        });
        for (const [id, walker] of walkers) {
          if (!ids.has(id) && !walker.goneAt) {
            walker.goneAt = now;
            Sfx.play('leave');
          }
          if (walker.goneAt && now - walker.goneAt > Lobby.PUFF_MS) walkers.delete(id);
        }

        for (const [id, action] of Object.entries(getActions() || {})) {
          if (!action || action.n <= (seen.get(id) || 0)) continue;
          seen.set(id, action.n);
          if (action.at && Math.abs(store.now() - action.at) > 3000) continue;
          effects.set(id, { ...action, id, at: now });
          if (action.type === 'run' && walkers.has(id)) walkers.get(id).runUntil = now + 1450;
        }
        for (const [id, action] of effects) if (now - action.at > 1900) effects.delete(id);

        if (!walkers.size) GameTools.text(ctx, '참가하면 여기에 캐릭터가 나타나요', w / 2, h / 2, Math.min(20, w / 19), '#a9cdc8');
        // 앞쪽(아래)에 있는 사람이 뒷사람을 가린다. 이름은 캐릭터에 가리지 않게 나중에 쓴다.
        const all = [...walkers.values()].sort((a, b) => a.ground - b.ground);
        for (const walker of all) Lobby.drawWalker(ctx, walker, now);
        for (const action of effects.values()) Lobby.drawAction(ctx, action, walkers, now);
        for (const walker of all) if (!walker.goneAt) Lobby.drawName(ctx, w, walker, now);
      }
    };
  },

  walk(walker, goal, seconds, isJump) {
    const dx = goal.x - walker.x, dy = goal.ground - walker.ground, distance = Math.hypot(dx, dy);
    const step = Math.min(distance, Math.max(walker.size * 1.1, distance * 0.8) * seconds);
    walker.isWalking = !isJump && distance > 1.5;
    if (isJump || distance <= step || !distance) { walker.x = goal.x; walker.ground = goal.ground; return; }
    walker.x += dx / distance * step;
    walker.ground += dy / distance * step;
    walker.steps += step / walker.size * 6;
    if (Math.abs(dx) > 2) walker.side = Math.sign(dx);
  },

  scaleOf({ bornAt, goneAt }, now) {
    if (goneAt) return Math.max(0, 1 - (now - goneAt) / this.GONE_MS);
    const p = Math.min(1, (now - bornAt) / this.POP_MS);
    return p < 1 ? Math.sin(p * Math.PI * 0.62) / Math.sin(Math.PI * 0.62) : 1;
  },

  drawWalker(ctx, walker, now) {
    const { x, ground, size, number, steps, side, isWalking, bornAt, goneAt } = walker;
    const scale = this.scaleOf(walker, now), color = `hsl(${GameTools.hueOf(number)} 80% 62%)`, isNew = now - bornAt < 1100;
    if (scale > 0) {
      ctx.save();
      if (walker.isIn === false) ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(x, ground, size * 0.27 * scale, size * 0.055 * scale, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#12312e80';
      ctx.fill();
      ctx.save();
      ctx.translate(x, ground);
      ctx.scale(scale * (isWalking && !isNew ? side : 1), scale);
      GameTools.person(ctx, 0, 0, size, color, steps, isNew ? 'cheer' : isWalking || walker.runUntil > now ? 'run' : 'ready', Math.max(1, size * 0.018));
      ctx.restore();
      ctx.restore();
    }
    this.puff(ctx, x, ground - size * 0.5, size, color, now - (goneAt || bornAt));
  },

  drawAction(ctx, action, walkers, now) {
    const actor = walkers.get(action.id), target = walkers.get(action.target);
    if (!actor || actor.goneAt) return;
    const age = now - action.at, fade = Math.min(1, (1900 - age) / 350), size = Math.max(22, actor.size * 0.42);
    const icons = { fart: '💨', wave: '👋', run: '🏃💨', bonk: '💫', handshake: '🤝' };
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${size}px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif`;
    if (action.type === 'rps' && target && !target.goneAt) {
      const hand = { rock: '✊', paper: '✋', scissors: '✌️' };
      const y = Math.min(actor.ground, target.ground) - Math.max(actor.size, target.size) * 0.95 - size * 0.5;
      ctx.fillText(hand[action.hand] || '✊', actor.x, y);
      ctx.fillText(hand[action.targetHand] || '✊', target.x, y);
      const label = action.result === 'win' ? '승리!' : action.result === 'lose' ? '패배' : '비김';
      ctx.font = `bold ${Math.max(15, size * 0.55)}px system-ui, sans-serif`;
      ctx.fillStyle = action.result === 'win' ? '#ffd36b' : '#fff';
      ctx.fillText(label, actor.x, y - size * 0.8);
      const otherLabel = action.result === 'win' ? '패배' : action.result === 'lose' ? '승리!' : '비김';
      ctx.fillStyle = action.result === 'lose' ? '#ffd36b' : '#fff';
      ctx.fillText(otherLabel, target.x, y - size * 0.8);
    } else if (action.type === 'bonk' && target && !target.goneAt) {
      ctx.fillText('💫', target.x, target.ground - target.size * 1.15);
      ctx.fillText('🏃💨', actor.x, actor.ground - actor.size * 1.05);
    } else if (action.type === 'handshake' && target && !target.goneAt) {
      const x = (actor.x + target.x) / 2, y = (actor.ground + target.ground) / 2 - Math.max(actor.size, target.size) * 0.85;
      ctx.fillText(icons.handshake, x, y);
    } else {
      ctx.fillText(icons[action.type] || '✨', actor.x, actor.ground - actor.size * 1.05 - Math.sin(age / 110) * 5);
    }
    ctx.restore();
  },

  // 뿅 나타나거나 사라질 때 둥글게 튀는 조각
  puff(ctx, x, y, size, color, ms) {
    if (ms >= this.PUFF_MS) return;
    const p = ms / this.PUFF_MS, far = size * (0.35 + 0.5 * (1 - (1 - p) ** 2));
    ctx.globalAlpha = 1 - p;
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI / 5;
      GameTools.ball(ctx, x + Math.cos(angle) * far, y + Math.sin(angle) * far, size * 0.06 * (1 - p * 0.6), i % 2 ? '#fff3c4' : color);
    }
    ctx.globalAlpha = 1;
  },

  drawName(ctx, w, walker, now) {
    const { x, ground, size, name, isMe, cellW } = walker;
    // 닉네임은 되도록 다 보여 주고, 너무 작아질 때만 줄인다.
    const max = Math.max(10, Math.min(18, size * 0.24)), full = (cellW - 4) / GameTools.widthOf(ctx, name), isFull = full >= Math.min(11, max);
    ctx.globalAlpha = Math.min(1, this.scaleOf(walker, now)) * (walker.isIn === false ? 0.35 : 1);
    GameTools.tag(ctx, name, x, ground + max * 0.85, isFull ? Math.min(max, full) : Math.min(max, Math.max(8, (cellW - 4) / 5.6)), w, isFull);
    if (isMe) this.drawMark(ctx, x, ground - size * (1.1 + GameTools.hatRoom * 1.4), Math.max(5, size * 0.08));
    ctx.globalAlpha = 1;
  },

  // 내 캐릭터를 가리키는 세모
  drawMark(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - r, y - r * 1.3);
    ctx.lineTo(x + r, y - r * 1.3);
    ctx.closePath();
    ctx.fillStyle = '#ffd36b';
    ctx.fill();
  }
};
