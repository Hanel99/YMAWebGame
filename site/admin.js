// 관리자 페이지
// 탭을 닫으면 지워진다. 새로고침에는 로그인이 유지되고, 사이트를 다시 열면 비밀번호를 묻는다.
const SESSION_KEY = 'draw-admin-session';

let isAdmin = false;
let busy = false;
let closingUntil = 0;   // 모집 마감을 저장하는 동안 중복 요청을 막는다.

const newId = prefix => prefix + crypto.randomUUID().slice(0, 8);
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

// 0 이상 n 미만. 나머지 연산의 치우침을 없애기 위해 범위를 넘는 값은 버린다.
function pickRandom(n) {
  const limit = Math.floor(4294967296 / n) * n;
  let value;
  do value = randomSeed(); while (value >= limit);
  return value % n;
}

// tell: 저장하지 못한 이유를 보여 줄 방법
async function save(change, tell = toast) {
  if (busy) return false;
  busy = true;
  renderControls();
  try {
    const reason = await store.mutate(change);
    if (reason) tell(reason);
    return !reason;
  } catch (error) {
    if (isDenied(error)) logout('관리자 권한이 사라졌습니다. 다시 로그인해 주세요.');
    else tell(explainError(error));
    return false;
  } finally {
    busy = false;
    renderControls();
  }
}

// ---------- 진행 ----------
async function recruit() {
  const id = newId('g');
  await save(show => Rounds.startRecruit(show, id, store.now()));
}

// ---------- 참가자 직접 추가, 삭제 ----------
Stage.makePersonButton = person => {
  const button = makeButton('×', async () => {
    if (await save(show => Rounds.removePerson(show, person.id))) toast(`${person.name}님을 참가자에서 뺐습니다.`);
  }, 'remove');
  button.setAttribute('aria-label', `${person.name} 빼기`);
  button.hidden = !Rounds.canEditPeople(view.show);
  return button;
};

async function addPerson(name) {
  // 접속 중인 사람이면 그 사람과 연결해 본인 화면에도 참가자로 표시되게 한다.
  const person = view.online.find(p => nameKey(p.name) === nameKey(name));
  const id = person?.id || newId('m');
  return save(show => Rounds.addPerson(show, id, person?.name || name));
}

// ---------- 게임 선정 ----------
const checkedGames = () => [...document.querySelectorAll('#gameList input:checked:not(:disabled)')].map(input => input.value);

// 당첨자가 여럿인 라운드에서는 여럿을 뽑을 수 있는 게임만 고를 수 있다. 체크해 둔 것은 그대로 남아, 한 명인 라운드로 가면 되살아난다.
let shownGoal = 1;
function limitGames(goal) {
  if (goal === shownGoal) return;
  shownGoal = goal;
  for (const input of $('gameList').querySelectorAll('input')) input.disabled = goal > 1 && !GAMES[input.value].isMulti;
  renderGameHint();
}

function renderGameHint() {
  const games = checkedGames();
  $('gameHint').textContent = (shownGoal > 1 ? `당첨자가 ${shownGoal}명이라 여러 명을 뽑을 수 있는 게임만 고를 수 있습니다. ` : '') + (games.length === 0 ? '게임을 하나 이상 선택해 주세요.'
    : games.length === 1 ? `${GAMES[games[0]].title} 게임으로 바로 정합니다.` : `선택한 ${games.length}개 중 하나를 룰렛으로 뽑습니다.`);
  for (const group of $('gameList').children) {
    const inputs = [...group.querySelectorAll('input:not(:disabled)')], count = inputs.filter(input => input.checked).length;
    group.querySelector('.count').textContent = `${count}/${inputs.length}`;
    group.querySelector('.all').textContent = count === inputs.length ? '전체 해제' : '전체 선택';
  }
}

// group 안의 게임을 모두 고르거나(이미 다 골랐으면 해제), isOnly면 그 묶음만 고르고 나머지는 해제한다.
function checkGroup(group, isOnly) {
  const inputs = [...group.querySelectorAll('input:not(:disabled)')], isAll = inputs.every(input => input.checked);
  if (isOnly) for (const input of $('gameList').querySelectorAll('input')) input.checked = false;
  for (const input of inputs) input.checked = isOnly || !isAll;
  renderGameHint();
  renderControls();
}

function pickGame() {
  const games = checkedGames();
  return save(show => Rounds.pickGame(show, games, store.now(), pickRandom));
}

function draw() {
  const pickMs = GamePicker.duration(view.show.game.candidates);
  return save(show => Rounds.startDraw(show, store.now(), pickMs, pickRandom));
}

function reveal() {
  const id = view.show.game?.id;
  return save(show => show.game?.id === id && show.game?.phase === 'drawing'
    ? Rounds.reveal(show, store.now(), gameDuration(show.game)) : '이미 끝난 추첨입니다.');
}

function extendReveal() {
  const id = view.show.game?.id;
  return save(show => show.game?.id === id && show.game?.phase === 'drawing' && !isSelfRevealing(show.game)
    ? Rounds.extendReveal(show, store.now(), gameDuration(show.game)) : '연장할 수 있는 추첨이 없습니다.');
}

function abort() {
  if (confirm('진행 중인 추첨을 중단할까요? 라운드는 그대로 남습니다.')) save(show => Rounds.abort(show));
}

Chat.makeButtons = message => {
  const button = makeButton('×', async () => {
    try {
      await store.removeChat(message.n);
    } catch (error) {
      toast(explainError(error));
    }
  }, 'remove');
  button.setAttribute('aria-label', `${message.name}님의 메시지 지우기`);
  return [button];
};

async function clearChat() {
  if (!confirm('채팅을 모두 지울까요? 되돌릴 수 없습니다.')) return;
  try {
    await store.clearChat();
  } catch (error) {
    toast(explainError(error));
  }
}

function cancelWinner(round) {
  if (confirm(`${round.no}라운드 ${winnerNames(round)}님의 당첨을 취소하고 다시 진행할까요?`)) save(show => Rounds.cancelWinner(show, round.id));
}

function removeRound(round) {
  const isPlaying = Rounds.isRunning(view.show) && view.show.game.roundId === round.id;
  const warning = isPlaying ? ' 진행 중인 추첨도 중단됩니다.' : round.winner ? ` ${winnerNames(round)}님의 당첨 기록도 지워집니다.` : '';
  if (confirm(`${round.no}라운드(${round.prize})를 삭제할까요?${warning}`)) save(show => Rounds.remove(show, round.id));
}

// ---------- 라운드 수정 ----------
const RoundEditor = {
  id: null,
  opened: '',      // 창을 열 때 적혀 있던 당첨자들. 그대로면 당첨자는 건드리지 않는다

  open(round) {
    const { game } = view.show, isHere = game?.roundId === round.id, names = Rounds.winnersOf(round).map(({ name }) => name);
    this.id = round.id;
    $('editTitle').textContent = `${round.no}라운드 수정`;
    $('editProvider').value = round.provider || '';
    $('editPrize').value = round.prize;
    $('editCount').value = Math.max(Rounds.countOf(round), names.length);
    $('editNames').replaceChildren(...new Set([...(isHere && game.participants || []), ...view.online].map(({ name }) => name)).values().map(name => new Option(name)));
    this.fillNames(names);
    this.opened = this.names().join('\n');
    $('editWinnerHint').textContent = isHere && game.phase !== 'revealed' ? '진행 중인 라운드입니다. 이름을 넣고 저장하면 추첨을 멈추고 그대로 당첨으로 기록합니다.'
      : isHere ? '발표 중인 라운드입니다. 당첨자를 바꾸면 발표 화면을 닫고 다음 라운드로 넘어갑니다.'
      : names.length ? '기록만 바뀌고 다시 추첨하지 않습니다. 다시 추첨하려면 당첨 취소를 누르세요.' : '이름을 넣으면 추첨하지 않고 당첨으로 기록합니다. 비워 두면 나중에 추첨합니다.';
    $('editError').textContent = '';
    $('editDialog').showModal();
  },

  names: () => [...$('editWinners').children].map(input => input.value.trim()).filter(Boolean),

  // 당첨자 수만큼 이름 칸을 만든다. 수를 줄여도 적어 둔 이름은 앞에서부터 남긴다.
  fillNames(names) {
    $('editWinners').replaceChildren(...Array.from({ length: Number($('editCount').value) }, (_, i) => {
      const input = make('input');
      input.maxLength = NAME_MAX;
      input.autocomplete = 'off';
      input.value = names[i] || '';
      input.setAttribute('list', 'editNames');
      input.setAttribute('aria-label', `당첨자 ${i + 1}`);
      input.setAttribute('aria-describedby', 'editWinnerHint');
      return input;
    }));
  },

  async submit() {
    const provider = $('editProvider').value.trim(), prize = $('editPrize').value.trim(), count = Number($('editCount').value), names = this.names();
    const tell = text => { $('editError').textContent = text; };
    tell('');
    if (!prize) return tell('경품을 입력해 주세요.');
    const winners = names.join('\n') === this.opened ? undefined
      : names.map(name => ({ id: view.online.find(p => nameKey(p.name) === nameKey(name))?.id || newId('m'), name }));
    const id = this.id;
    if (busy) return tell('다른 내용을 저장하고 있습니다. 잠시 뒤 다시 눌러 주세요.');
    if (await save(show => Rounds.edit(show, id, { provider, prize, count, winners }, store.now()), tell)) $('editDialog').close();
  },

  start() {
    $('editForm').addEventListener('submit', event => {
      event.preventDefault();
      this.submit();
    });
    $('editCount').addEventListener('change', () => this.fillNames(this.names()));
    $('editCancel').addEventListener('click', () => $('editDialog').close());
  }
};

// ---------- 라운드 순서 바꾸기 ----------
// 번호를 잡고 끈다. 끄는 줄은 그대로 두고 이웃한 줄을 반대쪽으로 옮긴다. (끄는 줄을 옮기면 터치가 끊긴다)
const RoundDrag = {
  EDGE: 60,          // 목록 위아래 끝에 가까우면 저절로 스크롤된다
  row: null,         // 끄는 동안과 저장하는 동안에는 표를 다시 그리지 않는다
  isSaving: false,

  makeHandle(round) {
    const button = make('button', 'handle', String(round.no));
    button.type = 'button';
    button.dataset.handle = round.id;
    button.title = '위아래로 끌어 순서 바꾸기';
    button.setAttribute('aria-label', `${round.no}라운드 순서 바꾸기. 위아래 화살표 키로도 옮길 수 있습니다`);
    button.addEventListener('pointerdown', event => this.begin(event, button));
    button.addEventListener('keydown', event => this.onKey(event, round.id));
    return button;
  },

  begin(event, button) {
    if (this.row || event.button !== 0 || !event.isPrimary) return;
    this.row = button.closest('tr');
    this.pointerId = event.pointerId;
    this.y = event.clientY;
    this.offset = 0;
    this.grab = event.clientY - this.row.getBoundingClientRect().top;
    this.next = this.row.nextElementSibling;
    this.row.classList.add('dragging');
    this.frame = requestAnimationFrame(() => this.step());
  },

  step() {
    const list = $('adminRoundList');
    const { top, bottom } = list.getBoundingClientRect();
    const visibleTop = Math.max(0, top), visibleBottom = Math.min(window.innerHeight, bottom);
    const edge = Math.min(this.EDGE, (visibleBottom - visibleTop) / 3);
    if (edge > 0 && this.y < visibleTop + edge && list.scrollTop > 0) list.scrollBy(0, -8);
    else if (edge > 0 && this.y > visibleBottom - edge && list.scrollTop + list.clientHeight < list.scrollHeight) list.scrollBy(0, 8);
    else if (this.y < this.EDGE) window.scrollBy(0, -8);
    else if (this.y > window.innerHeight - this.EDGE) window.scrollBy(0, 8);
    this.place();
    this.frame = requestAnimationFrame(() => this.step());
  },

  place() {
    const row = this.row, middle = el => { const box = el.getBoundingClientRect(); return box.top + box.height / 2; };
    const top = this.y - this.grab, bottom = top + row.offsetHeight;
    let other;
    while ((other = row.previousElementSibling) && top < middle(other)) row.after(other);
    while ((other = row.nextElementSibling) && bottom > middle(other)) row.before(other);
    this.offset += top - row.getBoundingClientRect().top;
    row.style.transform = `translateY(${this.offset}px)`;
  },

  async end(isDropped) {
    if (!this.row || this.isSaving) return;
    if (isDropped) this.place();
    cancelAnimationFrame(this.frame);
    const row = this.row, next = row.nextElementSibling;
    row.style.transform = '';
    row.classList.remove('dragging');
    if (isDropped && next !== this.next) {
      this.isSaving = true;
      await save(show => Rounds.move(show, row.dataset.id, next?.dataset.id || null));
      this.isSaving = false;
    }
    this.row = null;
    renderRounds();
  },

  onKey(event, id) {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step || this.row) return;
    event.preventDefault();
    const ids = Rounds.sorted(view.show).map(round => round.id), to = ids.indexOf(id) + step;
    if (to < 0 || to >= ids.length) return;
    save(show => Rounds.move(show, id, ids[step < 0 ? to : to + 1] || null));
  },

  start() {
    const isMine = event => this.row && event.pointerId === this.pointerId;
    window.addEventListener('pointermove', event => { if (isMine(event)) this.y = event.clientY; });
    window.addEventListener('pointerup', event => { if (isMine(event)) { if (!this.isSaving) this.y = event.clientY; this.end(true); } });
    window.addEventListener('pointercancel', event => { if (isMine(event)) this.end(false); });
    window.addEventListener('keydown', event => { if (event.key === 'Escape') this.end(false); });
  }
};

// 모집 시간이 끝나면 참가자를 확정한다. 관리자 페이지가 열려 있어야 동작하며, 닫혀 있었다면 다시 열 때 처리된다.
async function closeRecruitIfDue() {
  const game = view?.show.game;
  if (!isAdmin || game?.phase !== 'recruiting' || !view.connected) return;
  const now = store.now();
  if (now < game.recruitEndsAt + Rounds.RECRUIT_GRACE_MS || now < closingUntil) return;
  closingUntil = now + 3000;
  const entries = view.entries[game.id];
  const seed = randomSeed();
  try {
    const reason = await store.mutate(show => Rounds.closeRecruit(show, game.id, entries, seed));
    if (!reason) await store.clearEntries();
  } catch (error) {
    toast(explainError(error));
  }
}

// 새로 들어온 사람에게 색을 정해 준다.
let coloringUntil = 0;
async function giveColorsIfNeeded() {
  if (!isAdmin || busy || !view?.connected) return;
  const now = store.now(), ids = view.online.map(p => p.id);
  if (now < coloringUntil || ids.every(id => view.show.colors?.[id] !== undefined)) return;
  coloringUntil = now + 3000;
  try {
    await store.mutate(show => Rounds.giveColors(show, ids));
  } catch (error) {
    console.warn(error);   // 색은 없어도 진행할 수 있고, 잠시 뒤 다시 시도한다
  }
}

// 바로 공개하는 게임이거나, 관리자가 공개할 시간이 끝났으면 결과를 기록한다.
let revealInFlight = false;
let revealRetry = { id: null, at: 0 };
async function autoReveal() {
  const game = view?.show.game;
  if (!isAdmin || busy || revealInFlight || !view?.connected || game?.phase !== 'drawing') return;
  const now = store.now();
  if (game.id === revealRetry.id && now < revealRetry.at) return;
  const instant = isSelfRevealing(game), duration = gameDuration(game);
  if (instant ? Rounds.elapsed(game, now) < duration : now < Rounds.revealDeadline(game, duration)) return;
  revealInFlight = true;
  revealRetry = { id: game.id, at: now + 3000 };
  try {
    await store.mutate(show => {
      const current = show.game;
      if (current?.id !== game.id || current.phase !== 'drawing') return '이미 끝난 추첨입니다.';
      const at = store.now(), currentDuration = gameDuration(current);
      if (!instant && at < Rounds.revealDeadline(current, currentDuration)) return '공개 시간이 연장되었습니다.';
      return Rounds.reveal(show, at, currentDuration, instant);
    });
  } catch (error) {
    toast(explainError(error));
  } finally {
    revealInFlight = false;
  }
}

// ---------- 행사 기록 (최종본 보관) ----------
let archives = null;       // 아직 읽지 못했으면 null

function startArchives() {
  archives = null;
  store.watchArchives(data => {
    archives = Object.entries(data).filter(([, archive]) => archive.title)
      .map(([id, archive]) => ({ id, ...archive })).sort((a, b) => b.savedAt - a.savedAt);
    renderArchives();
  }, error => {
    archives = null;
    $('archiveHint').textContent = isDenied(error)
      ? '행사 기록을 쓸 수 없습니다. Firebase 규칙 탭에 최신 database.rules.json을 게시한 뒤 새로고침해 주세요.' : explainError(error);
  });
}

async function saveArchive(title) {
  if (!archives) { toast('행사 기록을 아직 불러오지 못했습니다.'); return false; }
  const rounds = Rounds.sorted(view.show);
  if (!rounds.length) { toast('저장할 라운드가 없습니다.'); return false; }
  if (Rounds.isRunning(view.show)) { toast('진행 중인 추첨을 먼저 끝내 주세요.'); return false; }
  if (Stage.isRevealing(view.show.game, view.show.rounds)) { toast('당첨자 공개가 끝난 뒤 저장해 주세요.'); return false; }
  const same = archives.find(archive => nameKey(archive.title) === nameKey(title));
  const empty = rounds.filter(round => !round.winner).length;
  const questions = [
    empty && `당첨자가 없는 라운드가 ${empty}개 있습니다.`,
    same && `"${same.title}" 기록을 덮어씁니다. 이전 내용은 되돌릴 수 없습니다.\n- 저장된 내용: ${winnerSummary(same.rounds || [])}\n- 지금 내용: ${winnerSummary(rounds)}`
  ].filter(Boolean);
  if (questions.length && !confirm(questions.join('\n') + '\n저장할까요?')) return false;
  try {
    await store.saveArchive(same?.id || newId('e'), Rounds.makeArchive(view.show, title, store.now()));
    toast(`"${title}" 기록을 저장했습니다.`);
    return true;
  } catch (error) {
    toast(explainError(error));
    return false;
  }
}

async function removeArchive(archive) {
  if (!confirm(`"${archive.title}" 기록을 완전히 삭제할까요? 되돌릴 수 없습니다.`)) return;
  try {
    await store.saveArchive(archive.id, null);
  } catch (error) {
    toast(explainError(error));
  }
}

function renderArchives() {
  $('archiveHint').textContent = archives.length ? '' : '행사가 끝나면 이름을 붙여 최종 결과를 저장하세요. 라운드를 지워도 여기에 남습니다.';
  $('archiveList').replaceChildren(...archives.map(archive => {
    const rounds = archive.rounds || [];
    const body = make('tbody', '', ...rounds.map(round => make('tr', '',
      make('td', 'no', String(round.no)), make('td', '', round.provider || '-'), make('td', '', prizeLabel(round)), makeWinnerCell(round))));
    const head = make('thead', '', make('tr', '', ...['번호', '제공자', '경품', '당첨자'].map(text => make('th', '', text))));
    return make('details', 'archive',
      make('summary', '', make('b', '', archive.title), make('small', '', `${winnerSummary(rounds)}, ${formatDate(archive.savedAt)} 저장`)),
      make('div', 'table-scroll', make('table', '', head, body)),
      make('div', 'actions',
        makeButton('지금 내용으로 덮어쓰기', () => saveArchive(archive.title), 'small'),
        makeButton('기록 삭제', () => removeArchive(archive), 'small')));
  }));
}

// ---------- 화면 ----------
function render() {
  if (!isAdmin || !myName) return;
  Stage.render();
  $('onlineArea').hidden = view.show.game?.phase === 'recruiting';
  $('ceremonySpeed').value = String(Rounds.ceremonySpeedOf(view.show));
  renderControls();
  renderRounds();
  WinnerTabs.renderPeople();
  const joined = new Set((view.show.game?.participants || []).map(p => p.id));
  $('onlineNames').replaceChildren(...view.online.filter(p => !joined.has(p.id)).map(p => new Option(p.name)));
}

function renderControls() {
  const { show, connected } = view;
  const game = show.game;
  const phase = game?.phase || 'idle';
  const locked = busy || !connected;
  const canEdit = Rounds.canEditPeople(show);
  const hasPeople = canEdit && game.participants.length > 0;
  const isPicking = phase === 'picked' && !Stage.isPickFinished(game);
  const current = show.rounds[show.currentId];
  limitGames(Rounds.countOf(show.rounds[game?.roundId]));

  const isGiftClosed = phase === 'idle' && !Rounds.isOpened(show, show.currentId), isOpening = Stage.isGiftOpening(show);
  const step = { idle: isGiftClosed || isOpening ? 1 : 2, recruiting: 2, ready: hasPeople ? 3 : 2, picked: isPicking ? 3 : 4, drawing: 5, revealed: 5 }[phase];
  [...$('steps').children].forEach((li, i) => li.setAttribute('aria-current', i + 1 === step ? 'step' : 'false'));

  $('openGift').hidden = !isGiftClosed;
  $('openGift').disabled = locked || !current;
  $('recruit').hidden = !((phase === 'idle' && !isGiftClosed) || canEdit);
  $('recruit').textContent = canEdit ? '다시 모집' : '참가자 모집';
  $('recruit').className = hasPeople ? '' : 'primary';
  $('recruit').disabled = locked || isPicking || isOpening || !current || Boolean(current.winner);
  $('gameArea').hidden = $('pickGame').hidden = !hasPeople;
  $('pickGame').textContent = phase === 'picked' ? '게임 다시 고르기' : '게임 선정';
  $('pickGame').className = phase === 'picked' ? '' : 'primary';
  $('pickGame').disabled = locked || isPicking || checkedGames().length === 0;
  $('draw').hidden = !(phase === 'picked' && hasPeople);
  $('draw').disabled = locked || isPicking;
  $('addPersonForm').hidden = !canEdit;
  $('addPersonForm').querySelector('button').disabled = locked;
  const duration = phase === 'drawing' ? gameDuration(game) : 0, now = store.now();
  const isFinished = phase === 'drawing' && Rounds.elapsed(game, now) >= duration;
  const showReveal = isFinished && !isSelfRevealing(game);
  const revealCall = $('revealCall');
  if (showReveal) {
    const left = Math.max(0, Math.min(Rounds.REVEAL_WAIT_MS, Rounds.revealDeadline(game, duration) - now));
    $('reveal').style.setProperty('--reveal-fill', left / Rounds.REVEAL_WAIT_MS * 100 + '%');
    const seconds = `${Math.ceil(left / 1000)}초`;
    if ($('revealSeconds').textContent !== seconds) $('revealSeconds').textContent = seconds;
    $('reveal').disabled = locked;
    $('extendReveal').disabled = locked || left === 0;
    if (revealCall.hidden && connected && left > 0) Sfx.play('call');
  }
  revealCall.hidden = !showReveal;
  const isComplete = Rounds.isComplete(show);
  $('showCeremony').hidden = !isComplete;
  $('showCeremony').disabled = locked;
  $('ceremonySpeed').disabled = locked || !show.ceremonyAt;
  $('next').hidden = phase !== 'revealed' || isComplete;
  $('next').disabled = locked || Stage.isRevealing(game, show.rounds);
  $('abort').hidden = !Rounds.isRunning(show);
  $('abort').disabled = locked;
  $('clearSpeech').hidden = !Speech.texts().length;
  $('clearSpeech').disabled = locked;
  if (!busy) $('xmas').checked = Boolean(show.isXmas);
  $('xmas').disabled = locked;
  // 게임을 고른 뒤부터 추첨이 끝날 때까지 바꿀 수 있다.
  $('speedArea').hidden = !(phase === 'drawing' ? !isFinished : phase === 'picked' && hasPeople);
  for (const button of $('speeds').children) {
    button.setAttribute('aria-pressed', Number(button.value) === Rounds.speedOf(show));
    button.disabled = locked;
  }
}

function renderRounds() {
  if (RoundDrag.row) return;
  const { show } = view;
  const focused = document.activeElement?.dataset.handle;
  const rounds = Rounds.sorted(show);
  $('noRounds').hidden = rounds.length > 0;
  $('orderHint').hidden = rounds.length < 2;
  $('winnerCount').textContent = rounds.length ? winnerSummary(rounds) : '';
  $('roundRows').replaceChildren(...rounds.map(round => {
    const isCurrent = round.id === show.currentId;
    const actions = make('div', 'row-actions');
    if (round.winner) actions.append(makeButton('당첨 취소', () => cancelWinner(round)));
    else if (!isCurrent) {
      const button = makeButton('진행하기', () => save(s => Rounds.select(s, round.id)));
      button.disabled = Rounds.isRunning(show);
      actions.append(button);
    }
    actions.append(makeButton('수정', () => RoundEditor.open(round)), makeButton('삭제', () => removeRound(round)));
    const row = make('tr', isCurrent ? 'current' : '',
      make('td', 'no', RoundDrag.makeHandle(round)), make('td', '', round.provider || '-'), make('td', '', prizeLabel(round)), makeWinnerCell(round), make('td', '', actions));
    row.dataset.id = round.id;
    return row;
  }));
  if (focused) $('roundRows').querySelector(`[data-handle="${focused}"]`)?.focus();
  if (document.activeElement !== $('newNo')) $('newNo').value = (rounds[rounds.length - 1]?.no || 0) + 1;
}

// ---------- 시작 ----------
async function enter(name) {
  const reason = await enterAs(name, true);
  if (reason) return reason;
  isAdmin = true;
  sessionStorage.setItem(SESSION_KEY, '1');
  store.watchAdmin(() => logout('관리자 권한이 사라졌습니다. 다시 로그인해 주세요.'));
  $('gate').hidden = true;
  $('content').hidden = $('logout').hidden = false;
  startArchives();
  render();
  return '';
}

async function logout(message = '') {
  if (!isAdmin) return;
  isAdmin = false;
  myName = '';
  sessionStorage.removeItem(SESSION_KEY);
  $('pin').value = '';
  $('gateError').textContent = message;
  $('gate').hidden = false;
  $('content').hidden = $('logout').hidden = true;
  Ceremony.close();
  try {
    await store.logout();
  } catch (error) {
    toast(explainError(error));
  }
}

$('logout').addEventListener('click', () => {
  if (!Rounds.isRunning(view.show) || confirm('진행 중인 추첨이 있습니다. 로그아웃할까요? 추첨은 그대로 남고, 다시 로그인하면 이어서 진행할 수 있습니다.')) logout();
});

$('gateForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!view) return;
  $('gateError').textContent = '';
  try {
    if (!await store.loginAdmin($('pin').value)) {
      $('gateError').textContent = '비밀번호가 맞지 않습니다. 처음이라면 Firebase 데이터에 secret/adminPin을 만들고 최신 규칙을 게시했는지 확인해 주세요.';
      return;
    }
    $('gateError').textContent = await enter($('name').value.trim());
  } catch (error) {
    $('gateError').textContent = explainError(error);
  }
});

const narrowAdmin = window.matchMedia('(max-width: 899px)');
let isAdminChatSelected = true;
function showAdminSidebar() {
  $('adminChatTab').setAttribute('aria-pressed', isAdminChatSelected);
  $('adminManageTab').setAttribute('aria-pressed', !isAdminChatSelected);
  $('adminChat').hidden = narrowAdmin.matches && !isAdminChatSelected;
  $('adminManagement').hidden = narrowAdmin.matches && isAdminChatSelected;
}
$('adminChatTab').addEventListener('click', () => {
  isAdminChatSelected = true;
  showAdminSidebar();
});
$('adminManageTab').addEventListener('click', () => {
  isAdminChatSelected = false;
  showAdminSidebar();
});
narrowAdmin.addEventListener('change', showAdminSidebar);
showAdminSidebar();

function showAdminArchive(isArchive) {
  $('adminRoundsTab').setAttribute('aria-pressed', !isArchive);
  $('adminArchiveTab').setAttribute('aria-pressed', isArchive);
  $('adminRounds').hidden = isArchive;
  $('adminArchive').hidden = !isArchive;
}
$('adminRoundsTab').addEventListener('click', () => showAdminArchive(false));
$('adminArchiveTab').addEventListener('click', () => showAdminArchive(true));

$('roundForm').addEventListener('submit', async event => {
  event.preventDefault();
  const no = Number($('newNo').value), provider = $('newProvider').value.trim(), prize = $('newPrize').value.trim(), count = Number($('newCount').value);
  if (!Number.isInteger(no) || no < 1 || !prize) { toast('라운드 번호와 경품을 입력해 주세요.'); return; }
  const id = newId('r');
  if (!await save(show => Rounds.add(show, id, no, provider, prize, count))) return;
  $('newProvider').value = $('newPrize').value = '';
  $('newCount').value = 1;
  $('newProvider').focus();
  renderRounds();
});

$('archiveForm').addEventListener('submit', async event => {
  event.preventDefault();
  const title = $('archiveTitle').value.trim();
  if (title && await saveArchive(title)) $('archiveTitle').value = '';
});

$('openGift').addEventListener('click', () => save(show => Rounds.openGift(show, store.now())));
$('recruit').addEventListener('click', recruit);
$('draw').addEventListener('click', draw);
$('reveal').addEventListener('click', reveal);
$('extendReveal').addEventListener('click', extendReveal);
$('showCeremony').addEventListener('click', () => save(show => {
  if (Stage.isRevealing(show.game, show.rounds)) return '마지막 당첨자 공개가 끝난 뒤 시상식을 시작할 수 있습니다.';
  $('ceremonySpeedError').hidden = true;
  return Rounds.showCeremony(show, store.now());
}));
$('ceremonySpeed').replaceChildren(...Rounds.CEREMONY_SPEEDS.map(speed => new Option(speed ? `${speed}배` : '일시정지', String(speed))));
$('ceremonySpeed').addEventListener('change', async event => {
  const select = event.currentTarget, at = view.show.ceremonyAt, speed = Number(select.value);
  const error = $('ceremonySpeedError');
  error.hidden = true;
  const saved = await save(show => Rounds.setCeremonySpeed(show, at, speed), reason => {
    error.textContent = reason;
    error.hidden = false;
  });
  if (!saved) select.value = String(Rounds.ceremonySpeedOf(view.show));
});
$('next').addEventListener('click', async () => {
  if (await save(show => Rounds.next(show))) store.clearReactions().catch(error => console.warn(error));   // 남아 있어도 다시 보이지는 않는다
});
$('abort').addEventListener('click', abort);
$('gameList').append(...gameGroups().map(([label, games]) => {
  const group = make('div', 'game-group');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  const only = makeButton('이것만 선택', () => checkGroup(group, true), 'link');
  const all = makeButton('', () => checkGroup(group, false), 'link all');
  group.append(make('p', 'game-group-title', make('strong', '', label), make('span', 'count'), only, all), make('div', 'game-list', ...games.map(([id, game]) => {
    const input = make('input');
    input.type = 'checkbox';
    input.value = id;
    input.checked = true;
    return make('label', '', input, game.title, ...(game.isMulti ? [make('small', 'multi', `${Rounds.MAX_WINNERS}명까지`)] : []));
  })));
  return group;
}));
$('gameList').addEventListener('change', () => { renderGameHint(); renderControls(); });
$('xmas').addEventListener('change', () => { const isOn = $('xmas').checked; save(show => Rounds.setXmas(show, isOn)); });
$('speeds').append(...Rounds.SPEEDS.map(speed => {
  const button = makeButton(`${speed}배`, () => save(show => Rounds.setSpeed(show, speed, store.now())));
  button.value = speed;
  return button;
}));
$('pickGame').addEventListener('click', pickGame);
$('addPersonForm').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('personName').value.trim();
  if (name && await addPerson(name)) $('personName').value = '';
});
renderGameHint();

for (const id of ['newCount', 'editCount']) $(id).replaceChildren(...Array.from({ length: Rounds.MAX_WINNERS }, (_, i) => new Option(`${i + 1}명`, i + 1)));
boot(async () => {
  $('name').value = savedName() || '관리자';
  if (!sessionStorage.getItem(SESSION_KEY) || !await store.isAdmin() || await enter($('name').value)) $('gate').hidden = false;
}, render);
WinnerTabs.start();
Ceremony.start();
RoundEditor.start();
RoundDrag.start();
Stage.start();
EntryPopup.start();
Chat.start();
Speech.start();
Sfx.start();
Reactions.start(index => Reactions.send(index));
$('clearChat').addEventListener('click', clearChat);
$('clearSpeech').addEventListener('click', async () => {
  const messages = Speech.texts().flatMap(({ uid, text }) => Chat.findSpeech(uid, text));
  if (!await save(show => { if (show.game) { delete show.game.speech; delete show.game.speeches; } })) return;
  try {
    await Promise.all(messages.map(message => store.removeChat(message.n)));
  } catch (error) {
    toast(explainError(error));
  }
});
setInterval(() => {
  closeRecruitIfDue();
  autoReveal();
  giveColorsIfNeeded();
  if (isAdmin && view && (['picked', 'drawing'].includes(view.show.game?.phase) || Stage.giftRound(view.show)?.openedAt)) renderControls();
}, 200);
