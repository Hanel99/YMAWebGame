// 관전, 관리자 페이지가 함께 쓰는 화면 기능.
const $ = id => document.getElementById(id);
const NAME_MAX = 10;

let store = null;
let view = null;    // 가장 최근에 받은 { show, entries, online, connected }
let myName = '';    // 입장한 뒤의 닉네임

// ---------- 공통 도구 ----------
function make(tag, className, ...children) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.append(...children);
  return el;
}

function makeButton(text, onClick, className) {
  const button = make('button', className || '', text);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

const formatDate = at => new Date(at).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
}

function fail(error) {
  console.error(error);
  $('connection').textContent = '연결 실패';
  $('notice').textContent = explainError(error);
  $('notice').className = 'notice error';
  $('notice').hidden = false;
}

// 설정을 빠뜨렸을 때 무엇을 해야 하는지 알려 준다.
function explainError(error) {
  const text = `${error?.code || ''} ${error?.message || error}`;
  if (/OFFLINE/.test(text)) return '연결이 끊겼습니다. 다시 연결되면 시도해 주세요.';
  if (/NO_DATABASE_URL/.test(text)) return 'firebase-config.js에 databaseURL을 넣어 주세요.';
  if (/configuration-not-found|operation-not-allowed|admin-restricted/.test(text)) return 'Firebase에 연결하지 못했습니다. Firebase 콘솔의 Authentication에서 익명 로그인을 켜 주세요.';
  if (/api-key|invalid-api/i.test(text)) return 'Firebase에 연결하지 못했습니다. firebase-config.js의 apiKey를 확인해 주세요.';
  if (isDenied(error)) return '데이터베이스가 접근을 거부했습니다. Realtime Database의 규칙 탭에 최신 database.rules.json 내용을 게시해 주세요.';
  return '연결하지 못했습니다. 인터넷 연결을 확인해 주세요. (' + text.trim() + ')';
}

// 연습 모드로 열었으면 다른 페이지로 갈 때도 유지한다.
function keepPracticeLinks() {
  if (!new URLSearchParams(location.search).has('practice')) return;
  for (const a of document.querySelectorAll('a[data-page]')) a.href += '?practice';
}

// 공개 연출이 끝나기 전에는 당첨자를 뺀 내용을 돌려준다. 표나 문구가 연출보다 먼저 결과를 알려 주지 않게 한다.
function hideWinner(next) {
  const { game, rounds } = next.show;
  if (!Stage.isRevealing(game, rounds)) return next;
  const { winner, ...round } = rounds[game.roundId];
  return { ...next, show: { ...next.show, rounds: { ...rounds, [game.roundId]: round }, game: { ...game, revealedAt: winner.at } } };
}

async function boot(onReady, onRender) {
  keepPracticeLinks();
  try {
    store = await createStore();
    let isFirst = true, revealTimer;
    const receive = next => {
      view = hideWinner(next);
      clearTimeout(revealTimer);
      if (view !== next) revealTimer = setTimeout(() => receive(next), Stage.revealLeft(view.show.game, view.show.rounds) + 20);
      $('connection').textContent = store.mode === 'practice' ? '연습 모드' : next.connected ? '연결됨' : '다시 연결하는 중';
      if (isFirst) {
        isFirst = false;
        Promise.resolve(onReady()).catch(fail);
      }
      onRender();
    };
    store.start(receive, fail);
    store.watchReactions(all => Reactions.receive(all));
  } catch (error) {
    fail(error);
  }
}

// ---------- 당첨 기록 (관전, 관리자 공통) ----------
// 여럿을 뽑는 라운드는 경품 옆에 몇 명인지 적는다.
const prizeLabel = round => round.prize + (Rounds.countOf(round) > 1 ? ` (${Rounds.countOf(round)}명)` : '');
const prizeWithProvider = (round, prize = round.prize) => `${round.provider?.trim() || '누군가'}의 ${prize}`;
// 공개하기 전의 경품. 글자마다 ?로 바꾸고 띄어쓰기는 그대로 둔다. 예: 홍길동의 ? ?? ?, 제공자가 없으면 누군가의 ? ?? ?
const hiddenPrize = round => prizeWithProvider(round, round.prize.replace(/\S/gu, '?'));
const winnerNames = round => Rounds.winnersOf(round).map(({ name }) => name).join(', ');

function makeWinnerCell(round) {
  const winners = Rounds.winnersOf(round);
  if (!winners.length) return make('td', 'no-winner', '-');
  return make('td', 'won' + (winners.length > 1 ? ' many' : ''), ...winners.map(({ name }) => make('b', '', name)));
}

function winnerSummary(rounds) {
  return `${rounds.length}라운드 중 ${rounds.filter(round => round.winner).length}라운드 당첨`;
}

// 라운드별 / 사람별 보기 전환
const WinnerTabs = {
  start() {
    $('tabRounds').addEventListener('click', () => this.show(false));
    $('tabPeople').addEventListener('click', () => this.show(true));
    this.show(false);
  },

  show(isPeople) {
    $('tabRounds').setAttribute('aria-pressed', !isPeople);
    $('tabPeople').setAttribute('aria-pressed', isPeople);
    $('roundView').hidden = isPeople;
    $('peopleView').hidden = !isPeople;
  },

  renderPeople() {
    const people = Rounds.winnersByPerson(view.show);
    $('noWinners').hidden = people.length > 0;
    $('peopleList').replaceChildren(...people.map(person => make('li', '',
      make('p', 'person', make('b', '', person.name), `${person.rounds.length}개 당첨`),
      make('ul', '', ...person.rounds.map(round => make('li', '', make('span', '', `${round.no}라운드`), round.prize + (round.provider ? ` (${round.provider} 제공)` : '')))))));
  }
};

const Ceremony = {
  HANDOFF_MS: 540,
  CHEER_MS: 2600,
  seenAt: null,
  listKey: '',
  frame: null,
  speed: 1,
  hasReactions: false,
  portraits: new Map(),
  visible: new Set(),

  start() {
    $('ceremonyList').addEventListener('click', () => this.showList());
    $('ceremonyClose').addEventListener('click', () => this.close());
    $('ceremony').addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      this.close();
    });
    const viewport = $('ceremonyViewport');
    this.observer = new IntersectionObserver(entries => {
      for (const { target, intersectionRatio } of entries) {
        const portrait = this.portraits.get(target);
        if (intersectionRatio >= 0.35 && portrait) {
          this.visible.add(target);
          if (!viewport.classList.contains('is-rolling')) this.drawPortrait(target, portrait, this.HANDOFF_MS);
        } else this.visible.delete(target);
      }
    }, { root: viewport, threshold: 0.35 });
  },

  render(show) {
    if (!show.ceremonyAt || !Rounds.isComplete(show)) {
      this.seenAt = null;
      this.close();
      return;
    }
    this.speed = Rounds.ceremonySpeedOf(show);
    const rounds = Rounds.sorted(show).map(round => ({
      no: round.no, prize: prizeWithProvider(round), winners: Rounds.winnersOf(round).map(({ id, name }) => ({
        name, number: colorNumber(id ?? name)
      }))
    }));
    const key = JSON.stringify(rounds);
    if (this.listKey !== key) {
      this.listKey = key;
      const count = rounds.reduce((total, round) => total + round.winners.length, 0);
      $('ceremonySummary').textContent = `${rounds.length}개 라운드 · 당첨 ${count}건`;
      this.observer.disconnect();
      this.portraits.clear();
      this.visible.clear();
      const rows = rounds.map(({ no, prize, winners }, index) => {
        const recipients = winners.map(({ name, number }, i) => {
          const canvas = make('canvas', 'ceremony-portrait');
          canvas.width = 166;
          canvas.height = 150;
          canvas.setAttribute('aria-hidden', 'true');
          this.portraits.set(canvas, { number, variant: (index + i) % 3, delay: i * 95, start: null });
          return make('li', '', make('b', '', name), canvas);
        });
        return make('li', 'ceremony-round',
          make('div', 'ceremony-prize', make('p', 'ceremony-no', `${no}라운드`), make('h3', '', prize)),
          make('div', 'ceremony-recipients', make('p', 'ceremony-recipient-label', '당첨자'), make('ul', 'ceremony-winners', ...recipients)));
      });
      $('ceremonyRounds').replaceChildren(...rows);
      for (const canvas of this.portraits.keys()) this.observer.observe(canvas);
    }
    if (this.seenAt === show.ceremonyAt) return;
    this.seenAt = show.ceremonyAt;
    this.open();
  },

  drawPortrait(canvas, { number, variant }, ms) {
    const ctx = canvas.getContext('2d');
    const { smooth, clamp, mix } = GameKit;
    const x = 71, ground = 133, size = 94;
    const handoff = smooth(ms / this.HANDOFF_MS);
    const joy = (Math.max(0, ms - this.HANDOFF_MS) % this.CHEER_MS) / this.CHEER_MS;
    const envelope = Math.sin(joy * Math.PI);
    const jump = variant === 0 ? Math.sin(joy * Math.PI * 2) ** 2 * envelope * 0.22 : 0;
    const sway = variant === 1 ? Math.sin(joy * Math.PI * 4) * envelope * 0.23 : 0;
    const raise = variant === 2 ? envelope : 0;
    const arm = { length: 0.18, upper: mix(1.45, 1.08, handoff) + raise * 1.25, lower: mix(1.5, 1.8, handoff) + raise * 0.66 };
    const color = `hsl(${GameTools.hueOf(number)} 77% 65%)`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.fillStyle = '#0006';
    ctx.beginPath();
    ctx.ellipse(x, ground + 1, size * (0.25 - jump * 0.33), size * 0.049, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(x, ground - size * jump);
    ctx.rotate(sway);
    GameTools.person(ctx, 0, 0, size, color, 0, ms >= this.HANDOFF_MS ? 'cheer' : 'ready', 1.5, arm);
    GameTools.smile(ctx, size);
    ctx.globalAlpha = clamp(ms / 130);
    const giftX = mix(0.74, 0.33 - raise * 0.08, handoff) * size;
    const giftY = (mix(-0.58, -0.73 - raise * 0.24, handoff) - Math.sin(handoff * Math.PI) * 0.11) * size;
    Xmas.gift(ctx, giftX, giftY, size * 0.36, ['#dd604c', '#388b71', '#8c68bb'][variant]);
    ctx.restore();
  },

  drawReactions() {
    if (!Reactions.items.length && !this.hasReactions) return;
    const canvas = $('ceremonyReactionCanvas'), bounds = canvas.getBoundingClientRect();
    const { width, height } = bounds, ratio = window.devicePixelRatio || 1;
    if (!width || !height) return;
    const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const heads = [...this.visible].map(portrait => {
      const rect = portrait.getBoundingClientRect();
      return { x: rect.left - bounds.left + rect.width * 0.43, y: rect.top - bounds.top + rect.height * 0.32 };
    });
    if (!heads.length) heads.push({ x: width * 0.5, y: height * 0.59 });
    Reactions.draw(ctx, width, height, heads, this.seenAt);
    this.hasReactions = Reactions.items.length > 0;
  },

  open(roll = true) {
    const panel = $('ceremony'), viewport = $('ceremonyViewport');
    cancelAnimationFrame(this.frame);
    panel.hidden = false;
    this.showList();
    const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (roll && motion) {
      viewport.classList.add('is-rolling');
      $('ceremonyList').hidden = false;
    }
    for (const portrait of this.portraits.values()) portrait.start = null;
    let last = null, position = 0;
    const advance = now => {
      if (panel.hidden) return;
      if (viewport.classList.contains('is-rolling')) {
        if (last !== null) position += Math.min(50, now - last) * 0.06 * this.speed;
        viewport.scrollTop = position;
        if (position >= viewport.scrollHeight - viewport.clientHeight) this.showList();
      }
      last = now;
      if (motion) {
        for (const canvas of this.visible) {
          const portrait = this.portraits.get(canvas);
          portrait.start ??= now + portrait.delay;
          this.drawPortrait(canvas, portrait, Math.max(0, now - portrait.start));
        }
      }
      this.drawReactions();
      this.frame = requestAnimationFrame(advance);
    };
    this.frame = requestAnimationFrame(advance);
  },

  showList() {
    const viewport = $('ceremonyViewport'), button = $('ceremonyList');
    viewport.classList.remove('is-rolling');
    viewport.scrollTop = 0;
    for (const canvas of this.visible) this.drawPortrait(canvas, this.portraits.get(canvas), this.HANDOFF_MS);
    if (document.activeElement === button) viewport.focus();
    button.hidden = true;
  },

  close() {
    cancelAnimationFrame(this.frame);
    $('ceremony').hidden = true;
  }
};

// ---------- 사람마다 정해 둔 색 ----------
// 관리자 화면이 아직 색을 정해 주지 않은 사람은 ID로 임시 색을 만든다.
function colorNumber(id) {
  return view.show.colors?.[id] ?? [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7);
}

// 게임 속 캐릭터와 같은 색의 점을 앞에 달고, 글자도 같은 계열의 진한 색으로 쓴다.
function makeName(tag, name, number) {
  const el = make(tag, 'who', name);
  el.style.setProperty('--hue', GameTools.hueOf(number));
  return el;
}

// ---------- 닉네임 ----------
// 연습 모드는 탭마다 다른 사람이므로 탭별로 기억한다.
const nameStorage = () => store.mode === 'practice' ? sessionStorage : localStorage;
const savedName = () => nameStorage().getItem('draw-name') || '';

async function enterAs(name, isAdmin) {
  const key = nameKey(name);
  if (!key) return '닉네임을 입력해 주세요.';
  if (view.online.some(p => p.id !== store.me && nameKey(p.name) === key)) return '이미 사용 중인 닉네임입니다.';
  await store.enter(name, isAdmin);
  myName = name;
  nameStorage().setItem('draw-name', name);
  return '';
}

// ---------- 모집 중 참가 현황 (관전, 관리자 공통) ----------
// 신청한 사람이 신청한 순서대로 앞에 나오고, 접속해 있지만 아직 신청하지 않은 사람이 뒤에 나온다.
const JoinList = {
  people(game) {
    const entries = Object.entries(view.entries[game.id] || {}).sort(([, a], [, b]) => a.at - b.at);
    const joined = new Set(entries.map(([id]) => id));
    return [...entries.map(([id, entry]) => ({ id, name: entry.name, isIn: true })),
      ...view.online.filter(p => !joined.has(p.id)).map(p => ({ id: p.id, name: p.name, isIn: false }))];
  },

  title(people) { return `참가 신청 ${people.filter(p => p.isIn).length}명 / 전체 ${people.length}명`; },

  // 바뀌었을 때만 다시 만든다. 방금 신청한 사람은 톡 튀어나온다.
  render(list, game, people) {
    const key = game.id + '/' + people.map(p => [p.id, p.name, p.isIn]).join('/');
    if (list.dataset.key === key) return;
    const before = list.joinedIds || new Set();
    list.dataset.key = key;
    list.joinedIds = new Set(people.filter(p => p.isIn).map(p => p.id));
    list.replaceChildren(...people.map(p => {
      const state = p.isIn ? 'joined' + (before.has(p.id) ? '' : ' new') : 'waiting';
      return make('li', state + (p.id === store.me ? ' me' : ''), p.name, make('small', '', p.isIn ? '참가!' : '고민 중'));
    }));
  }
};

// ---------- 진행 화면 (관전, 관리자 공통) ----------
const LobbyUI = {
  sending: false,
  collapsed: false,
  start() {
    this.collapsed = localStorage.getItem('draw-lobby-controls-hidden') === '1';
    $('hideLobbyControls').addEventListener('click', () => this.setCollapsed(true));
    $('showLobbyControls').addEventListener('click', () => this.setCollapsed(false));
    $('lobbyControls').querySelectorAll('[data-lobby-action]').forEach(button => button.addEventListener('click', async () => {
      if (this.sending) return;
      const busy = Lobby.busyPeople(view.lobbyActions, store.now());
      if (busy.has(store.me)) return;
      const type = button.dataset.lobbyAction;
      let target = '';
      if (button.hasAttribute('data-targeted')) {
        const available = Stage.lobbyPeople().filter(person => person.id !== store.me && !busy.has(person.id));
        if (!available.length) return;
        target = available[Math.floor(Math.random() * available.length)].id;
      }
      const details = {};
      if (type === 'rps') {
        const hands = ['rock', 'paper', 'scissors'];
        details.hand = hands[Math.floor(Math.random() * hands.length)];
        details.targetHand = hands[Math.floor(Math.random() * hands.length)];
        details.result = details.hand === details.targetHand ? 'draw'
          : (details.hand === 'rock' && details.targetHand === 'scissors' || details.hand === 'paper' && details.targetHand === 'rock' || details.hand === 'scissors' && details.targetHand === 'paper') ? 'win' : 'lose';
      }
      this.sending = true;
      try { await store.sendLobbyAction(type, target, details); }
      catch (error) { toast(explainError(error)); }
      finally { this.sending = false; }
    }));
  },
  setCollapsed(isCollapsed) {
    this.collapsed = isCollapsed;
    localStorage.setItem('draw-lobby-controls-hidden', isCollapsed ? '1' : '');
    this.render(view.show.game);
    const reopen = $('onlinePanel').contains($('onlineArea')) ? 'onlineTab' : 'showLobbyControls';
    $(isCollapsed ? reopen : 'hideLobbyControls').focus({ preventScroll: isCollapsed });
  },
  render(game) {
    const active = !game || ['recruiting', 'ready', 'picked'].includes(game.phase);
    const showReopen = active && this.collapsed;
    const hideOnline = game?.phase === 'recruiting' && !$('onlinePanel').contains($('onlineArea'));
    $('lobbyControls').hidden = !active || this.collapsed;
    $('showLobbyControls').hidden = !showReopen;
    // 모집 중 PC에서는 참가 현황에 접속자 이름이 이미 나온다.
    $('onlineList').hidden = hideOnline;
    $('onlineArea').hidden = hideOnline && !showReopen;
  }
};

function gameDuration(game) {
  const type = GAMES[game.type];
  return typeof type.durationMs === 'function' ? type.durationMs(game.participants.length, game.seed, GameTools.goalOf(game)) : type.durationMs;
}

// 판마다 다른 게임은 (인원, seed, 뽑는 사람 수)를 받는 함수로 적어 둔다.
const gameOption = (game, key) => {
  const value = GAMES[game?.type]?.[key];
  return typeof value === 'function' ? value(game.participants.length, game.seed, GameTools.goalOf(game)) : value;
};
const revealLength = game => gameOption(game, 'revealMs') || 0;          // 공개 연출의 길이
const isSelfRevealing = game => Boolean(gameOption(game, 'autoReveal')); // 끝나는 순간 저절로 공개하는지

// 게임을 종류별로 묶는다. [[묶음 이름, [[id, 게임], ...]], ...]
const gameGroups = () => [['기본 게임', false], ['크리스마스 게임', true]].map(([label, isXmas]) =>
  [label, Object.entries(GAMES).filter(([, game]) => Boolean(game.isXmas) === isXmas)]);

const Stage = {
  key: '',
  scene: null,
  overlayKey: '',
  overlay: null,
  makePersonButton: null,   // 관리자 페이지에서 참가자 옆에 붙이는 버튼

  render() {
    const { show, online, entries } = view;
    const game = show.game;
    const round = show.rounds[game ? game.roundId : show.currentId];
    this.renderTitle(show, round);
    $('stageMessage').textContent = this.message(show, round, entries);
    $('onlineCount').textContent = `${online.length}명 접속 중`;
    $('onlineList').replaceChildren(...online.map(p =>
      make('li', '', makeName('span', p.name, colorNumber(p.id)), (p.admin ? ' (관리자)' : '') + (p.id === store.me ? ' (나)' : ''))));

    this.renderPeople(game);
    EntryPopup.update();

    Speech.render();
    Chat.render();
    Ceremony.render(show);
    this.draw();
  },

  // 선물을 공개하기 전에는 무엇인지 알려 주지 않는다.
  renderTitle(show, round) {
    const isKnown = round && this.isPrizeKnown(show, round);
    const no = round ? (isKnown ? `${round.no}라운드` : `${round.no}번째 선물`) : (show.ceremonyAt ? '로비' : '예정된 라운드 없음');
    const prize = !round ? '' : isKnown ? prizeWithProvider(round, prizeLabel(round)) : hiddenPrize(round);
    if ($('roundNo').textContent !== no) $('roundNo').textContent = no;
    if ($('roundPrize').textContent !== prize) $('roundPrize').textContent = prize;
  },

  // 게임을 시작하지 않은 지금 라운드. 선물 상자를 보여 줄 때다.
  giftRound(show) { return !show.game && show.rounds[show.currentId] && !show.rounds[show.currentId].winner ? show.rounds[show.currentId] : null; },
  giftMs: round => round?.openedAt ? Math.max(1, store.now() - round.openedAt) : 0,   // 공개를 누른 뒤 지난 시간. 아직이면 0
  isPrizeKnown(show, round) { return round !== this.giftRound(show) || this.giftMs(round) >= Gift.BURST_MS; },
  isGiftOpening(show) { const ms = this.giftMs(this.giftRound(show)); return ms > 0 && ms < Gift.END_MS; },

  renderPeople(game) {
    const area = $('participantArea'), dock = $('participantDock');
    const participants = game?.participants || [];
    const isRecruiting = game?.phase === 'recruiting';
    const onStage = game?.phase === 'ready' && participants.length > 0;
    const parent = onStage ? $('stageField') : dock;
    if (area.parentNode !== parent) parent.append(area);
    area.hidden = !isRecruiting && participants.length === 0;
    dock.hidden = onStage || area.hidden;
    const list = $('participants');
    if (isRecruiting) {
      const people = JoinList.people(game);
      $('participantCount').textContent = JoinList.title(people);
      JoinList.render(list, game, people);
      return;
    }
    delete list.dataset.key;
    delete list.joinedIds;
    $('participantCount').textContent = `${onStage ? '확정된 참가자' : '참가자'} ${participants.length}명`;
    list.replaceChildren(...participants.map((p, i) => {
      const isWinner = game.phase === 'revealed' && !this.isRevealing(game, view.show.rounds) && GameTools.winnersOf(game).includes(i);
      return make('li', [p.id === store.me && 'me', isWinner && 'winner'].filter(Boolean).join(' '),
        makeName('span', p.name, p.color ?? i), ...(this.makePersonButton ? [this.makePersonButton(p)] : []));
    }));
  },

  // 대기실에 세울 사람들. 모집 중에는 참가를 누른 사람, 확정된 뒤에는 참가자가 나온다.
  lobbyPeople() {
    const { game } = view.show;
    let people;
    if (!game) people = view.online.map(person => ({ ...person, isIn: true, number: colorNumber(person.id) }));
    else if (game.phase === 'recruiting') people = JoinList.people(game).map(person => ({ ...person, number: colorNumber(person.id) }));
    else {
      const selected = new Map((game.participants || []).map((person, i) => [person.id, { ...person, isIn: true, number: person.color ?? i }]));
      const all = new Map(view.online.map(person => [person.id, { ...person, isIn: false, number: colorNumber(person.id) }]));
      for (const [id, person] of selected) all.set(id, person);
      people = [...all.values()];
    }
    return people.map(person => ({ ...person, isMe: person.id === store.me }));
  },

  lobbyCheerAt(show) {
    const { game } = show;
    if (game?.phase === 'picked') return game.pickedAt + GamePicker.spinDuration(game.candidates);
    const round = show.rounds[game?.roundId ?? show.currentId];
    return round?.openedAt ? round.openedAt + Gift.BURST_MS : null;
  },

  // 지금 보여 줄 장면을 고른다: 선물 상자, 대기실, 게임 선정 연출 또는 추첨 게임
  updateScene(game) {
    let key = '', create = null;
    if (['drawing', 'revealed'].includes(game?.phase) && game?.type && GAMES[game.type] && game.participants.length) {
      // 당첨자가 정해지거나 참가자가 바뀌면 새로 만든다. seed가 같아 모습은 이어진다.
      key = [game.id, game.type, game.winnerCount, ...GameTools.winnersOf(game), '', ...game.participants.map(p => p.id)].join('/');
      create = () => GAMES[game.type].create(game);
    } else if (!game || ['recruiting', 'ready', 'picked'].includes(game.phase)) {
      key = 'lobby';
      create = () => Lobby.create(() => this.lobbyPeople(), () => view.lobbyActions, () => {
        const current = view.show.game;
        return ['ready', 'picked'].includes(current?.phase) ? current.id : null;
      }, () => this.lobbyCheerAt(view.show));
    }
    if (key === this.key) return;
    this.key = key;
    GameTools.setPeople(game?.participants || []);
    this.scene = create?.() || null;
    $('canvas').hidden = !this.scene;
  },

  drawLobbyOverlay(ctx, width, height, game) {
    const round = this.giftRound(view.show), giftMs = this.giftMs(round);
    const showGift = round && giftMs < Gift.END_MS + 1800;
    const showPicker = game?.phase === 'picked';
    const key = showGift ? `gift/${view.show.currentId}` : showPicker ? `pick/${game.id}/${game.pickedAt}` : '';
    if (key !== this.overlayKey) {
      this.overlayKey = key;
      this.overlay = showGift ? Gift.create(() => this.giftRound(view.show)) : showPicker ? GamePicker.create(game) : null;
    }
    if (!this.overlay) return;
    const overlayHeight = height * 0.58;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, overlayHeight);
    ctx.clip();
    this.overlay.draw(ctx, width, overlayHeight, showGift ? giftMs : Math.max(0, store.now() - game.pickedAt));
    ctx.restore();
  },

  message(show, round, entries) {
    const game = show.game;
    if (!game && show.ceremonyAt) return '모든 라운드가 끝났습니다';
    if (!game) return round ? this.isPrizeKnown(show, round) ? '곧 참가자를 모집합니다' : this.giftMs(round) ? '선물을 공개합니다!' : '이번 선물은 무엇일까요?' : '관리자가 라운드를 준비하고 있습니다';
    const winners = GameTools.winnersOf(game).map(i => game.participants[i]), me = winners.find(({ id }) => id === store.me);
    switch (game.phase) {
      case 'recruiting': return `참가자를 모집하고 있습니다. 지금까지 ${Object.keys(entries[game.id] || {}).length}명`;
      case 'ready': return game.participants.length ? '참가자가 확정되었습니다. 곧 게임을 고릅니다' : '참가자가 없습니다';
      case 'picked': return this.isPickFinished(game) ? `${GAMES[game.type].title} 게임을 곧 시작합니다` : '이번 게임은?';
      case 'drawing': return this.isAutoRevealed(game) ? '당첨자를 공개합니다!' : this.isFinished(game) ? '당첨자가 정해졌습니다. 곧 공개합니다'
        : '추첨하고 있습니다' + (Rounds.speedOf(show) === 1 ? '' : ` (${Rounds.speedOf(show)}배속)`);
      case 'revealed': return this.isRevealing(game, show.rounds) ? '당첨자를 공개합니다!' : me ? `축하합니다! ${me.name}님이 당첨되었습니다` : `당첨자는 ${winners.map(({ name }) => name).join(', ')}님입니다`;
    }
    return '';
  },

  isPickFinished: game => store.now() >= game.pickedAt + GamePicker.duration(game.candidates),
  isFinished: game => Rounds.elapsed(game, store.now()) >= gameDuration(game),

  // 끝나는 순간 바로 공개하는 게임은, 관리자 화면이 당첨을 기록하기를 기다리지 않고 장면을 이어 간다.
  isAutoRevealed(game) { return game?.phase === 'drawing' && isSelfRevealing(game) && this.isFinished(game); },

  // 공개한 뒤 흐른 시간. 공개 시각은 당첨 기록에 있고, 연출 중에는 hideWinner가 game으로 옮겨 둔다.
  revealElapsed(game, rounds) {
    if (this.isAutoRevealed(game)) return Math.max(0, store.now() - Rounds.finishAt(game, gameDuration(game)));
    const at = game.revealedAt ?? rounds[game.roundId]?.winner?.at;
    return at === undefined ? revealLength(game) : Math.max(0, store.now() - at);
  },
  revealLeft(game, rounds) {
    return game?.phase === 'revealed' ? Math.max(0, revealLength(game) - this.revealElapsed(game, rounds)) : 0;
  },
  isRevealing(game, rounds) { return this.revealLeft(game, rounds) > 0; },

  draw() {
    if (!view || !myName) return;
    const game = view.show.game;
    this.updateScene(game);
    if (!this.scene) return;
    const canvas = $('canvas');
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width) return;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    let elapsed = 0;
    if (game?.phase === 'drawing' || game?.phase === 'revealed') {
      const duration = gameDuration(game);
      elapsed = game.phase === 'revealed' ? duration : Math.min(duration, Rounds.elapsed(game, store.now()));
    }
    elapsed = Math.max(0, elapsed);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const isRevealed = game?.phase === 'revealed' || this.isAutoRevealed(game);
    const isLobby = this.key === 'lobby';
    const head = GameTools.drawScene(this.scene, isLobby ? undefined : game?.type, view.show.isXmas, ctx, width, height, elapsed, isRevealed, isRevealed ? this.revealElapsed(game, view.show.rounds) : 0);
    if (isLobby) this.drawLobbyOverlay(ctx, width, height, game);
    else { this.overlayKey = ''; this.overlay = null; }
    const heads = [head ?? []].flat();
    GameTools.bubbles(ctx, width, height, Speech.bubbles().filter(({ index }) => heads[index]).map(({ index, text, ms }) => ({ head: heads[index], text, ms })));
    if (Speech.winners().length) Reactions.draw(ctx, width, height, heads);   // 이모지가 말풍선에 가리지 않게 나중에 그린다
  },

  // 매 프레임 호출. 움직이는 장면일 때만 다시 그린다.
  loop() {
    requestAnimationFrame(Stage.loop);
    if (view && myName) {
      const game = view.show.game, round = Stage.giftRound(view.show);
      if (game?.phase === 'recruiting') Sfx.cue('recruit', store.now() - game.recruitEndsAt + Rounds.RECRUIT_MS);
      Stage.draw();
      if (round) Stage.renderTitle(view.show, round);
      const text = Stage.message(view.show, round, view.entries);
      if ($('stageMessage').textContent !== text) $('stageMessage').textContent = text;
    }
  },

  start() {
    window.addEventListener('resize', () => this.draw());
    this.loop();
  }
};

// ---------- 게임 화면의 참가 확인 (관전, 관리자 공통) ----------
const EntryPopup = {
  start() {
    $('entryYes').addEventListener('click', () => this.answer(true));
    $('entryNo').addEventListener('click', () => this.answer(false));
    setInterval(() => this.update(), 100);
  },

  update() {
    const game = view?.show.game;
    const left = game?.phase === 'recruiting' ? game.recruitEndsAt - store.now() : 0;
    const popup = $('entryPopup');
    popup.hidden = !myName || left <= 0;
    if (popup.hidden) return;
    const isIn = Boolean(view.entries[game.id]?.[store.me]);
    const seconds = `${Math.ceil(left / 1000)}초 남음`;
    if ($('entrySeconds').textContent !== seconds) $('entrySeconds').textContent = seconds;
    $('entryBar').style.width = Math.min(100, left / Rounds.RECRUIT_MS * 100) + '%';
    const status = isIn ? '참가합니다' : '참가하지 않음';
    if ($('entryStatus').textContent !== status) $('entryStatus').textContent = status;
    popup.classList.toggle('in', isIn);
    $('entryYes').setAttribute('aria-pressed', isIn);
    $('entryNo').setAttribute('aria-pressed', !isIn);
  },

  async answer(isIn) {
    const game = view.show.game;
    if (game?.phase !== 'recruiting' || store.now() >= game.recruitEndsAt) return;
    try {
      await store.setEntry(game.id, isIn ? myName : null);
    } catch (error) {
      toast(isDenied(error) ? '모집이 끝나 반영하지 못했습니다.' : explainError(error));
    }
    this.update();
  }
};
