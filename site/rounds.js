// 라운드와 추첨 진행 규칙. 화면이나 Firebase를 모르는 순수 계산만 둔다.
// show = { rounds: { id: { no, provider, prize, count, openedAt, winner } }, currentId, game, speed, colors, ceremonyAt, ceremonySpeed }
// count: 뽑는 사람 수(없으면 1). winner = { id, name, total, at, more }: 여럿이면 첫 당첨자 말고 나머지는 more([{ id, name }])에 있다. winnersOf로 읽는다.
// openedAt: 선물을 공개한 시각. 공개해야 참가자를 모집할 수 있다. 공개 전에는 관전 화면에 경품이 글자 수만큼의 ?로 나온다. isOpened로 읽는다.
// 진행 단계(game.phase): 없음 → recruiting(모집) → ready(참가자 확정) → picked(게임 선정) → drawing(추첨) → revealed(발표)
// game.speech: 첫 당첨자의 한마디, game.speeches: { 사람ID: 나머지 당첨자의 한마디 }. 발표한 동안만 있고, 다음으로 넘어가면 game과 함께 사라진다.
//
// 바꾸는 함수는 show를 직접 고치고, 할 수 없으면 이유(문자열)를 돌려준다.
const nameKey = name => name.normalize('NFKC').trim().toLowerCase();

const Rounds = {
  RECRUIT_MS: 10000,
  // 마감 직전에 누른 응답이 도착할 시간을 준 뒤 참가자를 확정한다.
  RECRUIT_GRACE_MS: 1000,

  sorted(show) {
    return Object.entries(show.rounds)
      .map(([id, round]) => ({ id, ...round }))
      .sort((a, b) => a.no - b.no);
  },

  isRunning(show) {
    return Boolean(show.game) && show.game.phase !== 'revealed';
  },

  isComplete(show) {
    const rounds = Object.values(show.rounds);
    return !this.isRunning(show) && rounds.length > 0 && rounds.every(round => round.winner);
  },

  showCeremony(show, now) {
    if (!this.isComplete(show)) return '모든 라운드의 당첨자가 확정된 뒤에 공개할 수 있습니다.';
    show.game = null;
    show.currentId = null;
    show.ceremonyAt = now;
    show.ceremonySpeed = 1;
  },

  CEREMONY_SPEEDS: [0, 0.5, 1, 1.5, 2, 3],
  ceremonySpeedOf(show) { return this.CEREMONY_SPEEDS.includes(show.ceremonySpeed) ? show.ceremonySpeed : 1; },

  setCeremonySpeed(show, at, speed) {
    if (!at || show.ceremonyAt !== at || !this.isComplete(show)) return '진행 중인 시상식이 없습니다.';
    if (!this.CEREMONY_SPEEDS.includes(speed)) return '선택할 수 없는 크레딧 속도입니다.';
    show.ceremonySpeed = speed;
  },

  MAX_WINNERS: 5,
  countOf: round => round?.count || 1,
  winnersOf: round => round?.winner ? [round.winner, ...(round.winner.more || [])] : [],

  // 아직 당첨자가 없는 라운드 중 번호가 가장 빠른 것
  nextId(show) {
    return this.sorted(show).find(round => !round.winner)?.id ?? null;
  },

  // 사람별 당첨 내역. 직접 추가한 참가자는 매번 ID가 달라지므로 닉네임으로 묶는다.
  winnersByPerson(show) {
    const people = new Map();
    for (const round of this.sorted(show)) {
      for (const { name } of this.winnersOf(round)) {
        const key = nameKey(name);
        if (!people.has(key)) people.set(key, { name, rounds: [] });
        people.get(key).rounds.push(round);
      }
    }
    return [...people.values()].sort((a, b) => b.rounds.length - a.rounds.length || a.name.localeCompare(b.name, 'ko'));
  },

  // 행사가 끝난 뒤 이름을 붙여 보관하는 최종본
  makeArchive(show, title, now) {
    return {
      title, savedAt: now,
      rounds: this.sorted(show).map(({ no, provider, prize, count, winner }) => ({
        no, provider: provider || '', prize, count: count || 1, winner: winner ? { name: winner.name, total: winner.total, at: winner.at, more: winner.more?.map(({ name }) => ({ name })) || null } : null
      }))
    };
  },

  add(show, id, no, provider, prize, count = 1) {
    if (this.sorted(show).some(round => round.no === no)) return `${no}라운드가 이미 있습니다.`;
    delete show.ceremonyAt;
    show.rounds[id] = { no, provider, prize, count };
    if (!show.rounds[show.currentId]) show.currentId = id;
  },

  // winners: [{ id, name }]. 추첨하지 않고 당첨자를 직접 정한다. 넘기지 않으면 당첨자는 그대로 둔다.
  // 그 라운드를 진행하거나 발표하던 중이면, 장면과 기록이 달라지지 않게 장면을 닫는다.
  edit(show, id, { provider, prize, count, winners }, now) {
    const round = show.rounds[id];
    if (round && (round.provider !== provider || round.prize !== prize)) delete round.openedAt;
    if (!round) return '이미 삭제된 라운드입니다.';
    if (winners) {
      if (!winners.length) return '당첨자를 비우려면 당첨 취소를 눌러 주세요.';
      if (winners.length > count) return `당첨자 수(${count}명)보다 많이 적었습니다.`;
      if (new Set(winners.map(({ name }) => nameKey(name))).size < winners.length) return '같은 이름을 두 번 적었습니다.';
      const before = this.winnersOf(round), [first, ...more] = winners.map(one => before.find(({ name }) => name === one.name) || one).map(({ id, name }) => ({ id, name }));
      round.winner = { ...first, total: round.winner?.total ?? winners.length, at: round.winner?.at ?? now, ...(more.length ? { more } : {}) };
      if (show.game?.roundId === id) show.game = null;
      if (!show.game && show.currentId === id) show.currentId = this.nextId(show);
    } else if (count !== this.countOf(round) && show.game?.roundId === id && ['picked', 'drawing'].includes(show.game.phase)) {
      return '게임을 고른 뒤에는 당첨자 수를 바꿀 수 없습니다. 중단한 뒤 바꿔 주세요.';
    }
    Object.assign(round, { provider, prize, count });
  },

  // id 라운드를 beforeId 라운드 앞으로(null이면 맨 뒤로) 옮긴다. 쓰던 번호들은 그대로 두고 새 순서대로 다시 나눠 준다.
  move(show, id, beforeId) {
    const before = this.sorted(show), numbers = before.map(round => round.no);
    if (!show.rounds[id] || (beforeId && !show.rounds[beforeId])) return '그사이 라운드가 삭제되었습니다. 다시 옮겨 주세요.';
    if (id === beforeId) return;
    const wasNext = show.currentId === this.nextId(show);
    const ids = before.map(round => round.id).filter(other => other !== id);
    ids.splice(beforeId ? ids.indexOf(beforeId) : ids.length, 0, id);
    ids.forEach((other, i) => {
      const round = show.rounds[other], no = numbers[i];
      if (round.no !== no) delete round.openedAt;
      round.no = no;
    });
    // 아직 시작하지 않았으면 새 순서의 첫 라운드부터 진행한다. 진행하기로 따로 고른 라운드는 그대로 둔다.
    if (!show.game && wasNext) show.currentId = this.nextId(show);
  },

  remove(show, id) {
    if (!show.rounds[id]) return '이미 삭제된 라운드입니다.';
    delete show.rounds[id];
    if (!Object.keys(show.rounds).length) delete show.ceremonyAt;
    if (show.game?.roundId === id) show.game = null;
    if (show.currentId === id) show.currentId = this.nextId(show);
  },

  select(show, id) {
    if (this.isRunning(show)) return '진행 중인 추첨을 먼저 끝내 주세요.';
    if (!show.rounds[id]) return '삭제된 라운드입니다.';
    if (show.rounds[id].winner) return '이미 당첨자가 있는 라운드입니다.';
    show.currentId = id;
    delete show.rounds[id].openedAt;
    show.game = null;
  },

  // 이미 진행 중이거나 당첨자가 있는 라운드는 경품이 알려진 것으로 본다.
  isOpened: (show, id) => Boolean(show.rounds[id]?.openedAt || show.rounds[id]?.winner || (id && show.game?.roundId === id)),

  openGift(show, now) {
    if (this.isRunning(show)) return '진행 중인 추첨을 먼저 끝내 주세요.';
    if (!show.rounds[show.currentId]) return '진행할 라운드를 먼저 등록해 주세요.';
    if (this.isOpened(show, show.currentId)) return '이미 공개한 선물입니다.';
    show.rounds[show.currentId].openedAt = now;
  },

  startRecruit(show, gameId, now) {
    if (show.game && !['ready', 'picked', 'revealed'].includes(show.game.phase)) return '이미 진행 중입니다.';
    const round = show.rounds[show.currentId];
    if (!round) return '진행할 라운드를 먼저 등록해 주세요.';
    if (round.winner) return '이미 당첨자가 있는 라운드입니다.';
    if (!this.isOpened(show, show.currentId)) return '선물을 먼저 공개해 주세요.';
    show.game = { id: gameId, roundId: show.currentId, phase: 'recruiting', recruitEndsAt: now + this.RECRUIT_MS };
  },

  // ---------- 사람마다 정해 둔 색 ----------
  // show.colors = { 사람ID: 번호 }. 접속한 사람에게 아무도 쓰지 않는 가장 작은 번호를 주고 계속 쓴다. 번호가 작을수록 서로 다른 색이 된다.
  MAX_COLORS: 40,

  colorFor(show, id) {
    const people = show.game?.participants || [], known = show.colors?.[id] ?? people.find(p => p.id === id)?.color;
    if (known !== undefined) return known;
    const used = new Set([...Object.values(show.colors || {}), ...people.map(p => p.color)]);
    let number = 0;
    while (used.has(number)) number++;
    return number;
  },

  // ids: 접속한 사람들. 번호가 많이 쌓이면 나간 사람 것부터 비운다.
  giveColors(show, ids) {
    if (ids.every(id => show.colors?.[id] !== undefined)) return '이미 모두 색이 있습니다.';
    show.colors = show.colors || {};
    if (Object.keys(show.colors).length >= this.MAX_COLORS) {
      const stay = new Set([...ids, ...(show.game?.participants || []).map(p => p.id)]);
      for (const id of Object.keys(show.colors)) if (!stay.has(id)) delete show.colors[id];
    }
    for (const id of ids) show.colors[id] = this.colorFor(show, id);
  },

  // entries: { 사람ID: { name, at } }
  closeRecruit(show, gameId, entries, seed) {
    if (show.game?.id !== gameId || show.game.phase !== 'recruiting') return '이미 마감되었습니다.';
    show.game.participants = Object.entries(entries || {})
      .sort(([idA, a], [idB, b]) => a.at - b.at || (idA < idB ? -1 : 1))
      .map(([id, entry]) => ({ id, name: entry.name }));
    this.giveColors(show, show.game.participants.map(p => p.id));
    for (const person of show.game.participants) person.color = show.colors[person.id];
    show.game.seed = seed;
    show.game.phase = 'ready';
  },

  // 추첨을 시작하기 전까지는 관리자가 참가자를 더하고 뺄 수 있다.
  canEditPeople: show => ['ready', 'picked'].includes(show.game?.phase),

  addPerson(show, id, name) {
    if (!this.canEditPeople(show)) return '지금은 참가자를 바꿀 수 없습니다.';
    const people = show.game.participants;
    if (people.some(p => p.id === id || nameKey(p.name) === nameKey(name))) return `${name}님은 이미 참가자입니다.`;
    people.push({ id, name, color: this.colorFor(show, id) });
  },

  removePerson(show, id) {
    if (!this.canEditPeople(show)) return '지금은 참가자를 바꿀 수 없습니다.';
    const index = show.game.participants.findIndex(p => p.id === id);
    if (index < 0) return '이미 빠진 참가자입니다.';
    show.game.participants.splice(index, 1);
  },

  // candidates: 게임 종류 목록. 하나면 그 게임으로 정하고, 여럿이면 그중에서 뽑는다.
  // pick(n): 0 이상 n 미만의 무작위 정수
  pickGame(show, candidates, now, pick) {
    if (!this.canEditPeople(show)) return '참가자가 확정된 뒤 게임을 고를 수 있습니다.';
    if (!show.game.participants.length) return '참가자가 없습니다. 추가하거나 다시 모집해 주세요.';
    if (!candidates.length) return '게임을 하나 이상 선택해 주세요.';
    show.game.winnerCount = this.countOf(show.rounds[show.game.roundId]);
    show.game.candidates = candidates;
    show.game.type = candidates[pick(candidates.length)];
    show.game.pickedAt = now;
    show.game.phase = 'picked';
  },

  // pickMs: 게임 선정 연출 시간
  startDraw(show, now, pickMs, pick) {
    const game = show.game;
    if (game?.phase !== 'picked') return '게임을 고른 뒤 시작할 수 있습니다.';
    if (now < game.pickedAt + pickMs) return '게임 선정이 끝난 뒤 시작할 수 있습니다.';
    if (!game.participants.length) return '참가자가 없습니다. 추가하거나 다시 모집해 주세요.';
    // 남은 사람 가운데 한 명씩 고르게 뽑는다. 참가자가 뽑을 수보다 적으면 모두 당첨이다.
    const left = game.participants.map((_, i) => i), winners = [];
    while (left.length && winners.length < (game.winnerCount || 1)) winners.push(left.splice(pick(left.length), 1)[0]);
    game.winner = winners[0];
    if (winners.length > 1) game.more = winners.slice(1);
    game.startedAt = now;
    game.clock = { at: now, elapsed: 0, before: 0, speed: this.speedOf(show) };
    game.phase = 'drawing';
  },

  // ---------- 배속 ----------
  SPEEDS: [0.25, 0.5, 1, 2, 4, 8],
  // 바뀐 배속이 모든 화면에 도착한 뒤 함께 적용되도록 조금 늦춘다. 안 그러면 장면이 튀거나 뒤로 간다.
  SPEED_DELAY_MS: 500,

  speedOf: show => show.speed || 1,

  // 배속을 반영한, 게임 장면에서 지난 시간. clock.at에 장면은 elapsed에 있고, 그 전에는 before배로, 그 뒤로는 speed배로 흐른다.
  elapsed(game, now) {
    const { at, elapsed, before, speed } = game.clock || { at: game.startedAt, elapsed: 0, before: 0, speed: 1 };
    return Math.max(0, elapsed + (now - at) * (now < at ? before : speed));
  },

  // 배속을 반영해, 게임 장면이 끝나는(끝난) 시각
  finishAt(game, durationMs) {
    const { at, elapsed, before, speed } = game.clock || { at: game.startedAt, elapsed: 0, before: 0, speed: 1 };
    return elapsed > durationMs && before > 0 ? at - (elapsed - durationMs) / before : at + (durationMs - elapsed) / speed;
  },

  // 다음 게임에도 이어진다. 추첨 중이면 그 자리에서 속도만 바뀐다.
  setSpeed(show, speed, now) {
    if (!this.SPEEDS.includes(speed)) return '쓸 수 없는 배속입니다.';
    const game = show.game;
    if (game?.phase === 'drawing') {
      const at = now + this.SPEED_DELAY_MS;
      game.clock = { at, elapsed: this.elapsed(game, at), before: this.speedOf(show), speed };
    }
    show.speed = speed;
  },

  // 기본 게임을 크리스마스 분위기로 보여 줄지. 모든 화면에 함께 적용되고 다음 게임에도 이어진다.
  setXmas(show, isOn) { show.isXmas = isOn; },

  REVEAL_WAIT_MS: 10000,

  revealDeadline(game, durationMs) {
    return game.revealDueAt ?? Math.ceil(this.finishAt(game, durationMs)) + this.REVEAL_WAIT_MS;
  },

  extendReveal(show, now, durationMs) {
    const game = show.game;
    if (game?.phase !== 'drawing' || this.elapsed(game, now) < durationMs) return '결과 공개를 기다리는 중에만 연장할 수 있습니다.';
    if (now >= this.revealDeadline(game, durationMs)) return '자동 공개 시간이 지났습니다.';
    game.revealDueAt = now + this.REVEAL_WAIT_MS;
  },

  // isAuto: 끝나는 순간 바로 공개하는 게임. 공개한 시각을 끝난 시각으로 적어, 모든 화면의 연출이 끊기지 않고 이어지게 한다.
  reveal(show, now, durationMs, isAuto = false) {
    const game = show.game;
    if (game?.phase !== 'drawing') return '추첨 중이 아닙니다.';
    if (this.elapsed(game, now) < durationMs) return '추첨이 끝난 뒤 공개할 수 있습니다.';
    const [person, ...more] = [game.winner, ...(game.more || [])].map(i => game.participants[i]);
    show.rounds[game.roundId].winner = {
      id: person.id, name: person.name, total: game.participants.length,
      at: isAuto ? Math.round(this.finishAt(game, durationMs)) : now,
      ...(more.length ? { more: more.map(({ id, name }) => ({ id, name })) } : {})
    };
    delete game.revealDueAt;
    game.phase = 'revealed';
  },

  abort(show) {
    if (!this.isRunning(show)) return '진행 중인 추첨이 없습니다.';
    show.game = null;
  },

  next(show) {
    if (this.isRunning(show)) return '진행 중인 추첨을 먼저 끝내 주세요.';
    show.game = null;
    show.currentId = this.nextId(show);
  },

  // 당첨을 취소하고 그 라운드를 다시 진행할 수 있게 한다.
  cancelWinner(show, id) {
    if (!show.rounds[id]?.winner) return '취소할 당첨자가 없습니다.';
    delete show.ceremonyAt;
    delete show.rounds[id].winner;
    delete show.rounds[id].openedAt;
    if (this.isRunning(show)) return;
    show.game = null;
    show.currentId = id;
  }
};
