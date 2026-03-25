// 툴바 아이콘 클릭 → content script에 에디터 열기 요청
// content script가 없으면 자동 주입 후 재시도
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'OPEN_EDITOR' });
  } catch {
    // 확장 리로드 후 탭 새로고침 없이도 동작하도록 재주입
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
      await chrome.tabs.sendMessage(tab.id, { type: 'OPEN_EDITOR' });
    } catch (err) {
      console.error('content script 주입 실패:', err);
    }
  }
});
