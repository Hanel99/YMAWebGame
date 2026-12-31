// 무너지는 땅 게임. 땅이 좌우, 상하로 절반씩 무너지고 한 칸만 남는다.
// 무너지는 횟수(2~6번)와 땅 크기(2x2~8x8)는 인원과 판에 따라 다르다.
// 어느 쪽이 무너질지 인원만 보고 알 수 없게, 양쪽 인원을 비슷하게 나눈다. 가끔은 많은 쪽이 한꺼번에 떨어진다.
// 땅이 무너질 때마다 남은 사람들이 남은 땅 안에서 다시 섞인다.
// 마지막 두 명이 남으면 멈추고, 공개하면 땅이 떨리다가 2등 쪽이 무너지고, 1등이 크게 나온다.
GAMES.island = {
  title: '무너지는 땅',
  MOVE_MS: 1500,
  get START_MS() { return this.MOVE_MS + GameTools.COUNTDOWN_MS; },
  CUT_MS: 4500,
  FINAL_MS: 2300,
  revealMs: 3200,
  MAX_CUTS: 6,
  durationMs(count, seed) { return this.START_MS + (this.leftCounts(count, seed).length - 2) * this.CUT_MS + this.FINAL_MS; },

  // 무너질 때마다 남는 인원: [전체, ..., 2, 1]
  leftCounts(count, seed) {
    const random = GameTools.random(seed ^ 0x51ed270b);
    const left = count <= 2 ? [count, count] : [count];
    let n = count;
    while (n > 2) {
      // 남은 횟수 안에 끝낼 수 있는 인원까지만 남긴다.
      const max = 1 << (this.MAX_CUTS - left.length), choices = [];
      for (let m = 2; m < n && m <= max; m++) {
        const rate = m / n;
        if (rate < 0.28 || rate > 0.68) continue;
        // 셋이 남으면 다음은 반드시 한 명만 떨어져 뻔하므로 드물게 고른다.
        choices.push({ m, weight: (rate < 0.42 ? 0.35 : rate > 0.6 ? 0.6 : 1) * (m === 3 ? 0.25 : 1) });
      }
      let at = random() * choices.reduce((sum, { weight }) => sum + weight, 0);
      const chosen = choices.find(({ weight }) => (at -= weight) < 0) || choices[choices.length - 1];
      n = chosen ? chosen.m : Math.min(max, n - 1);
      left.push(n);
    }
    left.push(1);
    return left;
  },

  // 누가 어느 칸에 서고 어느 쪽이 무너질지 정한다. 칸 번호는 세로 줄 * 8 + 가로 칸.
  plan(count, winner, seed) {
    const random = GameTools.random(seed);
    const shuffle = list => {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    };
    const tilesOf = ({ c, r, w, h }) => Array.from({ length: w * h }, (_, i) => (r + Math.floor(i / w)) * 8 + c + i % w);

    // 남는 칸을 먼저 정하고, 그 칸이 있는 쪽을 남기며 자른다.
    const left = this.leftCounts(count, seed), steps = left.length - 1;
    const isColumnFirst = random() < 0.5;
    // 먼저 잘리는 방향이 한 번 더 잘릴 수 있으므로 그쪽을 길게 잡는다.
    const long = 1 << Math.ceil(steps / 2), short = 1 << Math.floor(steps / 2);
    const start = { c: 0, r: 0, w: isColumnFirst ? long : short, h: isColumnFirst ? short : long };
    const lastTile = tilesOf(start)[Math.floor(random() * start.w * start.h)];
    const cuts = [];
    let land = start;
    for (let k = 0; k < steps; k++) {
      const isColumn = (k % 2 === 0) === isColumnFirst;
      const half = isColumn ? { ...land, w: land.w / 2 } : { ...land, h: land.h / 2 };
      const other = isColumn ? { ...half, c: land.c + half.w } : { ...half, r: land.r + half.h };
      const [keep, drop] = tilesOf(half).includes(lastTile) ? [half, other] : [other, half];
      // 경고 불빛이 양쪽을 오가는 횟수. 홀짝을 섞어 처음 켜진 쪽으로 결과를 짐작할 수 없게 한다.
      cuts.push({ before: land, keep, drop, dropTiles: tilesOf(drop), blinks: 9 + Math.floor(random() * 2) });
      land = keep;
    }

    // stages[k][i]: k번째로 무너지기 직전에 i번 사람이 선 칸. 이미 떨어졌으면 없다.
    const stages = [], fellAt = new Array(count).fill(-1);
    if (winner !== undefined) {
      const others = shuffle(Array.from({ length: count }, (_, i) => i).filter(i => i !== winner));
      cuts.forEach(({ keep, dropTiles }, k) => {
        const tileOf = new Array(count);
        const spread = (group, tiles) => group.forEach((person, i) => { tileOf[person] = tiles[i % tiles.length]; });
        const fallen = others.splice(0, left[k] - left[k + 1]);
        for (const person of fallen) fellAt[person] = k;
        spread(fallen, shuffle([...dropTiles]));
        spread(shuffle([winner, ...others]), shuffle(tilesOf(keep)));
        stages.push(tileOf);
      });
    }
    // turns[k][i]: k번째로 무너진 뒤 새 칸으로 갈 때 어느 쪽으로 돌아서 가는지
    const turns = cuts.map(({ keep }) => Array.from({ length: count }, () =>
      ({ x: keep.c + random() * keep.w, y: keep.r + random() * keep.h })));
    return { start, tiles: tilesOf(start), cuts, stages, turns, fellAt };
  },

  create({ participants, winner, seed }) {
    const { MOVE_MS, START_MS, CUT_MS, FINAL_MS } = this;
    const BLINK_MS = 2000, FALL_START = 2150, FALL_END = 2850, SHUFFLE_END = 4300;
    const TREMBLE = 1600, DROP_END = 2300, CLOSE_UP = 3200;   // 공개한 뒤 떨림, 2등 추락, 1등 확대가 끝나는 때
    const count = participants.length;
    const { start, tiles, cuts, stages, turns, fellAt } = this.plan(count, winner, seed);
    const clamp = v => Math.max(0, Math.min(1, v));
    const smooth = v => v * v * (3 - 2 * v);
    const cutOf = tile => cuts.findIndex(cut => cut.dropTiles.includes(tile)); // 끝까지 남는 칸은 -1

    // n명이 w x h칸 넓이에 고르게 선 자리와 키 (칸 단위)
    const place = (i, n, w, h) => {
      const cols = Math.ceil(Math.sqrt(n * w / h)), rows = Math.ceil(n / cols), row = Math.floor(i / cols);
      const inRow = row === rows - 1 ? n - row * cols : cols;
      return { x: (i % cols + 0.5 + (cols - inRow) / 2) / cols * w, y: (row + 0.5) / rows * h, size: Math.min(0.56, 0.62 * w / cols) };
    };
    const people = participants.map((_, i) => {
      const wait = place(i, count, start.w, start.h);
      // 칸을 같이 쓰는 사람들과 자리를 나눈다. 시작 전에는 아직 자리가 없다.
      const spots = stages.map(tileOf => {
        const tile = tileOf[i];
        if (tile === undefined) return null;
        const mates = tileOf.flatMap((t, j) => t === tile ? [j] : []);
        const inTile = place(mates.indexOf(i), mates.length, 1, 1);
        return { x: tile % 8 + inTile.x, y: Math.floor(tile / 8) + inTile.y, size: inTile.size };
      });
      return { wait, spots, cut: fellAt[i] };
    });

    return {
      draw(ctx, w, h, elapsed, isRevealed, revealedMs) {
        const time = Math.max(0, elapsed - START_MS);
        const k = Math.min(cuts.length - 1, Math.floor(time / CUT_MS)), t = time - k * CUT_MS;
        const isFinal = k === cuts.length - 1;
        const fall = isRevealed ? clamp((revealedMs - TREMBLE) / (DROP_END - TREMBLE)) : isFinal ? 0 : clamp((t - FALL_START) / (FALL_END - FALL_START));
        const move = smooth(clamp(elapsed / MOVE_MS));

        // 땅이 무너지면 사람들이 섞이는 동안 남은 땅으로 옮겨 가며 화면을 가득 채운다. 칸은 화면 비율에 맞춰 늘어난다.
        const zoom = isRevealed ? smooth(clamp((revealedMs - DROP_END) / (CLOSE_UP - DROP_END))) : isFinal ? 0 : smooth(clamp((t - FALL_END) / (SHUFFLE_END - FALL_END)));
        const { before, keep } = cuts[k];
        const mix = (p, q, v) => p + (q - p) * v;
        const viewW = mix(before.w, keep.w, zoom), viewH = mix(before.h, keep.h, zoom);
        const viewC = mix(before.c, keep.c, zoom), viewR = mix(before.r, keep.r, zoom);
        const unitX = w * 0.98 / viewW, unitY = h * 0.96 / viewH, unit = Math.min(unitX, unitY);
        const toX = x => w * 0.01 + (x - viewC) * unitX;
        const toY = y => h * 0.01 + (y - viewR) * unitY;

        // 경고 불빛: 빠르게 오가다 느려지며 무너질 쪽에 멈춘다. 마지막에는 양쪽 모두 켜 둔다.
        let warned = null;
        if (elapsed > START_MS && !isRevealed) {
          const blinkMs = isFinal ? FINAL_MS : BLINK_MS;
          const p = clamp(t / blinkMs), blinks = cuts[k].blinks;
          const step = Math.min(blinks - 1, Math.floor(blinks * (1 - (1 - p) ** 2)));
          Sfx.step('tick', k * 100 + step);
          const isDropSide = (blinks - 1 - step) % 2 === 0;
          warned = tile => (isFinal && p > 0.85) || cuts[k].dropTiles.includes(tile) === isDropSide;
        }

        // 공개하면 어느 쪽이 무너질지 모르게 양쪽 땅이 함께 점점 세게 떨린다.
        const isTrembling = isRevealed && revealedMs < TREMBLE;
        if (isTrembling) warned = () => true;
        const shakeOf = (tile, amount) => Math.sin((elapsed + (isRevealed ? revealedMs : 0)) / 18 + tile) * unit * amount;
        const tremble = isTrembling ? 0.012 + 0.035 * (revealedMs / TREMBLE) ** 2 : 0.012;

        Sfx.events('rumble', [0], isRevealed ? revealedMs : -1);
        Sfx.events('crash', [0], isRevealed ? revealedMs - TREMBLE : isFinal ? -1 : t - FALL_START);

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.clip();
        for (const tile of tiles) {
          const cut = cutOf(tile);
          if (cut >= 0 && cut < k) continue;
          const f = cut === k ? fall : 0;
          if (f >= 1) continue;
          const c = tile % 8, r = Math.floor(tile / 8), shrink = 1 - f * 0.5;
          const tileW = (unitX - unit * 0.05) * shrink, tileH = (unitY - unit * 0.07) * shrink;
          const shake = warned?.(tile) ? shakeOf(tile, tremble) : 0;
          const x = toX(c + 0.5) - tileW / 2 + shake, y = toY(r + 0.5) - tileH / 2 + f * f * unit * 0.5;
          ctx.globalAlpha = 1 - f;
          GameTools.box(ctx, x, y + unit * 0.05, tileW, tileH, unit * 0.1, '#5b4a35');
          GameTools.box(ctx, x, y, tileW, tileH, unit * 0.1, warned?.(tile) || f > 0 ? '#d9583f' : (c + r) % 2 ? '#86b874' : '#79ab68');
        }

        const visible = people.map((person, i) => ({ ...person, i })).filter(({ cut }) => !(cut >= 0 && (cut < k || (cut === k && fall >= 1))));
        const isShuffling = !isRevealed && zoom > 0 && zoom < 1;
        // 지금 선 자리(칸 단위)와 달리는 방향. 섞일 때는 무작위 지점 쪽으로 휘어 돌아서 새 칸으로 간다.
        const locate = ({ wait, spots, i }) => {
          const spot = spots[k] || wait;
          if (k === 0 && move < 1) {
            return { x: mix(wait.x, spot.x, move), y: mix(wait.y, spot.y, move), size: mix(wait.size, spot.size, move), dir: spot.x - wait.x };
          }
          const next = spots[k + 1];
          if (!next || zoom === 0) return { ...spot, dir: 0 };
          const turn = turns[k][i];
          const bend = axis => mix(mix(spot[axis], turn[axis], zoom), mix(turn[axis], next[axis], zoom), zoom);
          return { x: bend('x'), y: bend('y'), size: mix(spot.size, next.size, zoom), dir: mix(turn.x - spot.x, next.x - turn.x, zoom) };
        };
        const spots = visible.map(person => {
          const { i, cut } = person, at = locate(person);
          const f = cut === k ? fall : 0;
          const size = at.size * unit * (1 - f * 0.5) ;
          const shake = isTrembling ? shakeOf(stages[k][i], tremble) : 0;
          return { i, f, size, dir: at.dir, x: toX(at.x) + shake, y: toY(at.y) + size * 0.55 + f * f * unit * 0.5 };
        }).sort((p, q) => p.y - q.y);
        // 2등이 떨어지고 나면 1등이 가운데로 크게 나온다.
        const joyMs = isRevealed ? Math.max(0, revealedMs - DROP_END) : 0;
        const hero = joyMs > 0 ? spots.find(({ i }) => i === winner) : null;
        const isMoving = (elapsed > 0 && elapsed < MOVE_MS) || isShuffling;
        for (const { i, f, size, dir, x, y } of hero ? [] : spots) {
          ctx.globalAlpha = 1 - f;
          const pose = f > 0 ? 'cheer' : isMoving ? 'run' : 'ready';
          ctx.save();
          ctx.translate(x, y);
          if (isMoving && dir < 0) ctx.scale(-1, 1); // 왼쪽으로 달릴 때는 뒤집는다
          GameTools.person(ctx, 0, 0, size, GameTools.personColor(i), i + elapsed / 75, pose, Math.max(1, size * 0.018));
          ctx.restore();
        }
        for (const { i, f, size, x, y } of hero ? [] : spots) {
          ctx.globalAlpha = 1 - f;
          const tagSize = Math.max(9, Math.min(20, size * 0.3));
          GameTools.tag(ctx, participants[i].name, x, y - size * (1.12 + GameTools.hatRoom), tagSize, w, isRevealed || isFinal);
        }
        ctx.globalAlpha = 1;
        const head = hero ? GameTools.hero(ctx, { left: 0, top: 0, width: w, height: h },
          { name: participants[winner].name, color: GameTools.personColor(winner), from: { x: hero.x, ground: hero.y, size: hero.size }, zoom, ms: joyMs }) : undefined;
        ctx.restore();
        if (winner !== undefined) GameTools.countdown(ctx, 0, 0, w, h, elapsed - MOVE_MS);
        return head;
      }
    };
  }
};
