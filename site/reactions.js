// 이모지 반응. 당첨자 발표와 시상식에서 누구나 버튼을 눌러 이모지를 잠깐 띄운다.
// 저마다 자기 자리(reactions/사람ID)에 마지막 하나만 덮어쓰므로 데이터가 쌓이지 않는다.
const Reactions = {
  // 순서가 곧 저장되는 번호다. 개수를 바꾸면 database.rules.json의 reactions 규칙도 고친다.
  LIST: [['👏', '축하해요'], ['🎉', '와아'], ['😍', '부러워요'], ['❤️', '하트'], ['🔥', '불타요'], ['👎', '붐따'], ['😭', '아까워요'], ['🤔', '흠'], ['❓', '물음표']],
  LAST_MS: 1700,    // 떠 있는 시간
  GAP_MS: 350,      // 한 사람이 잇달아 보낼 수 있는 간격. 규칙은 200ms 안에 다시 오는 것을 막는다
  FRESH_MS: 4000,   // 이보다 오래된 것은 나중에 들어온 사람에게 보이지 않는다
  MAX: 40,          // 한꺼번에 띄우는 개수
  items: [],        // 떠 있는 것 [{ emoji, seed, at, sentAt }]
  seen: {},         // 사람마다 마지막으로 띄운 번호
  sentAt: -Infinity,
  hasWorked: false,

  // onSend(번호): 버튼을 눌렀을 때 할 일
  start(onSend) {
    for (const controls of [$('reactions'), $('ceremonyReactions')].filter(Boolean)) {
      controls.replaceChildren(...this.LIST.map(([emoji, label], i) => {
        const button = makeButton(emoji, () => {
          const now = performance.now();
          if (now - this.sentAt < this.GAP_MS) return;
          this.sentAt = now;
          onSend(i);
        });
        button.title = label;
        button.setAttribute('aria-label', `${label} 이모지 보내기`);
        return button;
      }));
    }
  },

  // 발표한 동안 버튼을 보여 준다. 당첨자도 한마디를 쓰면서 보낼 수 있다.
  render() { $('reactions').hidden = !Speech.winners().length; },

  async send(index) {
    try {
      await store.sendReaction(index);
      this.hasWorked = true;
    } catch (error) {
      if (!Speech.winners().length && $('ceremony')?.hidden !== false) return;   // 그사이 다음 순서로 넘어갔다
      if (!isDenied(error)) toast(explainError(error));
      else if (!this.hasWorked) toast('이모지를 보내지 못했습니다. 관리자가 Firebase에 최신 규칙을 게시해야 합니다.');
      else console.warn(error);               // 너무 빨리 눌러 막힌 것
    }
  },

  // all: { 사람ID: { e: 이모지 번호, n: 보낼 때마다 커지는 수, at: 보낸 시각 } }
  receive(all) {
    for (const [uid, { e, n, at }] of Object.entries(all)) {
      if (n <= (this.seen[uid] ?? 0)) continue;
      this.seen[uid] = n;
      if (Math.abs(store.now() - at) < this.FRESH_MS) this.add(e, [...uid].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, n % 1e9), at);
    }
  },

  add(index, seed, sentAt = null) {
    if (!this.LIST[index]) return;
    this.items.push({ emoji: this.LIST[index][0], seed, at: performance.now(), sentAt });
    if (this.items.length > this.MAX) this.items.shift();
    Sfx.play('react');
  },

  // heads: 당첨자들의 머리 위 자리. 얼굴과 말풍선을 피해 몸 양옆에 띄운다. 같은 이모지는 모든 화면에서 같은 자리에 나온다.
  draw(ctx, w, h, heads, ceremonyAt = null) {
    const now = performance.now();
    this.items = this.items.filter(({ at }) => now - at < this.LAST_MS);
    if (!heads.length) return;
    const xs = heads.map(({ x }) => x).sort((a, b) => a - b), spacing = Math.min(w, ...xs.slice(1).map((x, i) => x - xs[i]));
    const compact = ceremonyAt !== null, isMany = heads.length > 1;
    const size = compact ? Math.min(34, w * 0.1) : isMany ? Math.max(20, Math.min(46, spacing * 0.36)) : Math.min(58, w * 0.13);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.font = `${size}px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif`;
    for (const { emoji, seed, at, sentAt } of this.items) {
      if (compact && sentAt < ceremonyAt) continue;
      const random = GameTools.random(seed), head = heads[Math.floor(random() * heads.length)], side = random() < 0.5 ? -1 : 1;
      const body = Math.min(h * 0.46, w * 0.55) * 0.42 + size / 2;
      const away = compact ? size * (1 + random() * 0.7) : isMany ? spacing / 2 : body + random() * Math.max(0, w / 2 - size * 0.6 - body);
      const top = head.y + size * 0.6, bottom = compact ? Math.min(h - size * 0.6, top + size) : Math.max(top, h * 0.8), ms = now - at;
      const x = Math.max(size * 0.55, Math.min(w - size * 0.55, head.x + side * away)), y = top + random() * (bottom - top), tilt = (random() - 0.5) * 0.5;
      // 뿅 커졌다가 살짝 떠오르고, 줄어들며 사라진다.
      const p = Math.min(1, ms / 260), scale = (p < 1 ? Math.sin(p * Math.PI * 0.62) / Math.sin(Math.PI * 0.62) : 1) * Math.min(1, (this.LAST_MS - ms) / 220);
      ctx.save();
      ctx.translate(x, y - ms / this.LAST_MS * size * 0.5);
      ctx.rotate(tilt + Math.sin(ms / 170) * 0.09);
      ctx.scale(scale, scale);
      ctx.fillText(emoji, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
};
