// 게임 테스트 페이지. Firebase에 연결하지 않고 게임 장면만 돌려 본다.
const TestPage = {
  // 길이가 다양한 닉네임. 모자라면 번호를 붙여 다시 쓴다.
  NAMES: ['연모아', '김', '바지락왕', '열글자를꽉채운닉네임', 'Mango', '하늘', '감자튀김조아', 'WWWWWWWWWW', '두부', '산타할아버지'],
  MAX_COUNT: 50,
  SPEECHES: ['감사합니다! 잘 쓸게요', '와아악 대박!', '오늘 운이 정말 좋네요. 다들 고맙습니다', 'ㅋㅋㅋㅋㅋ', '이런 날이 오다니 믿기지 않아요'],   // 당첨자마다 처음에 넣어 두는 한마디
  TYPING_MS: 1500,  // 공개 연출이 끝난 뒤 한마디를 쓰는 척하는 시간

  game: null,       // 진행 화면이 쓰는 것과 같은 모양의 게임 정보
  duration: 0,
  elapsed: 0,
  isPlaying: false,
  isRevealed: false,
  revealedMs: 0,    // 공개한 뒤 지난 시간
  speeches: [],     // 당첨자마다 [{ text, editedAt: 마지막으로 고친 때 }]. 당첨자 수를 줄였다 늘려도 남는다
  readyAt: 0,       // 공개 연출이 끝난 때
  pick: null,       // 보고 있는 게임 선정 연출
  scene: null,
  sceneKey: '',
  drawnAt: 0,
  lastFrame: 0,

  start() {
    $('game').replaceChildren(...gameGroups().map(([label, games]) => {
      const group = make('optgroup');
      group.label = label;
      group.append(...games.map(([id, game]) => new Option(game.title + (game.isMulti ? ` (당첨자 ${$('goal').options.length}명까지)` : ''), id)));
      return group;
    }));
    $('sounds').replaceChildren(...Object.entries(Sfx.SOUNDS).map(([name, [label]]) => makeButton(label, () => Sfx.play(name), 'small')));
    this.readAddress();
    for (const id of ['game', 'count', 'goal', 'winner', 'seed']) $(id).addEventListener('change', () => this.setUp());
    for (const id of ['speed', 'xmas']) $(id).addEventListener('change', () => this.saveAddress());
    $('play').addEventListener('click', () => this.togglePlay());
    $('restart').addEventListener('click', () => { this.seek(0); this.isPlaying = true; });
    $('reveal').addEventListener('click', () => { this.seek(this.duration); this.isRevealed = true; });
    $('newSeed').addEventListener('click', () => {
      $('seed').value = this.randomSeed();
      this.setUp();
      this.isPlaying = true;
    });
    $('time').addEventListener('input', () => this.seek(Number($('time').value)));
    $('pick').addEventListener('click', () => this.startPick());
    window.addEventListener('hashchange', () => { this.readAddress(); this.setUp(); });
    this.setUp();
    requestAnimationFrame(now => this.loop(now));
  },

  randomSeed: () => crypto.getRandomValues(new Uint32Array(1))[0],

  // ---------- 설정을 주소에 남기기 ----------
  speechKey: i => 'speech' + (i ? i + 1 : ''),   // speech, speech2, speech3, ...

  readAddress() {
    const saved = new URLSearchParams(location.hash.slice(1));
    $('game').value = GAMES[saved.get('game')] ? saved.get('game') : Object.keys(GAMES)[0];
    $('count').value = saved.get('count') || 10;
    $('goal').value = saved.get('goal') || '1';
    if ($('goal').selectedIndex < 0) $('goal').value = '1';
    this.fillWinners();
    $('winner').value = saved.get('winner') || '';
    if ($('winner').selectedIndex < 0) $('winner').value = '';
    $('seed').value = saved.get('seed') || this.randomSeed();
    this.speeches = this.SPEECHES.map((text, i) => ({ text: (saved.get(this.speechKey(i)) ?? text).slice(0, Speech.MAX), editedAt: -Infinity }));
    $('speed').value = saved.get('speed') || '1';
    $('xmas').checked = saved.get('xmas') === '1';
    if ($('speed').selectedIndex < 0) $('speed').value = '1';
  },

  saveAddress() {
    const values = ['game', 'count', 'goal', 'winner', 'seed', 'speed'].map(id => [id, $(id).value]);
    GameTools.winnersOf(this.game).forEach((_, i) => values.push([this.speechKey(i), this.speeches[i].text]));
    if ($('xmas').checked) values.push(['xmas', '1']);
    history.replaceState(null, '', '#' + new URLSearchParams(values));
  },

  // ---------- 판 준비 ----------
  makePeople(count) {
    return Array.from({ length: count }, (_, i) => {
      const name = this.NAMES[i % this.NAMES.length], turn = Math.floor(i / this.NAMES.length);
      const suffix = turn ? String(turn + 1) : '';
      return { id: `test${i}`, name: name.slice(0, NAME_MAX - suffix.length) + suffix };
    });
  },

  // 참가자 수를 바로잡고 당첨자 목록을 맞춘다.
  fillWinners() {
    const count = Math.max(1, Math.min(this.MAX_COUNT, Math.floor(Number($('count').value)) || 1));
    $('count').value = count;
    const people = this.makePeople(count), before = $('winner').value;
    $('winner').replaceChildren(new Option('무작위', ''), ...people.map((p, i) => new Option(p.name, i)));
    $('winner').value = Number(before) < count ? before : '';
    return people;
  },

  // 이번 판의 당첨자마다 한마디 입력칸을 만들고 이름을 붙인다.
  fillSpeeches() {
    $('speeches').replaceChildren(...GameTools.winnersOf(this.game).map((winner, i) => {
      const input = make('input'), speech = this.speeches[i];
      input.maxLength = Speech.MAX;
      input.autocomplete = 'off';
      input.value = speech.text;
      input.addEventListener('input', () => {
        speech.text = input.value;
        speech.editedAt = performance.now();
        this.saveAddress();
      });
      return make('label', '', makeName('span', this.game.participants[winner].name, winner), input);
    }));
  },

  setUp() {
    const participants = this.fillWinners();
    const seed = Number($('seed').value) >>> 0;
    $('seed').value = seed;
    // 무작위 당첨자도 판 번호로 정해, 같은 주소면 같은 결과가 나오게 한다.
    const winner = $('winner').value === ''
      ? Math.floor(GameTools.random(seed ^ 0x2f6e2b1)() * participants.length)
      : Number($('winner').value);
    // 나머지 당첨자는 늘 무작위다.
    const { isMulti } = GAMES[$('game').value], winnerCount = isMulti ? Number($('goal').value) : 1;
    const random = GameTools.random(seed ^ 0x7c3a51), left = participants.map((_, i) => i).filter(i => i !== winner), more = [];
    while (left.length && more.length < winnerCount - 1) more.push(left.splice(Math.floor(random() * left.length), 1)[0]);
    $('goal').disabled = !isMulti;
    this.game = { type: $('game').value, participants, seed, winnerCount, winner, more };
    GameTools.setPeople(participants);
    this.fillSpeeches();
    $('stageCount').textContent = `참가자 ${participants.length}명`;
    const { title, sceneTitle } = GAMES[this.game.type];
    $('stageTitle').textContent = sceneTitle ? `${title} (${sceneTitle(seed)})` : title;   // 장면이 여럿인 게임은 이번 판의 장면도 알려 준다
    $('xmas').disabled = Boolean(GAMES[this.game.type].isXmas);   // 크리스마스 게임은 원래 그 모습이다
    this.duration = gameDuration(this.game);
    $('time').max = Math.ceil(this.duration);
    this.scene = null;
    this.isPlaying = false;
    this.seek(0);
    this.saveAddress();
  },

  // ---------- 재생 ----------
  seek(elapsed) {
    this.elapsed = Math.max(0, Math.min(this.duration, elapsed));
    this.isRevealed = false;
    this.revealedMs = 0;
    this.readyAt = 0;
    this.pick = null;
  },

  // 게임 전부를 후보로 두고 지금 고른 게임이 뽑히는 연출을 보여 준다.
  startPick() {
    this.seek(0);
    this.isPlaying = false;
    const candidates = Object.keys(GAMES);
    this.pick = { scene: GamePicker.create({ candidates, type: this.game.type }), duration: GamePicker.duration(candidates), elapsed: 0 };
  },

  togglePlay() {
    if (!this.isPlaying && this.elapsed >= this.duration) this.seek(0);
    this.isPlaying = !this.isPlaying;
  },

  loop(now) {
    const passed = Math.min(100, now - this.lastFrame);
    this.lastFrame = now;
    if (this.pick && (this.pick.elapsed += passed * Number($('speed').value)) >= this.pick.duration) this.pick = null;
    if (this.isPlaying) this.elapsed = Math.min(this.duration, this.elapsed + passed * Number($('speed').value));
    if (this.elapsed >= this.duration) {
      if (this.isPlaying && isSelfRevealing(this.game)) this.isRevealed = true;
      this.isPlaying = false;
    }
    if (this.isRevealed) this.revealedMs += passed * Number($('speed').value);
    // 게임에서 오류가 나도 멈추지 않고, 무엇이 잘못됐는지 보여 준다.
    try {
      this.draw();
      this.showStatus();
    } catch (error) {
      if (this.isPlaying || $('message').textContent !== `오류: ${error.message}`) console.error(error);
      this.isPlaying = false;
      this.scene = null;
      this.showStatus();
      $('message').textContent = `오류: ${error.message}`;
    }
    requestAnimationFrame(next => this.loop(next));
  },

  draw() {
    // 실제 진행처럼 시작 전에는 당첨자 없이 그린다.
    const isStarted = this.elapsed > 0;
    const key = isStarted ? 'started' : 'ready';
    // 장면은 앞으로만 계산되므로, 되돌릴 때는 새로 만든다.
    if (!this.scene || this.sceneKey !== key || this.elapsed < this.drawnAt) {
      const { winner, more, ...ready } = this.game;
      this.scene = GAMES[ready.type].create(isStarted ? this.game : ready);
      this.sceneKey = key;
    }
    this.drawnAt = this.elapsed;

    const canvas = $('canvas'), width = canvas.clientWidth, height = canvas.clientHeight;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (this.pick) { this.pick.scene.draw(ctx, width, height, this.pick.elapsed); return; }
    const head = GameTools.drawScene(this.scene, this.game.type, $('xmas').checked, ctx, width, height, this.elapsed, this.isRevealed, this.revealedMs);
    // 실제 추첨처럼 공개 연출이 끝나면 쓰는 중 표시가 나오고, 이어서 한마디가 나온다. 고치는 동안에도 쓰는 중으로 보여 준다.
    const now = performance.now();
    if (!head || this.revealedMs < revealLength(this.game)) return;
    if (!this.readyAt) this.readyAt = now;
    Reactions.draw(ctx, width, height, [head].flat());
    GameTools.bubbles(ctx, width, height, [head].flat().map((head, i) => {
      const { text, editedAt } = this.speeches[i], showAt = Math.max(this.readyAt + this.TYPING_MS, editedAt + 1000), isTyping = now < showAt;
      return { head, text: isTyping ? null : text.trim(), ms: now - (isTyping ? this.readyAt : showAt), isSilent: !text.trim() };
    }).filter(({ isSilent }) => !isSilent));
  },

  showStatus() {
    const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
    const isEnd = this.elapsed >= this.duration;
    const isRevealing = this.isRevealed && this.revealedMs < revealLength(this.game);
    set('message', this.pick ? '이번 게임은?' : isRevealing ? '당첨자를 공개합니다!' : this.isRevealed ? `당첨자는 ${GameTools.winnersOf(this.game).map(i => this.game.participants[i].name).join(', ')}님입니다`
      : isEnd ? '추첨이 끝났습니다. 당첨자를 공개해 보세요' : this.elapsed > 0 ? '추첨하고 있습니다' : '시작 전 화면입니다');
    set('play', this.isPlaying ? '일시정지' : isEnd ? '다시 재생' : '재생');
    set('timeText', `${(this.elapsed / 1000).toFixed(1)}초 / ${(this.duration / 1000).toFixed(1)}초`);
    $('time').value = this.elapsed;
  }
};

Sfx.start();
Reactions.start(index => { if (TestPage.isRevealed) Reactions.add(index, TestPage.randomSeed()); });
TestPage.start();
