// 효과음. 소리 파일 없이 브라우저가 그때그때 만들어 낸다. 음량은 기기마다 기억한다.
// 귀가 아프지 않게 부드러운 파형만 쓰고, 높은 소리를 깎고, 여러 소리가 겹쳐도 커지지 않게 누른다.
const Sfx = {
  // 이름: [설명, 겹쳐 내지 않는 간격(ms), 소리들]
  // 소리 = { f: 높이(Hz), to: 끝날 때의 높이, at: 시작(초), d: 길이(초), v: 크기, type: 파형 }. f가 없으면 종이가 터지는 잡음이다
  SOUNDS: {
    rattle: ['선물 상자 덜컹', 1000, [0, 0.3, 0.56, 0.78, 0.96, 1.1, 1.22, 1.32].map(at => ({ f: 170, to: 110, at, d: 0.12, v: 0.55, type: 'triangle' }))],
    gift: ['선물 공개', 1000, [{ f: 523, d: 0.2, v: 0.26, type: 'triangle' }, { f: 784, at: 0.13, d: 0.8, v: 0.26, type: 'triangle' }, { f: 659, at: 0.13, d: 0.8, v: 0.18 }, { f: 1047, at: 0.13, d: 0.8, v: 0.14 }]],
    recruit: ['참가자 모집', 800, [{ f: 523, d: 0.3, v: 0.3 }, { f: 659, at: 0.13, d: 0.3, v: 0.3 }, { f: 784, at: 0.26, d: 0.5, v: 0.3 }]],
    join: ['대기실에 나타남', 90, [{ f: 380, to: 820, d: 0.13, v: 0.6 }]],
    leave: ['대기실에서 나감', 90, [{ f: 560, to: 240, d: 0.16, v: 0.5 }]],
    tick: ['룰렛', 55, [{ f: 620, to: 520, d: 0.05, v: 0.36 }]],
    picked: ['게임 선정', 500, [{ f: 587, d: 0.22, v: 0.3 }, { f: 880, at: 0.11, d: 0.5, v: 0.28 }]],
    start: ['게임 시작', 500, [{ f: 392, d: 0.18, v: 0.28 }, { f: 523, at: 0.12, d: 0.32, v: 0.28 }]],
    count: ['카운트다운', 200, [{ f: 494, d: 0.2, v: 0.6 }]],
    go: ['출발', 200, [{ f: 740, d: 0.45, v: 0.42 }, { f: 988, d: 0.45, v: 0.16 }]],
    open: ['결과 열림', 700, [{ f: 659, d: 0.3, v: 0.2 }, { f: 784, at: 0.06, d: 0.3, v: 0.2 }, { f: 988, at: 0.12, d: 0.35, v: 0.18 }, { f: 1175, at: 0.18, d: 0.5, v: 0.16 }]],
    win: ['당첨', 1500, [{ d: 0.22, v: 0.14 }, { f: 392, d: 0.16, v: 0.28, type: 'triangle' }, { f: 523, at: 0.12, d: 0.16, v: 0.28, type: 'triangle' }, { f: 659, at: 0.24, d: 0.18, v: 0.28, type: 'triangle' },
      { f: 784, at: 0.38, d: 0.9, v: 0.26, type: 'triangle' }, { f: 523, at: 0.38, d: 0.9, v: 0.18 }, { f: 659, at: 0.38, d: 0.9, v: 0.18 }]],
    bubble: ['말풍선', 80, [{ f: 460, to: 680, d: 0.09, v: 0.5 }]],
    react: ['이모지 반응', 130, [{ f: 540, to: 760, d: 0.07, v: 0.24 }]],
    call: ['관리자 알림', 1000, [{ f: 659, d: 0.25, v: 0.28 }, { f: 880, at: 0.16, d: 0.45, v: 0.26 }]]
  },
  volume: 50,        // 0~100
  isMuted: false,
  context: null,
  output: null,
  playedAt: {},      // 소리마다 마지막으로 낸 때
  seen: {},          // cue가 마지막으로 본 시각
  countIndex: -1,

  // ---------- 소리 내기 ----------
  play(name) {
    const now = performance.now();
    if (this.context?.state !== 'running' || !this.level() || now - (this.playedAt[name] ?? -Infinity) < this.SOUNDS[name][1]) return;
    this.playedAt[name] = now;
    // 여럿이 잇달아 나타날 때 똑같은 소리가 되풀이되지 않게 높이를 조금씩 바꾼다.
    this.schedule(this.context, this.output, name, name === 'join' ? 0.9 + Math.random() * 0.25 : 1);
  },

  // 장면이 매 프레임 부른다. ms: 그 일이 일어난 뒤 지난 시간. 막 일어났을 때 한 번만 소리를 낸다.
  // 나중에 들어왔거나 되돌려 본 것이면 이미 지난 일이라 내지 않는다.
  cue(name, ms, key = name) {
    const last = this.seen[key] ?? 0;
    this.seen[key] = Math.max(0, ms);
    if (ms > 0 && ms < 400 && (last <= 0 || last > ms + 300)) this.play(name);
  },

  // 출발 신호의 글자가 바뀔 때마다 부른다. index: 몇 번째 글자인지, 신호가 없으면 -1
  countdown(index, isLast) {
    if (index === this.countIndex) return;
    this.countIndex = index;
    if (index >= 0) this.play(isLast ? 'go' : 'count');
  },

  schedule(context, output, name, pitch = 1) {
    for (const { f, to = f, at = 0, d, v, type = 'sine' } of this.SOUNDS[name][2]) {
      const start = context.currentTime + 0.01 + at, gain = context.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(v, start + 0.012);   // 갑자기 시작하면 딱딱거린다
      gain.gain.exponentialRampToValueAtTime(0.0005, start + d);
      gain.gain.linearRampToValueAtTime(0, start + d + 0.02);
      let source;
      if (f) {
        source = context.createOscillator();
        source.type = type;
        source.frequency.setValueAtTime(f * pitch, start);
        source.frequency.exponentialRampToValueAtTime(to * pitch, start + d);
      } else {
        source = context.createBufferSource();
        source.buffer = context.createBuffer(1, Math.ceil(context.sampleRate * (d + 0.02)), context.sampleRate);
        const samples = source.buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      source.connect(gain).connect(output);
      source.start(start);
      source.stop(start + d + 0.02);
    }
  },

  // 소리가 지나는 길: 높은 소리 깎기 → 겹친 소리 누르기 → 음량
  makeOutput(context, level) {
    const filter = context.createBiquadFilter(), press = context.createDynamicsCompressor(), volume = context.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = 2600;
    press.threshold.value = -18;
    press.ratio.value = 6;
    volume.gain.value = level;
    filter.connect(press).connect(volume).connect(context.destination);
    return { input: filter, volume };
  },

  // ---------- 음량 ----------
  level() { return this.isMuted ? 0 : (this.volume / 100) ** 2; },   // 귀에는 제곱으로 해야 고르게 커진다

  // 브라우저는 사람이 화면을 한 번 누르기 전에는 소리를 막는다.
  unlock() {
    if (!this.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      this.context = new Context();
      const { input, volume } = this.makeOutput(this.context, this.level());
      this.output = input;
      this.volumeNode = volume;
    }
    if (this.context.state !== 'running') this.context.resume().catch(error => console.warn(error));
  },

  update() {
    localStorage.setItem('draw-volume', this.volume);
    localStorage.setItem('draw-muted', this.isMuted ? '1' : '');
    if (this.volumeNode) this.volumeNode.gain.value = this.level();
    this.renderControl();
  },

  renderControl() {
    const isSilent = !this.level();
    this.button.textContent = isSilent ? '🔇' : '🔊';
    this.button.title = isSilent ? '효과음 켜기' : '효과음 끄기';
    this.button.setAttribute('aria-label', this.button.title);
    this.slider.value = this.isMuted ? 0 : this.volume;
  },

  // 머리글에 음량 조절을 붙인다.
  start() {
    const saved = localStorage.getItem('draw-volume');
    if (saved !== null && Number(saved) >= 0 && Number(saved) <= 100) this.volume = Number(saved);
    this.isMuted = localStorage.getItem('draw-muted') === '1';
    this.button = makeButton('', () => {
      this.isMuted = Boolean(this.level());
      if (!this.isMuted && !this.volume) this.volume = 50;
      this.update();
      this.play('bubble');
    }, 'small');
    this.slider = make('input');
    Object.assign(this.slider, { type: 'range', min: 0, max: 100, step: 5 });
    this.slider.setAttribute('aria-label', '효과음 크기');
    this.slider.addEventListener('input', () => {
      this.volume = Number(this.slider.value);
      this.isMuted = false;
      this.update();
    });
    this.slider.addEventListener('change', () => this.play('picked'));   // 손을 떼면 어느 정도인지 들려준다
    document.querySelector('header').insertBefore(make('div', 'sound', this.button, this.slider), $('logout'));
    this.renderControl();
    for (const type of ['pointerup', 'click', 'keydown']) window.addEventListener(type, () => this.unlock(), true);
  }
};
