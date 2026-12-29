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

async function save(change) {
  if (busy) return false;
  busy = true;
  renderControls();
  try {
    const reason = await store.mutate(change);
    if (reason) toast(reason);
    return !reason;
  } catch (error) {
    if (isDenied(error)) logout('관리자 권한이 사라졌습니다. 다시 로그인해 주세요.');
    else toast(explainError(error));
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
const checkedGames = () => [...document.querySelectorAll('#gameList input:checked')].map(input => input.value);

function renderGameHint() {
  const games = checkedGames();
  $('gameHint').textContent = games.length === 0 ? '게임을 하나 이상 선택해 주세요.'
    : games.length === 1 ? `${GAMES[games[0]].title} 게임으로 바로 정합니다.` : `선택한 ${games.length}개 중 하나를 룰렛으로 뽑습니다.`;
  $('allGames').textContent = games.length === Object.keys(GAMES).length ? '전체 해제' : '전체 선택';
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
  const duration = GAMES[view.show.game.type].durationMs;
  return save(show => Rounds.reveal(show, store.now(), duration));
}

function abort() {
  if (confirm('진행 중인 추첨을 중단할까요? 라운드는 그대로 남습니다.')) save(show => Rounds.abort(show));
}

function cancelWinner(round) {
  if (confirm(`${round.no}라운드 ${round.winner.name}님의 당첨을 취소하고 다시 진행할까요?`)) save(show => Rounds.cancelWinner(show, round.id));
}

function removeRound(round) {
  const isPlaying = Rounds.isRunning(view.show) && view.show.game.roundId === round.id;
  const warning = isPlaying ? ' 진행 중인 추첨도 중단됩니다.' : round.winner ? ` ${round.winner.name}님의 당첨 기록도 지워집니다.` : '';
  if (confirm(`${round.no}라운드(${round.prize})를 삭제할까요?${warning}`)) save(show => Rounds.remove(show, round.id));
}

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

// ---------- 화면 ----------
function render() {
  if (!isAdmin || !myName) return;
  Stage.render();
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

  const step = { idle: 1, recruiting: 1, ready: hasPeople ? 2 : 1, picked: isPicking ? 2 : 3, drawing: 4, revealed: 4 }[phase];
  [...$('steps').children].forEach((li, i) => li.setAttribute('aria-current', i + 1 === step ? 'step' : 'false'));

  $('recruit').hidden = !(phase === 'idle' || canEdit);
  $('recruit').textContent = canEdit ? '다시 모집' : '참가자 모집';
  $('recruit').className = hasPeople ? '' : 'primary';
  $('recruit').disabled = locked || isPicking || !current || Boolean(current.winner);
  $('gameArea').hidden = $('pickGame').hidden = !hasPeople;
  $('pickGame').textContent = phase === 'picked' ? '게임 다시 고르기' : '게임 선정';
  $('pickGame').className = phase === 'picked' ? '' : 'primary';
  $('pickGame').disabled = locked || isPicking || checkedGames().length === 0;
  $('draw').hidden = !(phase === 'picked' && hasPeople);
  $('draw').disabled = locked || isPicking;
  $('addPersonForm').hidden = !canEdit;
  $('addPersonForm').querySelector('button').disabled = locked;
  $('reveal').hidden = phase !== 'drawing';
  $('reveal').disabled = locked || phase !== 'drawing' || !Stage.isFinished(game);
  $('next').hidden = phase !== 'revealed';
  $('next').disabled = locked;
  $('abort').hidden = !Rounds.isRunning(show);
  $('abort').disabled = locked;
}

function renderRounds() {
  const { show } = view;
  const rounds = Rounds.sorted(show);
  $('noRounds').hidden = rounds.length > 0;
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
    actions.append(makeButton('삭제', () => removeRound(round)));
    return make('tr', isCurrent ? 'current' : '',
      make('td', 'no', String(round.no)), make('td', '', round.provider || '-'), make('td', '', round.prize), makeWinnerCell(round), make('td', '', actions));
  }));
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

$('roundForm').addEventListener('submit', async event => {
  event.preventDefault();
  const no = Number($('newNo').value), provider = $('newProvider').value.trim(), prize = $('newPrize').value.trim();
  if (!Number.isInteger(no) || no < 1 || !prize) { toast('라운드 번호와 경품을 입력해 주세요.'); return; }
  const id = newId('r');
  if (!await save(show => Rounds.add(show, id, no, provider, prize))) return;
  $('newProvider').value = $('newPrize').value = '';
  $('newProvider').focus();
  renderRounds();
});

$('recruit').addEventListener('click', recruit);
$('draw').addEventListener('click', draw);
$('reveal').addEventListener('click', reveal);
$('next').addEventListener('click', () => save(show => Rounds.next(show)));
$('abort').addEventListener('click', abort);
$('gameList').append(...Object.entries(GAMES).map(([id, game]) => {
  const input = make('input');
  input.type = 'checkbox';
  input.value = id;
  input.checked = true;
  return make('label', '', input, game.title);
}));
$('gameList').addEventListener('change', () => { renderGameHint(); renderControls(); });
$('allGames').addEventListener('click', () => {
  const inputs = [...document.querySelectorAll('#gameList input')];
  const isAll = inputs.every(input => input.checked);
  for (const input of inputs) input.checked = !isAll;
  renderGameHint();
  renderControls();
});
$('pickGame').addEventListener('click', pickGame);
$('addPersonForm').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('personName').value.trim();
  if (name && await addPerson(name)) $('personName').value = '';
});
renderGameHint();

boot(async () => {
  $('name').value = savedName() || '관리자';
  if (!sessionStorage.getItem(SESSION_KEY) || !await store.isAdmin() || await enter($('name').value)) $('gate').hidden = false;
}, render);
WinnerTabs.start();
Stage.start();
EntryPopup.start();
setInterval(() => {
  closeRecruitIfDue();
  if (isAdmin && ['picked', 'drawing'].includes(view?.show.game?.phase)) renderControls();
}, 200);
