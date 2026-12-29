// 데이터 저장과 실시간 공유. Firebase와 연습 모드(주소 끝에 ?practice)를 같은 방법으로 쓴다.
//   me / mode / now()          내 고유 ID / 'firebase' 또는 'practice' / 모든 기기가 공유하는 시각
//   start(onChange, onError)   { show, entries, online, connected }가 바뀔 때마다 호출
//   enter(name, isAdmin)       접속자 목록에 표시
//   loginAdmin(pin)            성공하면 true.  isAdmin()은 이미 로그인한 기기인지 확인
//   watchAdmin(onRevoked)      비밀번호가 바뀌는 등 관리자 권한이 사라지면 호출
//   leave() / logout()         접속 표시를 지운다 / 관리자 권한까지 지운다
//   mutate(change)             관리자만. 최신 show를 change로 고쳐 저장. 실패 이유 또는 ''를 돌려준다
//   watchArchives(onChange, onError) / saveArchive(id, archive)   관리자만. 행사별 최종본. null을 저장하면 삭제
//   setEntry(gameId, name)     참가 응답. name이 null이면 참가하지 않음
const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/11.10.0/';
const ROOM_PATH = 'rooms/MAIN';
const ARCHIVE_PATH = 'history/MAIN';

// Firebase는 빈 값(null, 빈 목록)을 저장하지 않으므로 읽을 때 기본 모양을 채운다.
function normalizeShow(raw) {
  const show = raw || {};
  show.rounds = show.rounds || {};
  show.currentId = show.currentId || null;
  show.game = show.game || null;
  if (show.game) show.game.participants = show.game.participants || [];
  return show;
}

// raw를 고쳐 돌려준다. 고칠 수 없으면 onReason으로 이유를 알리고 undefined(저장 취소)를 돌려준다.
function applyChange(raw, change, onReason) {
  const show = normalizeShow(raw);
  const reason = change(show) || '';
  onReason(reason);
  return reason ? undefined : show;
}

function createStore() {
  const isPractice = new URLSearchParams(location.search).has('practice');
  return isPractice ? createPracticeStore() : createFirebaseStore(window.FIREBASE_CONFIG || {});
}

async function createFirebaseStore(config) {
  if (!config.databaseURL) throw new Error('NO_DATABASE_URL');
  const [appMod, authMod, db] = await Promise.all([
    import(FIREBASE_SDK + 'firebase-app.js'),
    import(FIREBASE_SDK + 'firebase-auth.js'),
    import(FIREBASE_SDK + 'firebase-database.js')
  ]);
  const app = appMod.initializeApp(config);
  const auth = authMod.getAuth(app);
  const database = db.getDatabase(app);
  const user = (await authMod.signInAnonymously(auth)).user;
  const at = path => db.ref(database, path);
  const adminRef = at('admins/' + user.uid);
  let show, entries, online, connected = false, offset = 0;
  let profile = null, myConnection = null, reportError = () => {}, stopWatching = () => {}, stopArchives = () => {};

  async function publishProfile() {
    if (!connected || !profile) return;
    // 연결마다 다른 키를 써서 탭 하나를 닫아도 다른 탭의 접속 표시가 지워지지 않게 한다.
    if (!myConnection) {
      myConnection = db.push(at(`${ROOM_PATH}/online/${user.uid}`));
      db.onDisconnect(myConnection).remove().catch(reportError);
    }
    await db.set(myConnection, profile);
  }

  return {
    mode: 'firebase',
    me: user.uid,
    now: () => Date.now() + offset,
    start(onChange, onError) {
      reportError = onError;
      const emit = () => {
        if (show && entries && online) onChange({ show, entries, online, connected });
      };
      db.onValue(at('.info/serverTimeOffset'), snap => { offset = snap.val() || 0; });
      db.onValue(at(ROOM_PATH + '/show'), snap => { show = normalizeShow(snap.val()); emit(); }, onError);
      db.onValue(at(ROOM_PATH + '/entries'), snap => { entries = snap.val() || {}; emit(); }, onError);
      db.onValue(at(ROOM_PATH + '/online'), snap => {
        online = Object.entries(snap.val() || {}).map(([id, connections]) => {
          const list = Object.values(connections);
          return { id, name: list[list.length - 1].name, admin: list.some(c => c.admin) };
        });
        emit();
      }, onError);
      db.onValue(at('.info/connected'), snap => {
        connected = snap.val() === true;
        if (!connected) myConnection = null;
        // 관리자 권한이 사라진 뒤 다시 연결된 경우는 watchAdmin이 처리한다.
        publishProfile().catch(error => { if (!(profile?.admin && isDenied(error))) onError(error); });
        emit();
      });
    },
    enter(name, isAdmin) {
      profile = { name, admin: isAdmin };
      return publishProfile();
    },
    async isAdmin() {
      try {
        return (await db.get(adminRef)).exists();
      } catch (error) {
        if (isDenied(error)) return false;
        throw error;
      }
    },
    async loginAdmin(pin) {
      try {
        await db.set(adminRef, pin);
        return true;
      } catch (error) {
        if (isDenied(error)) return false;
        throw error;
      }
    },
    watchAdmin(onRevoked) {
      stopWatching();
      stopWatching = db.onValue(adminRef, snap => { if (!snap.exists()) onRevoked(); }, () => onRevoked());
    },
    watchArchives(onChange, onError) {
      stopArchives();
      stopArchives = db.onValue(at(ARCHIVE_PATH), snap => onChange(snap.val() || {}), onError);
    },
    saveArchive: (id, archive) => db.set(at(`${ARCHIVE_PATH}/${id}`), archive),
    async leave() {
      profile = null;
      const connection = myConnection;
      myConnection = null;
      if (connection) await db.remove(connection);
    },
    async logout() {
      stopWatching();
      stopArchives();
      await this.leave();
      // 이미 권한이 사라졌거나 예전 규칙이면 거부될 수 있다. 화면은 어느 쪽이든 로그아웃된다.
      await db.remove(adminRef).catch(error => { if (!isDenied(error)) throw error; });
    },
    async mutate(change) {
      if (!connected) throw new Error('OFFLINE');
      let reason = '';
      const result = await db.runTransaction(at(ROOM_PATH + '/show'),
        raw => applyChange(raw, change, text => { reason = text; }), { applyLocally: false });
      return result.committed ? '' : reason || '저장하지 못했습니다.';
    },
    async setEntry(gameId, name) {
      if (!connected) throw new Error('OFFLINE');
      await db.set(at(`${ROOM_PATH}/entries/${gameId}/${user.uid}`), name ? { name, at: db.serverTimestamp() } : null);
    },
    clearEntries: () => db.remove(at(ROOM_PATH + '/entries'))
  };
}

const isDenied = error => /permission.?denied/i.test(`${error?.code || ''} ${error?.message || ''}`);

// 연습 모드: 같은 브라우저의 탭끼리만 공유한다. 탭 하나가 한 사람이고 관리자 비밀번호는 검사하지 않는다.
function createPracticeStore() {
  const KEY = { show: 'draw-show', entries: 'draw-entries', online: 'draw-online', archives: 'draw-archives' };
  const EXPIRE_MS = 90000;
  let me = sessionStorage.getItem('draw-me');
  if (!me) {
    me = 'tab-' + Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem('draw-me', me);
  }
  const read = key => JSON.parse(localStorage.getItem(key) || '{}');
  const write = (key, value) => { localStorage.setItem(key, JSON.stringify(value)); emit(); };
  let onChange = () => {}, onArchives = () => {}, profile = null;

  function emit() {
    onChange({
      show: normalizeShow(read(KEY.show)),
      entries: read(KEY.entries),
      online: Object.entries(read(KEY.online)).map(([id, p]) => ({ id, name: p.name, admin: p.admin })),
      connected: true
    });
    onArchives(read(KEY.archives));
  }
  function markOnline(isOnline) {
    const map = read(KEY.online);
    for (const id of Object.keys(map)) if (Date.now() - map[id].at > EXPIRE_MS) delete map[id];
    delete map[me];
    if (isOnline && profile) map[me] = { ...profile, at: Date.now() };
    write(KEY.online, map);
  }

  return {
    mode: 'practice',
    me,
    now: () => Date.now(),
    start(callback) {
      onChange = callback;
      window.addEventListener('storage', emit);
      window.addEventListener('pagehide', () => markOnline(false));
      window.addEventListener('pageshow', () => markOnline(true));
      setInterval(() => markOnline(true), 20000);
      markOnline(true);
    },
    async enter(name, isAdmin) {
      profile = { name, admin: isAdmin };
      markOnline(true);
    },
    isAdmin: async () => sessionStorage.getItem('draw-admin') === '1',
    async loginAdmin() {
      sessionStorage.setItem('draw-admin', '1');
      return true;
    },
    watchAdmin() {},
    watchArchives(callback) {
      onArchives = callback;
      emit();
    },
    async saveArchive(id, archive) {
      const all = read(KEY.archives);
      if (archive) all[id] = archive;
      else delete all[id];
      write(KEY.archives, all);
    },
    async logout() {
      sessionStorage.removeItem('draw-admin');
      onArchives = () => {};
      await this.leave();
    },
    async leave() {
      profile = null;
      markOnline(false);
    },
    async mutate(change) {
      let reason = '';
      const next = applyChange(read(KEY.show), change, text => { reason = text; });
      if (next) write(KEY.show, next);
      return reason;
    },
    async setEntry(gameId, name) {
      const all = read(KEY.entries);
      all[gameId] = all[gameId] || {};
      if (name) all[gameId][me] = { name, at: Date.now() };
      else delete all[gameId][me];
      write(KEY.entries, all);
    },
    clearEntries: async () => write(KEY.entries, {})
  };
}
