const drawio = document.getElementById('drawio');
let savedXml = null;
let pendingXml = null;
let initialized = false;

// ── 부모(content.js)에서 XML 전달받기 ────────────────────────────────────────
window.addEventListener('message', (e) => {
  if (e.data?.type === 'LOAD_DIAGRAM') {
    pendingXml = e.data.xml;
    if (initialized) sendToDrawio({ action: 'load', xml: pendingXml });
  }
});

// ── draw.io postMessage 처리 ─────────────────────────────────────────────────
window.addEventListener('message', (e) => {
  if (e.origin !== 'https://embed.diagrams.net') return;
  let msg;
  try { msg = JSON.parse(e.data); } catch { return; }

  switch (msg.event) {
    case 'init':
      initialized = true;
      sendToDrawio({ action: 'load', xml: pendingXml || '<mxGraphModel/>' });
      break;

    case 'save':
      savedXml = msg.xml;
      // SVG 내보내기 요청 (scale 2 = 고해상도)
      sendToDrawio({ action: 'export', format: 'svg', scale: 2 });
      break;

    case 'export':
      window.parent.postMessage({
        type: 'DIAGRAM_SAVED',
        svg: msg.data,   // data:image/svg+xml;base64,...
        xml: savedXml,
      }, '*');
      break;

    case 'exit':
      window.parent.postMessage({ type: 'EDITOR_CLOSED' }, '*');
      break;
  }
});

function sendToDrawio(data) {
  drawio.contentWindow.postMessage(JSON.stringify(data), '*');
}
