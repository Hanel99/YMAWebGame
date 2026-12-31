// 채팅과 당첨자의 한마디 (관전, 관리자 공통)
const Chat = {
  // 당첨자의 한마디로 남긴 메시지는 글 앞에 이 보이지 않는 글자를 붙여 보통 채팅과 구별한다: (글자)라운드 번호(글자)한마디
  // 번호를 함께 적어 두므로, 나중에 라운드 순서를 바꾸거나 지워도 발표할 때의 번호로 남는다.
  SPEECH: '\u2063',
  COOLDOWN_MS: 700,
  key: null,
  sentAt: 0,
  height: 0,
  sticksToEnd: true,       // 맨 아래를 보고 있는지. 채팅창 높이가 바뀌어도 이어진다
  makeButtons: () => [],   // 관리자 페이지에서 메시지 옆에 붙이는 버튼

  start() {
    $('chatForm').addEventListener('submit', event => {
      event.preventDefault();
      this.send();
    });
    // 새 메시지가 와도, 위로 올려 지난 내용을 읽는 중이면 그대로 둔다.
    $('chatJump').addEventListener('click', () => this.toEnd());
    $('chatList').addEventListener('scroll', () => {
      if ($('chatList').clientHeight !== this.height) return;   // 높이가 막 바뀐 것은 사람이 올린 것이 아니다
      this.sticksToEnd = this.isAtEnd();
      if (this.sticksToEnd) $('chatJump').hidden = true;
    });
    new ResizeObserver(() => {
      this.height = $('chatList').clientHeight;
      if (this.sticksToEnd) this.toEnd();
    }).observe($('chatList'));
  },

  isAtEnd() {
    const list = $('chatList');
    return list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  },
  toEnd() {
    this.sticksToEnd = true;
    $('chatList').scrollTop = $('chatList').scrollHeight;
    $('chatJump').hidden = true;
  },

  render() {
    const messages = view.chat;
    const key = messages.map(message => [message.n, message.at, colorNumber(message.uid)].join('/')).join();
    if (key === this.key) return;
    const isFirst = this.key === null, wasAtEnd = this.sticksToEnd;
    const last = messages[messages.length - 1];
    const isNew = last && last.n > (this.lastN ?? -1);
    this.key = key;
    this.lastN = last?.n ?? this.lastN;
    $('chatEmpty').hidden = messages.length > 0;
    $('chatList').replaceChildren(...messages.map(message => this.makeItem(message)));
    if (isFirst || wasAtEnd || last?.uid === store.me) this.toEnd();
    else if (isNew) $('chatJump').hidden = false;
  },

  speechOf: (no, text) => Chat.SPEECH + no + Chat.SPEECH + text,
  // 당첨자의 한마디면 { no, text }, 보통 채팅이면 null. 번호 없이 남긴 예전 한마디는 no가 빈 글자다.
  readSpeech(message) {
    if (!message.text.startsWith(this.SPEECH)) return null;
    const parts = message.text.split(this.SPEECH);
    return { no: parts.length > 2 ? parts[1] : '', text: parts.at(-1) };
  },

  // 당첨자의 한마디가 먼저다. 관리자가 당첨되어 남긴 말도 당첨자로 보인다.
  makeItem(message) {
    const speech = this.readSpeech(message), badge = speech ? (speech.no && `${speech.no}R `) + '당첨자' : message.admin && message.name !== '관리자' ? '관리자' : '';
    return make('li', speech ? 'from-winner' : message.admin ? 'from-admin' : '',
      makeName('b', message.name, colorNumber(message.uid)), ...(badge ? [make('small', 'badge', badge)] : []),
      make('span', '', speech ? speech.text : message.text), ...this.makeButtons(message));
  },

  // 말풍선의 한마디를 지울 때 채팅에 남은 같은 말도 찾아 지운다.
  findSpeech(uid, text) {
    return view.chat.filter(message => message.uid === uid && this.readSpeech(message)?.text === text);
  },

  async send() {
    const input = $('chatText'), text = input.value.replaceAll(this.SPEECH, '').trim();
    if (!text || !myName) return;
    const isSpeech = Speech.isOn();
    if (isSpeech && text.length > Speech.MAX) { toast(`한마디는 ${Speech.MAX}자까지 쓸 수 있습니다.`); return; }
    if (Date.now() - this.sentAt < this.COOLDOWN_MS) { toast('조금 천천히 보내 주세요.'); return; }
    this.sentAt = Date.now();
    input.value = '';
    if (isSpeech) { await Speech.send(text); return; }
    try {
      await store.sendChat(myName, text);
    } catch (error) {
      if (!input.value) input.value = text;   // 못 보낸 말은 돌려놓는다
      toast(explainError(error));
    }
  }
};

// 당첨자의 한마디. 발표한 동안 당첨자의 채팅 입력창이 한마디 쓰기로 바뀐다. 다시 쓰면 앞의 말을 덮어쓴다. 화면에는 당첨 캐릭터의 말풍선으로 나온다.
// 당첨자가 원하면 ×를 눌러 보통 채팅을 쓸 수 있고, 다음 게임에서 당첨되면 다시 한마디 쓰기로 시작한다.
// 말풍선은 진행 중인 게임 정보(game.speech)에 있어서, 관리자가 다음으로 넘어가면 함께 지워진다. 같은 말이 채팅에는 계속 남는다.
// 당첨자가 여럿이면 첫 당첨자는 game.speech, 나머지는 game.speeches에 저마다 쓴다.
// 쓰는 중이라는 표시도 그 자리에 특별한 글자로 남긴다. 데이터베이스 규칙이 빈 글을 막으므로 지울 때는 빈칸을 쓴다.
const Speech = {
  TYPING: '\u200b',
  EMPTY: ' ',
  MAX: 60,             // 데이터베이스 규칙의 글자 수와 같다
  IDLE_MS: 15000,      // 쓰다가 이만큼 멈추면 쓰는 중 표시를 거둔다
  SHOW_MS: 4500,       // 여럿이 말했으면 이만큼씩 돌아가며 보여 준다
  states: [],          // 당첨자마다 지금 저장된 값과 바뀐 때 [{ raw, changedAt }]
  isTyping: false,     // 내가 쓰는 중이라고 알렸는지
  before: '',          // 쓰기 시작하기 전에 남겨 둔 말
  idleTimer: 0,
  offGameId: null,     // 한마디 대신 보통 채팅을 쓰기로 한 게임

  start() {
    $('chatText').addEventListener('input', () => {
      this.renderInput();
      if (this.isOn() && $('chatText').value.trim()) this.startTyping();
      else this.stopTyping();
    });
    $('speechOff').addEventListener('click', () => this.setOn(false));
    $('speechOn').addEventListener('click', () => this.setOn(true));
  },

  isOn() { return this.canSpeak() && this.offGameId !== view.show.game.id; },
  setOn(isOn) {
    if (!isOn) this.stopTyping();
    this.offGameId = isOn ? null : view.show.game?.id;
    this.renderInput();
    $('chatText').focus();
  },

  // 말풍선과 채팅에 함께 남긴다. 입력창은 Chat.send가 비운다.
  async send(text) {
    const input = $('chatText'), { game, rounds } = view.show;
    const no = rounds[game.roundId]?.no ?? '';   // 보내는 동안 다음 라운드로 넘어가도 이 라운드의 번호를 쓴다
    this.isTyping = false;
    clearTimeout(this.idleTimer);
    this.renderInput();
    try {
      await store.saveSpeech(text, this.myIndex() <= 0);
    } catch (error) {
      const isOldRule = isDenied(error) && this.myIndex() > 0;   // 여러 당첨자의 말풍선을 허용하는 규칙이 아직 게시되지 않았다
      if (!isOldRule) {
        if (!input.value) input.value = text;
        this.renderInput();
        toast(isDenied(error) && !this.canSpeak() ? '다음 순서로 넘어가 한마디로 남기지 못했습니다. 다시 보내면 일반 채팅으로 나갑니다.' : explainError(error));
        return;
      }
      toast('채팅창에만 남겼습니다. 말풍선도 나오게 하려면 관리자가 Firebase에 최신 규칙을 게시해야 합니다.');
    }
    try {
      await store.sendChat(myName, Chat.speechOf(no, text));
    } catch (error) {
      toast('채팅창에는 남기지 못했습니다. ' + explainError(error));
    }
  },

  // 채팅 입력창을 한마디 쓰기 또는 보통 채팅 모습으로 바꾼다. 쓰던 글은 그대로 둔다.
  renderInput() {
    const isOn = this.isOn(), input = $('chatText'), length = input.value.trim().length;
    $('chatForm').classList.toggle('speaking', isOn);
    $('speechBar').hidden = $('speechCount').hidden = !isOn;
    $('speechOn').hidden = isOn || !this.canSpeak();
    input.maxLength = isOn ? this.MAX : 100;
    input.placeholder = isOn ? '당첨 소감을 남겨 주세요' : '메시지 입력';
    $('speechCount').textContent = `${length}/${this.MAX}`;
    $('speechCount').classList.toggle('over', length > this.MAX);
    const hint = !isOn ? '' : (this.isTyping ? this.before : this.textOf(this.states[this.myIndex()])) ? '한마디를 남겼어요. 다시 쓰면 바뀝니다'
      : '🎉 당첨! 지금 쓰는 채팅이 말풍선으로 나와요';
    if ($('speechHint').textContent !== hint) $('speechHint').textContent = hint;   // 같은 말을 거듭 읽어 주지 않게 한다
  },

  // 쓰는 중 표시는 없어도 되는 것이라, 보내지 못해도 알리지 않는다.
  signal(value) { store.saveSpeech(value, this.myIndex() <= 0).catch(error => console.warn(error)); },

  startTyping() {
    if (!this.canSpeak()) return;
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.stopTyping(), this.IDLE_MS);
    if (this.isTyping) return;
    this.before = this.textOf(this.states[this.myIndex()]);
    this.isTyping = true;
    this.signal(this.TYPING);
  },

  // 남기지 않고 그만두면 앞의 말로 되돌린다.
  stopTyping() {
    clearTimeout(this.idleTimer);
    if (!this.isTyping) return;
    this.isTyping = false;
    if (this.canSpeak()) this.signal(this.before || this.EMPTY);
  },

  textOf(state) { return !state || state.raw === this.TYPING ? '' : state.raw.trim(); },
  // 지금 떠 있는 말들 [{ uid, name, text }]
  texts() { return this.winners().map(({ id, name }, i) => ({ uid: id, name, text: this.textOf(this.states[i]) })).filter(({ text }) => text); },

  // 말풍선에 넣을 말 [{ index: 몇 번째 당첨자, text, ms }]. text가 null이면 쓰는 중이다.
  // 긴 말도 읽을 수 있게 말은 한 번에 하나만 크게 보여 준다. 방금 한 말이 먼저다.
  bubbles() {
    const now = performance.now(), all = this.states.map(({ raw, changedAt }, index) => ({ index, raw, ms: now - changedAt }));
    const writing = all.filter(({ raw }) => raw === this.TYPING).map(({ index, ms }) => ({ index, text: null, ms }));
    const said = all.filter(({ index }) => this.textOf(this.states[index])).map(({ index, ms }) => ({ index, text: this.textOf(this.states[index]), ms }));
    if (said.length < 2) return [...writing, ...said];
    const latest = said.reduce((a, b) => b.ms < a.ms ? b : a), turn = said[Math.floor(now / this.SHOW_MS) % said.length];
    return [...writing, latest.ms < this.SHOW_MS ? latest : { ...turn, ms: now % this.SHOW_MS }];
  },

  // 공개 연출이 끝나고 다음으로 넘어가기 전까지
  winners() {
    const { game, rounds } = view.show;
    return game?.phase === 'revealed' ? Rounds.winnersOf(rounds[game.roundId]) : [];
  },
  myIndex() { return this.winners().findIndex(({ id }) => id === store.me); },
  canSpeak() { return Boolean(myName) && this.myIndex() >= 0; },

  render() {
    const { game } = view.show, mine = this.myIndex();
    this.states = this.winners().map(({ id }, i) => {
      const raw = (i ? game.speeches?.[id] : game.speech) || '', old = this.states[i];
      return old?.raw === raw && old.id === id ? old : { id, raw, changedAt: performance.now() };
    });
    // 쓰는 도중에 관리자가 지웠거나 다음으로 넘어갔으면, 앞의 말을 되살리지 않는다.
    if (!this.states[mine]?.raw) { this.isTyping = false; this.before = ''; clearTimeout(this.idleTimer); }
    this.renderInput();
    // 말풍선은 그림이라, 화면을 읽어 주는 프로그램을 위해 글로도 넣는다.
    const texts = this.texts();
    $('stageSpeech').hidden = !texts.length;
    $('stageSpeech').textContent = texts.map(({ name, text }) => `“${text}” - ${name}`).join(' ');
  }
};
