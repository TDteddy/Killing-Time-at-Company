// ============================================================
// main.js — 초기화 + 인증 + 서버 폴링 게임 루프
// ============================================================
'use strict';

const G = { state: null };

(function () {
  // ── 로그인/회원가입 화면 ──
  function showAuth() {
    document.getElementById('auth-screen').style.display = 'flex';
    document.getElementById('game-screen').style.display = 'none';

    document.getElementById('btn-login').onclick = async () => {
      const u = document.getElementById('auth-username').value.trim();
      const p = document.getElementById('auth-password').value;
      if (!u || !p) { alert('아이디와 비밀번호를 입력하세요.'); return; }
      try {
        await API.login(u, p);
        startGame();
      } catch (e) { alert(e.message); }
    };

    document.getElementById('btn-register').onclick = async () => {
      const u = document.getElementById('auth-username').value.trim();
      const p = document.getElementById('auth-password').value;
      if (!u || !p) { alert('아이디와 비밀번호를 입력하세요.'); return; }
      if (u.length < 2) { alert('아이디는 2자 이상이어야 합니다.'); return; }
      if (p.length < 4) { alert('비밀번호는 4자 이상이어야 합니다.'); return; }
      try {
        await API.register(u, p);
        startGame();
      } catch (e) { alert(e.message); }
    };

    // 엔터키
    document.getElementById('auth-password').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') document.getElementById('btn-login').click();
    });
  }

  // ── 게임 시작 ──
  async function startGame() {
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('game-screen').style.display = 'flex';

    // 초기 상태 로드
    try {
      const data = await API.getState();
      G.state = data.state;
      API.userCode = data.userCode;
      API.username = data.username;
    } catch (e) {
      alert('게임 상태 로드 실패: ' + e.message);
      API.clearAuth();
      showAuth();
      return;
    }

    UI.init();
    UI.update();

    // 메인 폴링 루프 (2초마다 서버 상태 갱신)
    setInterval(async () => {
      try {
        const data = await API.getState();
        G.state = data.state;
        UI.update();
      } catch (e) {
        // 네트워크 오류 시 무시 (다음 폴링에서 재시도)
      }
    }, 2000);
  }

  // ── 엔트리 포인트 ──
  if (API.isLoggedIn()) {
    startGame();
  } else {
    showAuth();
  }
})();
