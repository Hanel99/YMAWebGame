// 대기실. 모집할 때부터 게임을 고르기 전까지, 참가하는 사람의 캐릭터가 게임 화면에 나타나 돌아다닌다. 취소하면 사라진다.
const Lobby = {
  MEET_MS: 1100,
  PART_MS: 900,
  BONK_HIT_MS: 340,
  RPS_THROW_MS: 1060,
  ACTION_MS: { fart: 1550, wave: 1750, run: 1500, rps: 4050, bonk: 2900, handshake: 3350 },

  busyPeople(actions, now) {
    const busy = new Set();
    for (const [id, action] of Object.entries(actions || {})) {
      if (!action || !(now - action.at < this.ACTION_MS[action.type])) continue;
      busy.add(id);
      if (action.target) busy.add(action.target);
    }
    return busy;
  },
  MAX_SIZE: 120,    // 가장 큰 키
  WAYPOINT_MS: 4200, // 갈 곳을 새로 정하는 간격
  POP_MS: 450,      // 나타나는 시간
  GONE_MS: 350,     // 사라지는 시간
  PUFF_MS: 600,     // 나타나거나 사라질 때 튀는 조각이 남는 시간

  // 인원수는 캐릭터 크기에만 영향을 준다. 모두 화면 전체를 같은 이동 범위로 쓴다.
  field(count, w, h) {
    const size = Math.min(this.MAX_SIZE, h * 0.22, w * 0.25, Math.sqrt(w * h / Math.max(1, count)) * 0.56);
    const side = size * 0.74, bottom = Math.min(h * 0.22, Math.max(16, size * 0.3));
    return { size, left: side, right: w - side, top: size * 1.6, bottom: h - bottom };
  },

  // 등장 위치와 목적지를 각각 뽑는다. 사람과 시각으로 정해 여러 화면에서 비슷하게 움직인다.
  pointOf(seed, { left, right, top, bottom }) {
    const random = GameTools.random(seed);
    return { x: left + (right - left) * random(), ground: top + (bottom - top) * random() };
  },

  // getPeople: 지금 참가하는 사람들 [{ id, name, number: 색 번호, isMe }]. 드나들 수 있어서 그릴 때마다 새로 묻는다.
  create(getPeople, getActions = () => ({}), getConfirmedGame = () => null) {
    const walkers = new Map();
    const effects = new Map(), seen = new Map();
    let drawnAt = null, drawnW = 0, drawnH = 0, drawnSize = 0, confirmedGame = null;

    return {
      draw(ctx, w, h) {
        if (!w || !h) return;
        const people = getPeople(), now = performance.now(), sharedNow = store.now(), isFirst = drawnAt === null;
        const game = getConfirmedGame(), justConfirmed = game !== null && game !== confirmedGame;
        confirmedGame = game;
        const seconds = isFirst ? 0 : Math.min(100, now - drawnAt) / 1000, isResized = w !== drawnW || h !== drawnH;
        const field = Lobby.field(people.length, w, h), ids = new Set(people.map(({ id }) => id));
        const fieldChanged = isResized || field.size !== drawnSize;

        for (const person of people) {
          let walker = walkers.get(person.id);
          const isNew = !walker || walker.goneAt;
          if (isNew) {
            const seed = [...person.id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
            const spawn = Lobby.pointOf(seed ^ (Math.floor(sharedNow / Lobby.WAYPOINT_MS) * 104729), field);
            walkers.set(person.id, walker = { ...spawn, seed, size: field.size, bornAt: -Infinity, steps: 0, side: 1 });
          } else if (fieldChanged) {
            walker.x = Math.max(field.left, Math.min(field.right, walker.x * w / drawnW));
            walker.ground = Math.max(field.top, Math.min(field.bottom, walker.ground * h / drawnH));
          }
          if (!isFirst && (isNew || (person.isIn && (justConfirmed || walker.isIn === false)))) {
            walker.bornAt = now;
            if (isNew && !justConfirmed) Sfx.play('join');
          }
          Object.assign(walker, person);
          const leg = Math.floor(sharedNow / Lobby.WAYPOINT_MS + (walker.seed % 997) / 997);
          if (fieldChanged || walker.leg !== leg) {
            walker.leg = leg;
            walker.goal = Lobby.pointOf(walker.seed + leg * 7919, field);
          }
          walker.size += (field.size - walker.size) * (isResized ? 1 : 1 - Math.exp(-seconds * 8));
          if (!isNew && !(walker.escapedUntil > now)) Lobby.walk(walker, walker.goal, seconds);
          else walker.isWalking = false;
        }
        [drawnAt, drawnW, drawnH, drawnSize] = [now, w, h, field.size];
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
          const age = Math.max(0, sharedNow - action.at);
          if (!(age < Lobby.ACTION_MS[action.type])) continue;
          effects.set(id, { ...action, id, at: now - age });
        }
        for (const [id, action] of effects) {
          if (now - action.at < Lobby.ACTION_MS[action.type]) continue;
          effects.delete(id);
          const walker = walkers.get(id);
          if (walker && !walker.goneAt && !isResized && action.escape) {
            Object.assign(walker, action.escape, { isWalking: false, escapedUntil: now + 1100 });
          }
        }

        if (!walkers.size) GameTools.text(ctx, '아직 로비에 아무도 없어요', w / 2, h * 0.76, Math.min(20, w / 19), '#a9cdc8');
        // 앞쪽(아래)에 있는 사람이 뒷사람을 가린다. 이름은 캐릭터에 가리지 않게 나중에 쓴다.
        const figures = new Map([...walkers].map(([id, walker]) => [id, { ...walker }]));
        const playing = [], occupied = new Set();
        // 동시에 같은 사람을 고르면 먼저 시작한 동작만 보여 준다.
        for (const action of [...effects.values()].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))) {
          const actor = figures.get(action.id), target = figures.get(action.target);
          // 참가자와 로비 동작은 따로 도착할 수 있다. 대상이 아직 없으면 다음 프레임에서 다시 찾는다.
          if (!actor || (action.target && !target)) continue;
          if (actor.goneAt || occupied.has(action.id) || (target && (target.goneAt || occupied.has(action.target)))) {
            effects.delete(action.id);
            continue;
          }
          occupied.add(action.id);
          if (target) occupied.add(action.target);
          Lobby.poseAction(action, actor, target, now - action.at, w);
          if (action.type === 'bonk' && actor.isEscaping) {
            action.escape = { x: actor.x, ground: actor.ground, side: actor.facing };
          }
          playing.push({ action, actor, target });
        }
        const all = [...figures.values()].sort((a, b) => a.ground - b.ground);
        for (const walker of all) Lobby.drawWalker(ctx, walker, now);
        for (const walker of all) if (!walker.goneAt) Lobby.drawName(ctx, w, walker, now);
        for (const {action, actor, target} of playing) Lobby.drawAction(ctx, action, actor, target, now - action.at, w, h);
      }
    };
  },

  walk(walker, goal, seconds) {
    const dx = goal.x - walker.x, dy = goal.ground - walker.ground, distance = Math.hypot(dx, dy);
    const step = Math.min(distance, Math.max(walker.size * 1.1, distance * 0.8) * seconds);
    walker.isWalking = distance > 1.5;
    if (distance <= step) { walker.x = goal.x; walker.ground = goal.ground; return; }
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
      ctx.translate(x, ground - (walker.lift || 0));
      ctx.rotate(walker.tilt || 0);
      ctx.scale(scale * (walker.facing ?? (isWalking && !isNew ? side : 1)), scale);
      const pose = isNew ? 'cheer' : walker.pose || (isWalking ? 'run' : 'ready');
      GameTools.person(ctx, 0, 0, size, color, steps, pose, Math.max(1, size * 0.018), walker.arm);
      ctx.restore();
      ctx.restore();
    }
    this.puff(ctx, x, ground - size * 0.5, size, color, now - (goneAt || bornAt));
  },

  poseAction(action, actor, target, age, w) {
    const clamp = value => Math.max(0, Math.min(1, value));
    const ease = value => { const p = clamp(value); return p * p * (3 - 2 * p); };
    const mix = (from, to, p) => from + (to - from) * p;
    const stride = age * 0.026;
    actor.pose = 'ready';
    actor.facing = actor.side;
    if (action.type === 'wave') {
      actor.facing = 1;
      actor.arm = { length: 0.19, upper: 1.92, lower: 2.75 + Math.sin(age / 86) * 0.42 };
      actor.tilt = Math.sin(age / 110) * 0.06;
      return;
    }
    if (action.type === 'fart') {
      const puff = Math.sin(Math.PI * clamp(age / 760));
      actor.tilt = actor.facing * puff * 0.23;
      actor.lift = -actor.size * 0.045 * puff;
      return;
    }
    if (action.type === 'run') {
      const p = age / this.ACTION_MS.run;
      const range = Math.min(w * 0.28, actor.size * 1.75);
      actor.x = Math.max(actor.size * 0.4, Math.min(w - actor.size * 0.4, actor.x + actor.side * range * Math.sin(p * Math.PI)));
      actor.facing = p < 0.5 ? actor.side : -actor.side;
      actor.lift = Math.abs(Math.sin(stride)) * actor.size * 0.1;
      actor.steps = stride;
      actor.pose = 'run';
      return;
    }
    if (!target) return;

    const isBonk = action.type === 'bonk', isHandshake = action.type === 'handshake';
    const approach = this.MEET_MS, end = this.ACTION_MS[action.type], exit = end - this.PART_MS;
    const meet = ease(age / approach), part = ease((end - age) / this.PART_MS);
    const together = meet * part;
    const size = Math.min(actor.size, target.size);
    const side = target.x >= actor.x ? 1 : -1;
    const gap = size * (isHandshake ? 0.66 : isBonk ? 0.8 : 1.05);
    const margin = gap / 2 + size * 0.4;
    const center = Math.max(margin, Math.min(w - margin, (actor.x + target.x) / 2));
    const ground = (actor.ground + target.ground) / 2;
    const actorX = center - side * gap / 2, targetX = center + side * gap / 2;
    const actorTogether = isBonk ? meet : together;
    actor.x = mix(actor.x, actorX, actorTogether);
    target.x = mix(target.x, targetX, together);
    actor.ground = mix(actor.ground, ground, actorTogether);
    target.ground = mix(target.ground, ground, together);
    actor.size = mix(actor.size, size, isBonk ? meet * part : together);
    target.size = mix(target.size, size, together);
    actor.facing = side;
    target.facing = -side;
    target.pose = 'ready';
    if (age < approach || (!isBonk && age > exit)) {
      actor.pose = target.pose = 'run';
      actor.steps = target.steps = age * 0.014;
      if (age > exit) {
        actor.facing = -side;
        target.facing = side;
      }
      return;
    }

    const beat = age - approach;
    if (isHandshake) {
      const shake = Math.sin(beat / 65) * 0.27;
      actor.arm = target.arm = { length: 0.17, upper: 1.57 + shake, lower: 1.57 + shake };
    } else if (action.type === 'rps') {
      const pump = beat < this.RPS_THROW_MS ? Math.sin(beat / 60) * 0.58 : 0;
      actor.arm = target.arm = { length: 0.19, upper: 1.48 + pump, lower: 1.85 + pump };
      if (beat >= this.RPS_THROW_MS) {
        const winner = action.result === 'win' ? actor : action.result === 'lose' ? target : null;
        if (winner) winner.lift = Math.max(0, Math.sin((beat - this.RPS_THROW_MS) / 70)) * size * 0.11;
      }
    } else if (isBonk) {
      const hit = this.BONK_HIT_MS, recoil = beat - hit;
      if (recoil < 140) {
        const swing = ease(beat / hit);
        actor.arm = { length: 0.23, upper: 2.65 - swing * 1.08, lower: 2.9 - swing * 1.33 };
      }
      if (recoil >= 0) {
        const wobble = 1 - ease(recoil / 860);
        target.tilt = side * (Math.cos(recoil / 66) * 0.34 + 0.12) * wobble;
        target.x = Math.max(size * 0.4, Math.min(w - size * 0.4, target.x + side * size * 0.35 * Math.sin(Math.PI * clamp(recoil / 1080))));
      }
      if (recoil > 140) {
        const dash = ease((recoil - 140) / (end - approach - hit - 320));
        const edge = side > 0 ? size * 0.4 : w - size * 0.4;
        const distance = Math.min(Math.abs(actorX - edge), size * 2.6);
        actor.x = actorX - side * distance * dash;
        actor.facing = -side;
        actor.pose = dash < 1 ? 'run' : 'ready';
        actor.steps = stride;
        actor.isEscaping = true;
      }
    }
  },

  drawAction(ctx, action, actor, target, age, w, h) {
    const size = Math.max(12, Math.min(28, actor.size * 0.37));
    const headY = actor.ground - (actor.lift || 0) - actor.size * 1.1;
    const fade = Math.min(1, (this.ACTION_MS[action.type] - age) / 280);
    const ink = (icon, x, y, mirror = false) => {
      ctx.save();
      ctx.translate(Math.max(size / 2, Math.min(w - size / 2, x)), Math.max(size / 2, Math.min(h - size / 2, y)));
      if (mirror) ctx.scale(-1, 1);
      ctx.fillText(icon, 0, 0);
      ctx.restore();
    };
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = size + "px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
    if (action.type === 'fart') {
      ink('💨', actor.x - actor.facing * actor.size * (0.23 + age / 2400), actor.ground - actor.size * 0.42, actor.facing === 1);
    } else if (action.type === 'run') {
      ink('💨', actor.x - actor.facing * actor.size * 0.42, actor.ground - actor.size * 0.10, actor.facing === 1);
    } else if (action.type === 'wave') {
      ink('👋', actor.x, headY - size * 0.55);
    } else if (action.type === 'bonk' && age >= this.MEET_MS + this.BONK_HIT_MS && age < this.MEET_MS + this.BONK_HIT_MS + 370) {
      ink('💫', target.x, target.ground - target.size * 0.9);
    } else if (action.type === 'rps' && age >= this.MEET_MS + this.RPS_THROW_MS && age < this.ACTION_MS.rps - this.PART_MS) {
      const hands = { rock: '✊', paper: '✋', scissors: '✌️' };
      ink(hands[action.hand] || '✊', actor.x + actor.facing * actor.size * 0.33, actor.ground - actor.size * 0.76);
      ink(hands[action.targetHand] || '✊', target.x + target.facing * target.size * 0.33, target.ground - target.size * 0.76);
      const draw = action.result === 'draw';
      const labelSize = Math.max(10, size * 0.65);
      for (const [person, wins] of [[actor, action.result === 'win'], [target, action.result === 'lose']]) {
        const y = Math.max(labelSize, person.ground - person.size * 1.14 - (person.lift || 0));
        GameTools.text(ctx, draw ? '무승부' : wins ? '승리!' : '패배', person.x, y, labelSize, wins ? '#ffd36b' : '#fff');
      }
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
    const { x, ground, size, name, isMe } = walker;
    // 닉네임은 되도록 다 보여 주고, 너무 작아질 때만 줄인다.
    const max = Math.max(10, Math.min(18, size * 0.24)), labelW = Math.min(w - 6, Math.max(52, size * 2.2));
    const full = labelW / GameTools.widthOf(ctx, name), isFull = full >= Math.min(11, max);
    ctx.globalAlpha = Math.min(1, this.scaleOf(walker, now)) * (walker.isIn === false ? 0.35 : 1);
    GameTools.tag(ctx, name, x, ground + max * 0.85, isFull ? Math.min(max, full) : Math.min(max, Math.max(8, labelW / 5.6)), w, isFull);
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
