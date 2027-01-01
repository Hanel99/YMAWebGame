// 관전 페이지
async function enter(name) {
  const reason = await enterAs(name, false);
  if (reason) return reason;
  showGate(false);
  render();
  return '';
}

function showGate(isOpen) {
  $('gate').hidden = !isOpen;
  $('content').hidden = isOpen;
  $('drawer').hidden = isOpen;
  $('nameArea').hidden = isOpen;
  $('logout').hidden = !myName;
  if (isOpen) Ceremony.close();
}

function render() {
  if (!myName) return;
  $('myName').textContent = myName;
  Stage.render();
  LobbyUI.render(view.show.game);
  WinnerTabs.renderPeople();
  const rounds = Rounds.sorted(view.show);
  $('viewCeremony').hidden = !view.show.ceremonyAt || !Rounds.isComplete(view.show);
  $('drawerCount').textContent = rounds.reduce((sum, round) => sum + Rounds.winnersOf(round).length, 0);
  // 아직 뽑지 않은 경품은 미리 알 수 없게 당첨된 라운드만 보여 준다.
  const won = rounds.filter(round => round.winner);
  $('noRounds').hidden = won.length > 0;
  $('roundRows').replaceChildren(...won.map(round => make('tr', round.id === view.show.currentId ? 'current' : '',
    make('td', 'no', String(round.no)), make('td', '', round.provider || '-'), make('td', '', prizeLabel(round)), makeWinnerCell(round))));
}

// 오른쪽 당첨자 서랍. 펼친 상태를 기억한다.
function setDrawer(isOpen) {
  document.body.classList.toggle('drawer-open', isOpen);
  $('drawerPanel').inert = !isOpen;
  $('drawerTab').setAttribute('aria-expanded', isOpen);
  localStorage.setItem('draw-drawer', isOpen ? '1' : '');
}
const isDrawerOpen = () => document.body.classList.contains('drawer-open');
$('drawerTab').addEventListener('click', () => setDrawer(!isDrawerOpen()));
$('viewCeremony').addEventListener('click', () => {
  setDrawer(false);
  Ceremony.open(false);
  $('ceremonyViewport').focus({ preventScroll: true });
});
window.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !isDrawerOpen()) return;
  setDrawer(false);
  $('drawerTab').focus({ preventScroll: true });
});
setDrawer(localStorage.getItem('draw-drawer') === '1');

$('gateForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!view) return;
  try {
    $('gateError').textContent = await enter($('name').value.trim());
  } catch (error) {
    $('gateError').textContent = explainError(error);
  }
});
// 닉네임도 잊어서, 새로고침해도 저절로 다시 입장하지 않는다.
$('logout').addEventListener('click', async () => {
  $('name').value = myName;
  $('gateError').textContent = '';
  myName = '';
  nameStorage().removeItem('draw-name');
  showGate(true);
  try {
    await store.leave();
  } catch (error) {
    toast(explainError(error));
  }
});
$('rename').addEventListener('click', () => {
  $('name').value = myName;
  showGate(true);
  $('name').focus();
});

boot(async () => {
  $('name').value = savedName();
  // 관리자가 같은 브라우저에서 관전 페이지도 열면 같은 사람으로 이어진다.
  if (!savedName() || await enter(savedName())) showGate(true);
}, render);
WinnerTabs.start();
Ceremony.start();
LobbyUI.start();
Stage.start();
EntryPopup.start();
Chat.start();
Speech.start();
Sfx.start();
Reactions.start(index => Reactions.send(index));
