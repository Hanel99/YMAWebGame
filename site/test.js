// 게임 테스트 페이지. Firebase에 연결하지 않고 게임 장면만 돌려 본다.
const TestPage = {
  // 길이가 다양한 닉네임. 모자라면 번호를 붙여 다시 쓴다.
  NAMES: ['연모아', '김', '바지락왕', '열글자를꽉채운닉네임', 'Mango', '하늘', '감자튀김조아', 'WWWWWWWWWW', '두부', '산타할아버지'],
  MAX_COUNT: 50,

  game: null,       // 진행 화면이 쓰는 것과 같은 모양의 게임 정보
  duration: 0,
  elapsed: 0,
  isPlaying: false,
  isRevealed: false,
  revealedMs: 0,    // 공개한 뒤 지난 시간
  speechAt: 0,      // 한마디를 마지막으로 고친 때
  scene: null,
  sceneKey: '',
  drawnAt: 0,
  lastFrame: 0,

  start() {
    $('game').replaceChildren(...Object.entries(GAMES).map(([id, game]) => new Option(game.title, id)));
    this.readAddress();
    for (const id of ['game', 'count', 'winner', 'seed']) $(id).addEventListener('change', () => this.setUp());
    $('speed').addEventListener('change', () => this.saveAddress());
    $('play').addEventListener('click', () => this.togglePlay());
    $('restart').addEventListener('click', () => { this.seek(0); this.isPlaying = true; });
    $('reveal').addEventListener('click', () => { this.seek(this.duration); this.isRevealed = true; });
    $('newSeed').addEventListener('click', () => {
      $('seed').value = this.randomSeed();
      this.setUp();
      this.isPlaying = true;
    });
    $('time').addEventListener('input', () => this.seek(Number($('time').value)));
    $('speech').addEventListener('input', () => { this.speechAt = performance.now(); });
    window.addEventListener('hashchange', () => { this.readAddress(); this.setUp(); });
    this.setUp();
    requestAnimationFrame(now => this.loop(now));
  },

  randomSeed: () => crypto.getRandomValues(new Uint32Array(1))[0],

  // ---------- 설정을 주소에 남기기 ----------
  readAddress() {
    const saved = new URLSearchParams(location.hash.slice(1));
    $('game').value = GAMES[saved.get('game')] ? saved.get('game') : Object.keys(GAMES)[0];
    $('count').value = saved.get('count') || 10;
    this.fillWinners();
    $('winner').value = saved.get('winner') || '';
    if ($('winner').selectedIndex < 0) $('winner').value = '';
    $('seed').value = saved.get('seed') || this.randomSeed();
    $('speed').value = saved.get('speed') || '1';
    if ($('speed').selectedIndex < 0) $('speed').value = '1';
  },

  saveAddress() {
    const values = ['game', 'count', 'winner', 'seed', 'speed'].map(id => [id, $(id).value]);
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

  setUp() {
    const participants = this.fillWinners();
    const seed = Number($('seed').value) >>> 0;
    $('seed').value = seed;
    // 무작위 당첨자도 판 번호로 정해, 같은 주소면 같은 결과가 나오게 한다.
    const winner = $('winner').value === ''
      ? Math.floor(GameTools.random(seed ^ 0x2f6e2b1)() * participants.length)
      : Number($('winner').value);
    this.game = { type: $('game').value, participants, seed, winner };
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
  },

  togglePlay() {
    if (!this.isPlaying && this.elapsed >= this.duration) this.seek(0);
    this.isPlaying = !this.isPlaying;
  },

  loop(now) {
    const passed = Math.min(100, now - this.lastFrame);
    this.lastFrame = now;
    if (this.isPlaying) this.elapsed = Math.min(this.duration, this.elapsed + passed * Number($('speed').value));
    if (this.elapsed >= this.duration) {
      if (this.isPlaying && GAMES[this.game.type].autoReveal) this.isRevealed = true;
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
      const { type, participants, seed, winner } = this.game;
      this.scene = GAMES[type].create(isStarted ? { type, participants, seed, winner } : { type, participants, seed });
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
    const head = this.scene.draw(ctx, width, height, this.elapsed, this.isRevealed, this.revealedMs);
    // 고치는 동안에는 쓰는 중으로, 1초 멈추면 다 쓴 것으로 보여 준다.
    const text = $('speech').value.trim(), ms = performance.now() - this.speechAt;
    if (head && text && this.revealedMs >= GAMES[this.game.type].revealMs) GameTools.bubble(ctx, width, head, ms < 1000 ? null : text, ms < 1000 ? 999 : ms - 1000);
  },

  showStatus() {
    const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
    const isEnd = this.elapsed >= this.duration;
    const isRevealing = this.isRevealed && this.revealedMs < (GAMES[this.game.type].revealMs || 0);
    set('message', isRevealing ? '당첨자를 공개합니다!' : this.isRevealed ? `당첨자는 ${this.game.participants[this.game.winner].name}님입니다`
      : isEnd ? '추첨이 끝났습니다. 당첨자를 공개해 보세요' : this.elapsed > 0 ? '추첨하고 있습니다' : '시작 전 화면입니다');
    set('play', this.isPlaying ? '일시정지' : isEnd ? '다시 재생' : '재생');
    set('timeText', `${(this.elapsed / 1000).toFixed(1)}초 / ${(this.duration / 1000).toFixed(1)}초`);
    $('time').value = this.elapsed;
  }
};

TestPage.start();
