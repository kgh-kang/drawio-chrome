let currentEditUuid = null;
let currentPageId = null;
let editBtn = null;
let pendingPasteUuid = null; // 방금 복사한 다이어그램 UUID

// ── Alt+D 단축키: 편집 모드에서 에디터 열기 ──────────────────────────────────
document.addEventListener('keydown', (e) => {
  if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'd') {
    if (!isEditMode()) return;
    e.preventDefault();
    openEditor(null);
  }
});

// ── 확장 아이콘 클릭 메시지 수신 ────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'OPEN_EDITOR') openEditor(null);
});

// ── 다이어그램 이미지 클릭 → 재편집 ─────────────────────────────────────────
document.addEventListener('click', (e) => {
  if (!isEditMode()) return;

  const img = e.target.closest('img');
  if (!img) return;

  const alt = img.getAttribute('alt') || '';
  const match = alt.match(/^diagram-([0-9a-f-]{36})$/i);
  if (!match) return;

  e.preventDefault();
  e.stopPropagation();

  const uuid = match[1];
  const pageId = getPageId();
  if (!pageId) return;

  chrome.storage.local.get(`diagram-${pageId}-${uuid}`, (data) => {
    const entry = data[`diagram-${pageId}-${uuid}`];
    if (entry?.xml) {
      currentEditUuid = uuid;
      openEditor(entry.xml);
    } else {
      showToast('⚠️ 저장된 XML을 찾을 수 없습니다. 새 다이어그램으로 시작합니다.');
      currentEditUuid = null;
      openEditor(null);
    }
  });
}, true);

// ── 에디터 모달 열기 ──────────────────────────────────────────────────────────
function openEditor(xml) {
  if (document.getElementById('drawio-overlay')) return;

  currentPageId = getPageId();

  // 오버레이
  const overlay = document.createElement('div');
  overlay.id = 'drawio-overlay';
  overlay.style.cssText = `
    position: fixed; inset: 0; z-index: 2147483647;
    background: rgba(0,0,0,0.75);
    display: flex; align-items: center; justify-content: center;
  `;

  // 에디터 박스
  const box = document.createElement('div');
  box.style.cssText = `
    width: 96vw; height: 96vh;
    background: white; border-radius: 8px;
    overflow: hidden;
    box-shadow: 0 24px 80px rgba(0,0,0,0.5);
  `;

  // 확장 페이지 iframe (CSP 무관)
  const iframe = document.createElement('iframe');
  iframe.src = chrome.runtime.getURL('editor.html');
  iframe.style.cssText = 'width:100%; height:100%; border:none; display:block;';

  box.appendChild(iframe);
  overlay.appendChild(box);
  document.body.appendChild(overlay);

  // iframe 로드 완료 후 XML 전달
  iframe.addEventListener('load', () => {
    if (xml) iframe.contentWindow.postMessage({ type: 'LOAD_DIAGRAM', xml }, '*');
  });

  // 에디터에서 오는 메시지 수신
  function onMessage(e) {
    if (!e.data || typeof e.data !== 'object') return;
    if (e.data.type === 'DIAGRAM_SAVED') {
      const { svg, xml } = e.data;
      cleanup(); // 모달 먼저 닫아서 포커스 반환
      setTimeout(() => handleSaved(svg, xml), 150); // 포커스 돌아오길 기다림
    }
    if (e.data.type === 'EDITOR_CLOSED') {
      cleanup();
    }
  }
  window.addEventListener('message', onMessage);

  // ESC로 닫기
  function onKeydown(e) {
    if (e.key === 'Escape') { cleanup(); }
  }
  document.addEventListener('keydown', onKeydown);

  function cleanup() {
    window.removeEventListener('message', onMessage);
    document.removeEventListener('keydown', onKeydown);
    overlay.remove();
  }
}

// ── 저장 처리 ─────────────────────────────────────────────────────────────────
async function handleSaved(svgDataUri, xml) {
  const uuid = currentEditUuid || crypto.randomUUID();
  const pageId = currentPageId || getPageId();

  // 로컬 스토리지에 XML + SVG 저장
  if (pageId) {
    chrome.storage.local.set({
      [`diagram-${pageId}-${uuid}`]: { xml, svg: svgDataUri, updatedAt: Date.now() },
    });
  }

  currentEditUuid = null;

  // SVG → PNG 변환 후 복사 버튼 UI 표시
  try {
    const pngBlob = await svgToPng(svgDataUri);
    showCopyUI(pngBlob, uuid);
  } catch (err) {
    showToast('❌ PNG 변환 오류: ' + err.message);
  }
}

// ── 복사 버튼 UI (클립보드는 실제 클릭 이벤트에서만 동작) ───────────────────
function showCopyUI(pngBlob, uuid) {
  const prev = document.getElementById('drawio-copy-ui');
  if (prev) prev.remove();

  const objectUrl = URL.createObjectURL(pngBlob);

  const ui = document.createElement('div');
  ui.id = 'drawio-copy-ui';
  ui.style.cssText = `
    position: fixed; bottom: 24px; right: 24px; z-index: 2147483647;
    background: white; border-radius: 10px; padding: 12px;
    box-shadow: 0 6px 24px rgba(0,0,0,0.3);
    display: flex; flex-direction: column; gap: 8px;
    max-width: 220px; font-family: sans-serif;
  `;

  const preview = document.createElement('img');
  preview.src = objectUrl;
  preview.style.cssText = 'width:100%; max-height:120px; object-fit:contain; border:1px solid #eee; border-radius:4px;';

  const btn = document.createElement('button');
  btn.textContent = '📋 클립보드에 복사';
  btn.style.cssText = `
    background: #0052cc; color: white; border: none;
    padding: 8px 12px; border-radius: 6px;
    cursor: pointer; font-size: 13px; font-weight: bold;
  `;

  const hint = document.createElement('div');
  hint.textContent = '복사 후 Confluence 에디터에서 Ctrl+V';
  hint.style.cssText = 'font-size: 11px; color: #888; text-align: center;';

  btn.addEventListener('click', async () => {
    try {
      // title 속성에 UUID 포함 (alt보다 Confluence가 보존할 가능성 높음)
      const dataUrl = await blobToDataUrl(pngBlob);
      const html = `<img title="drawio-${uuid}" alt="drawio-${uuid}" src="${dataUrl}" />`;
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'image/png': pngBlob,
        }),
      ]);
      btn.textContent = '✅ 복사됨!';
      btn.style.background = '#00875a';
      pendingPasteUuid = uuid; // Ctrl+V 후 Confluence가 fileid 붙이면 매핑
      setTimeout(() => { pendingPasteUuid = null; }, 10000); // 10초 안에 붙여넣기
      setTimeout(() => { ui.remove(); URL.revokeObjectURL(objectUrl); }, 2500);
    } catch (err) {
      btn.textContent = '❌ ' + err.message;
    }
  });

  const close = document.createElement('button');
  close.textContent = '✕';
  close.style.cssText = `
    position: absolute; top: 6px; right: 8px;
    background: none; border: none; cursor: pointer;
    font-size: 14px; color: #999; line-height: 1;
  `;
  close.addEventListener('click', () => { ui.remove(); URL.revokeObjectURL(objectUrl); });

  ui.appendChild(close);
  ui.appendChild(preview);
  ui.appendChild(btn);
  ui.appendChild(hint);
  document.body.appendChild(ui);

  // 30초 후 자동 제거
  setTimeout(() => { ui.remove(); URL.revokeObjectURL(objectUrl); }, 30000);
}

// ── Blob → data URL 변환 ─────────────────────────────────────────────────────
function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

// ── SVG data URI → PNG Blob 변환 ─────────────────────────────────────────────
function svgToPng(svgDataUri) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1200;
      canvas.height = img.naturalHeight || 800;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        blob ? resolve(blob) : reject(new Error('PNG 변환 실패'));
      }, 'image/png');
    };
    img.onerror = reject;
    img.src = svgDataUri;
  });
}

// ── 편집 모드 감지 ────────────────────────────────────────────────────────────
function isEditMode() {
  return (
    location.href.includes('/edit-v2/') ||
    location.href.includes('editpage.action') ||
    !!document.querySelector('[contenteditable="true"]')
  );
}

// ── 페이지 ID 추출 ────────────────────────────────────────────────────────────
function getPageId() {
  const url = location.href;
  return (
    url.match(/\/pages\/edit-v2\/(\d+)/)?.[1] ||
    url.match(/\/pages\/(\d+)/)?.[1] ||
    url.match(/[?&]pageId=(\d+)/)?.[1] ||
    null
  );
}

// ── 이미지 위 편집 버튼 오버레이 ─────────────────────────────────────────────

function startImageObserver() {
  function processImage(img) {
    if (img.dataset.drawioHooked) return;
    img.dataset.drawioHooked = '1';

    const fileId = img.getAttribute('data-fileid');

    // 방금 복사한 다이어그램이 붙여넣기 된 경우 fileid↔uuid 매핑 저장
    if (fileId && pendingPasteUuid) {
      const uuid = pendingPasteUuid;
      pendingPasteUuid = null;
      img.dataset.drawioUuid = uuid;
      chrome.storage.local.set({ [`fileid-${fileId}`]: uuid });
    }

    // 기존 페이지 로드 시 저장된 매핑 복원
    if (fileId && !img.dataset.drawioUuid) {
      chrome.storage.local.get(`fileid-${fileId}`, (data) => {
        const uuid = data[`fileid-${fileId}`];
        if (uuid) img.dataset.drawioUuid = uuid;
      });
    }

    img.addEventListener('mouseenter', () => showEditBtn(img));
    img.addEventListener('mouseleave', (e) => {
      if (e.relatedTarget === editBtn) return;
      hideEditBtn();
    });
  }

  const observer = new MutationObserver(() => {
    document.querySelectorAll('img').forEach(processImage);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  document.querySelectorAll('img').forEach(processImage);
}

function showEditBtn(img) {
  const uuid = img.dataset.drawioUuid;
  if (!uuid) return;

  if (!editBtn) {
    editBtn = document.createElement('button');
    editBtn.textContent = '✏️ 편집';
    editBtn.style.cssText = `
      position: fixed; z-index: 2147483646;
      background: #0052cc; color: white;
      border: none; border-radius: 4px;
      padding: 4px 10px; font-size: 12px; font-weight: bold;
      cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    `;
    editBtn.addEventListener('mouseleave', hideEditBtn);
    editBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const targetUuid = editBtn.dataset.uuid;
      hideEditBtn();
      const pageId = getPageId();
      chrome.storage.local.get(`diagram-${pageId}-${targetUuid}`, (data) => {
        const entry = data[`diagram-${pageId}-${targetUuid}`];
        currentEditUuid = targetUuid;
        openEditor(entry?.xml || null);
      });
    });
    document.body.appendChild(editBtn);
  }

  const rect = img.getBoundingClientRect();
  editBtn.style.top = (rect.top + 4) + 'px';
  editBtn.style.left = (rect.right - 72) + 'px';
  editBtn.dataset.uuid = uuid;
}

function hideEditBtn() {
  if (editBtn) { editBtn.remove(); editBtn = null; }
}

startImageObserver();

// ── 토스트 알림 ───────────────────────────────────────────────────────────────
function showToast(msg) {
  const prev = document.getElementById('drawio-ext-toast');
  if (prev) prev.remove();

  const el = document.createElement('div');
  el.id = 'drawio-ext-toast';
  el.textContent = msg;
  el.style.cssText = `
    position: fixed; bottom: 28px; right: 28px; z-index: 2147483647;
    background: #172b4d; color: #fff; padding: 12px 20px;
    border-radius: 8px; font-size: 14px; font-family: sans-serif;
    box-shadow: 0 4px 20px rgba(0,0,0,0.35); pointer-events: none;
  `;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}
