// 채팅과 당첨자의 한마디 (관전, 관리자 공통)
const Chat = {
  // 당첨자의 한마디로 남긴 메시지는 글 앞에 이 보이지 않는 글자를 붙여 보통 채팅과 구별한다.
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

  isSpeech(message) { return message.text.startsWith(this.SPEECH); },

  // 당첨자의 한마디가 먼저다. 관리자가 당첨되어 남긴 말도 당첨자로 보인다.
  makeItem(message) {
    const isSpeech = this.isSpeech(message), badge = isSpeech ? '당첨자' : message.admin && message.name !== '관리자' ? '관리자' : '';
    return make('li', isSpeech ? 'from-winner' : message.admin ? 'from-admin' : '',
      makeName('b', message.name, colorNumber(message.uid)), ...(badge ? [make('small', 'badge', badge)] : []),
      make('span', '', message.text.replaceAll(this.SPEECH, '')), ...this.makeButtons(message));
  },

  // 말풍선의 한마디를 지울 때 채팅에 남은 같은 말도 찾아 지운다.
  findSpeech(uid, text) {
    return view.chat.filter(message => message.uid === uid && message.text === this.SPEECH + text);
  },

  async send() {
    const input = $('chatText'), text = input.value.replaceAll(this.SPEECH, '').trim();
    if (!text || !myName) return;
    if (Date.now() - this.sentAt < this.COOLDOWN_MS) { toast('조금 천천히 보내 주세요.'); return; }
    this.sentAt = Date.now();
    input.value = '';
    try {
      await store.sendChat(myName, text);
    } catch (error) {
      if (!input.value) input.value = text;   // 못 보낸 말은 돌려놓는다
      toast(explainError(error));
    }
  }
};

// 당첨자의 한마디. 발표한 동안 당첨자만 쓸 수 있고, 다시 쓰면 앞의 말을 덮어쓴다. 화면에는 당첨 캐릭터의 말풍선으로 나온다.
// 말풍선은 진행 중인 게임 정보(game.speech)에 있어서, 관리자가 다음으로 넘어가면 함께 지워진다. 같은 말이 채팅에는 계속 남는다.
// 쓰는 중이라는 표시도 game.speech에 특별한 글자로 남긴다. 데이터베이스 규칙이 빈 글을 막으므로 지울 때는 빈칸을 쓴다.
const Speech = {
  TYPING: '\u200b',
  EMPTY: ' ',
  IDLE_MS: 15000,      // 쓰다가 이만큼 멈추면 쓰는 중 표시를 거둔다
  raw: '',             // 지금 저장된 값
  changedAt: 0,
  isTyping: false,     // 내가 쓰는 중이라고 알렸는지
  before: '',          // 쓰기 시작하기 전에 남겨 둔 말
  idleTimer: 0,

  start() {
    $('speechText').addEventListener('input', () => $('speechText').value.trim() ? this.startTyping() : this.stopTyping());
    $('speechForm').addEventListener('submit', async event => {
      event.preventDefault();
      const input = $('speechText'), text = input.value.replaceAll(Chat.SPEECH, '').trim();
      if (!text) return;
      input.value = '';
      this.isTyping = false;
      clearTimeout(this.idleTimer);
      try {
        await store.saveSpeech(text);
      } catch (error) {
        if (!input.value) input.value = text;
        toast(isDenied(error) && !this.canSpeak() ? '다음 순서로 넘어가 남기지 못했습니다.' : explainError(error));
        return;
      }
      try {
        await store.sendChat(myName, Chat.SPEECH + text);
      } catch (error) {
        toast('채팅창에는 남기지 못했습니다. ' + explainError(error));
      }
    });
  },

  // 쓰는 중 표시는 없어도 되는 것이라, 보내지 못해도 알리지 않는다.
  signal(value) { store.saveSpeech(value).catch(error => console.warn(error)); },

  startTyping() {
    if (!this.canSpeak()) return;
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.stopTyping(), this.IDLE_MS);
    if (this.isTyping) return;
    this.before = this.text();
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

  text() { return this.raw === this.TYPING ? '' : this.raw.trim(); },

  // 말풍선에 넣을 말. text가 null이면 쓰는 중이다.
  bubble() {
    const isWriting = this.raw === this.TYPING, text = this.text();
    return isWriting || text ? { text: isWriting ? null : text, ms: performance.now() - this.changedAt } : null;
  },

  // 공개 연출이 끝나고 다음으로 넘어가기 전까지
  winner() {
    const { game, rounds } = view.show;
    return game?.phase === 'revealed' ? rounds[game.roundId]?.winner : undefined;
  },
  canSpeak() { return Boolean(myName) && this.winner()?.id === store.me; },

  render() {
    const winner = this.winner(), raw = winner && view.show.game.speech || '';
    if (raw !== this.raw) {
      this.raw = raw;
      this.changedAt = performance.now();
    }
    // 쓰는 도중에 관리자가 지웠거나 다음으로 넘어갔으면, 앞의 말을 되살리지 않는다.
    if (!raw) { this.isTyping = false; this.before = ''; clearTimeout(this.idleTimer); }
    const text = this.text();
    if ($('speechForm').hidden && this.canSpeak()) $('speechText').value = '';
    $('speechForm').hidden = !this.canSpeak();
    // 말풍선은 그림이라, 화면을 읽어 주는 프로그램을 위해 글로도 넣는다.
    $('stageSpeech').hidden = !text;
    $('stageSpeech').textContent = text && `“${text}” - ${winner.name}`;
  }
};
