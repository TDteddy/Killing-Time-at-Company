// ============================================================
// main.js — 초기화 + 게임 루프
// ============================================================
'use strict';

(function() {
  // 게임 초기화
  G.init();

  // 튜토리얼 (첫 실행)
  if (!G.state.tutorialDone) {
    addLog(G.state, '═══ 원정대 매니저: 텍스트 프론티어 ═══');
    addLog(G.state, '환영합니다, 지휘관! 영웅을 모집하고 원정을 보내 토지를 확보하세요.');
    addLog(G.state, '시작 지급: 보급품 120, 영혼석 1');
    addLog(G.state, '먼저 [영웅단] 탭에서 영웅을 모집하세요!');
    G.state.tutorialDone = true;
  }

  // UI 초기화
  UI.init();

  // 메인 게임 루프 (1초마다)
  setInterval(() => {
    G.tick();
    UI.update();
  }, 1000);

  // 초기 렌더링
  UI.update();

  // 페이지 이탈 시 저장
  window.addEventListener('beforeunload', () => {
    saveGame(G.state);
  });

  // 리셋 버튼
  window.resetGame = function() {
    if (confirm('정말로 모든 데이터를 초기화하시겠습니까? 이 작업은 되돌릴 수 없습니다.')) {
      deleteSave();
      location.reload();
    }
  };
})();
