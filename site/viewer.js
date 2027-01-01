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
  Stage.render({ showParticipantsDuringGame: false });
  LobbyUI.render(view.show.game, mobileViewer.matches);
  WinnerTabs.renderPeople();
  const rounds = Rounds.sorted(view.show);
  $('viewCeremony').hidden = !view.show.ceremonyAt || !Rounds.isComplete(view.show);
  $('drawerCount').textContent = rounds.reduce((sum, round) => sum + Rounds.winnersOf(round).length, 0);
  $('onlineTabCount').textContent = view.online.length;
  $('onlineTab').setAttribute('aria-label', $('onlineCount').textContent);
  if (drawerView === 'online') renderOnlineDrawer();
  // 아직 뽑지 않은 경품은 미리 알 수 없게 당첨된 라운드만 보여 준다.
  const won = rounds.filter(round => round.winner);
  $('noRounds').hidden = won.length > 0;
  $('roundRows').replaceChildren(...won.map(round => make('tr', round.id === view.show.currentId ? 'current' : '',
    make('td', 'no', String(round.no)), make('td', '', round.provider || '-'), make('td', '', prizeLabel(round)), makeWinnerCell(round))));
}

function renderOnlineDrawer() {
  $('onlinePanelTitle').textContent = $('onlineCount').textContent;
  $('onlineDrawerList').replaceChildren(...Array.from($('onlineList').children, item => item.cloneNode(true)));
}

let drawerView = null;
function setDrawer(panel) {
  drawerView = panel;
  document.body.classList.toggle('drawer-open', Boolean(panel));
  $('drawerPanel').hidden = panel === 'online';
  $('drawerPanel').inert = panel !== 'winners';
  $('onlinePanel').hidden = panel !== 'online';
  $('drawerTab').setAttribute('aria-expanded', panel === 'winners');
  $('onlineTab').setAttribute('aria-expanded', panel === 'online');
  if (panel === 'online') renderOnlineDrawer();
  localStorage.setItem('draw-drawer', panel === 'winners' ? '1' : '');
}
$('drawerTab').addEventListener('click', () => setDrawer(drawerView === 'winners' ? null : 'winners'));
$('onlineTab').addEventListener('click', () => setDrawer(drawerView === 'online' ? null : 'online'));
const mobileViewer = window.matchMedia('(max-width: 899px)');
mobileViewer.addEventListener('change', event => {
  if (!event.matches && drawerView === 'online') setDrawer(null);
  if (myName) LobbyUI.render(view.show.game, event.matches);
});
$('viewCeremony').addEventListener('click', () => {
  setDrawer(null);
  Ceremony.open(false);
  $('ceremonyViewport').focus({ preventScroll: true });
});
window.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !drawerView) return;
  const tab = $(drawerView === 'online' ? 'onlineTab' : 'drawerTab');
  setDrawer(null);
  tab.focus({ preventScroll: true });
});
setDrawer(localStorage.getItem('draw-drawer') === '1' ? 'winners' : null);

// 입력창과 하단 여백을 실제 키보드·컴포저 높이에 맞춘다.
const viewer = $('content');
const chatForm = $('chatForm');
new ResizeObserver(() => {
  if (mobileViewer.matches && chatForm.offsetHeight) {
    viewer.style.setProperty('--composer-height', `${chatForm.offsetHeight}px`);
  }
}).observe(chatForm);
if (window.visualViewport) {
  const viewport = window.visualViewport;
  const fitComposer = () => {
    const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
    viewer.style.setProperty('--composer-bottom', `${bottom}px`);
  };
  viewport.addEventListener('resize', fitComposer);
  viewport.addEventListener('scroll', fitComposer);
  fitComposer();
}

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
