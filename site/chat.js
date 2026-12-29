// 채팅과 당첨자의 한마디 (관전, 관리자 공통)
const Chat = {
  COOLDOWN_MS: 700,
  key: null,
  sentAt: 0,
  makeButtons: () => [],   // 관리자 페이지에서 메시지 옆에 붙이는 버튼

  start() {
    $('chatForm').addEventListener('submit', event => {
      event.preventDefault();
      this.send();
    });
    // 새 메시지가 와도, 위로 올려 지난 내용을 읽는 중이면 그대로 둔다.
    $('chatJump').addEventListener('click', () => this.toEnd());
    $('chatList').addEventListener('scroll', () => { if (this.isAtEnd()) $('chatJump').hidden = true; });
  },

  isAtEnd() {
    const list = $('chatList');
    return list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  },
  toEnd() {
    $('chatList').scrollTop = $('chatList').scrollHeight;
    $('chatJump').hidden = true;
  },

  render() {
    const messages = view.chat;
    const key = messages.map(message => message.n + '/' + message.at).join();
    if (key === this.key) return;
    const isFirst = this.key === null, wasAtEnd = this.isAtEnd();
    const last = messages[messages.length - 1];
    const isNew = last && last.n > (this.lastN ?? -1);
    this.key = key;
    this.lastN = last?.n ?? this.lastN;
    $('chatEmpty').hidden = messages.length > 0;
    $('chatList').replaceChildren(...messages.map(message => make('li', message.uid === store.me ? 'mine' : '',
      make('b', '', message.name + (message.admin ? ' (관리자)' : '')), make('span', '', message.text), ...this.makeButtons(message))));
    if (isFirst || wasAtEnd || last?.uid === store.me) this.toEnd();
    else if (isNew) $('chatJump').hidden = false;
  },

  async send() {
    const input = $('chatText'), text = input.value.trim();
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

// 당첨자의 한마디. 발표한 동안 당첨자만 쓸 수 있고, 다시 쓰면 앞의 말을 덮어쓴다.
// 진행 중인 게임 정보(game.speech)에만 있어서, 관리자가 다음으로 넘어가면 함께 지워진다. 당첨 기록에는 남기지 않는다.
const Speech = {
  start() {
    $('speechForm').addEventListener('submit', async event => {
      event.preventDefault();
      const input = $('speechText'), text = input.value.trim();
      if (!text) return;
      input.value = '';
      try {
        await store.saveSpeech(text);
      } catch (error) {
        if (!input.value) input.value = text;
        toast(isDenied(error) && !this.canSpeak() ? '다음 순서로 넘어가 남기지 못했습니다.' : explainError(error));
      }
    });
  },

  // 공개 연출이 끝나고 다음으로 넘어가기 전까지
  winner() {
    const { game, rounds } = view.show;
    return game?.phase === 'revealed' ? rounds[game.roundId]?.winner : undefined;
  },
  canSpeak() { return Boolean(myName) && this.winner()?.id === store.me; },

  render() {
    const winner = this.winner(), text = winner && view.show.game.speech || '';
    if ($('speechForm').hidden && this.canSpeak()) $('speechText').value = '';
    $('speechForm').hidden = !this.canSpeak();
    $('stageSpeech').hidden = !text;
    $('stageSpeech').textContent = text && `“${text}” - ${winner.name}`;
  }
};
