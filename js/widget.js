/**
 * OPPROS Floating Widget Script (widget.js)
 * Permite incrustar un botón flotante y tarjeta de feedback en cualquier web externa
 * Uso: <script src="https://oppros.web.app/widget.js" data-survey="SURVEY_ID"></script>
 */
(function() {
  if (window._opprosWidgetLoaded) return;
  window._opprosWidgetLoaded = true;

  // 1. Obtener configuración del script tag
  var currentScript = document.currentScript || (function() {
    var scripts = document.getElementsByTagName('script');
    for (var i = scripts.length - 1; i >= 0; i--) {
      if (scripts[i].getAttribute('data-survey')) return scripts[i];
    }
    return null;
  })();

  if (!currentScript) {
    console.warn('[OPPROS Widget] No se encontró el atributo data-survey en el script tag.');
    return;
  }

  var surveyId = currentScript.getAttribute('data-survey');
  var ownerUid = currentScript.getAttribute('data-owner') || '';
  var position = currentScript.getAttribute('data-position') || 'bottom-right';
  var primaryColor = currentScript.getAttribute('data-color') || '#6366f1';
  var theme = currentScript.getAttribute('data-theme') || 'light';
  var title = currentScript.getAttribute('data-title') || 'Danos tu opinión';
  var autoOpenMs = parseInt(currentScript.getAttribute('data-auto-open') || '0', 10);
  var extUser = currentScript.getAttribute('data-user') || '';
  var extEmail = currentScript.getAttribute('data-email') || '';
  var extId = currentScript.getAttribute('data-id') || '';

  // Host base URL (donde está alojado embed.html)
  var scriptSrc = currentScript.getAttribute('src') || '';
  var baseUrl = 'https://oppros.web.app';
  if (scriptSrc.indexOf('http') === 0) {
    try {
      var parsedUrl = new URL(scriptSrc);
      baseUrl = parsedUrl.origin;
    } catch(e) {}
  } else if (window.location && window.location.protocol && window.location.protocol.indexOf('http') === 0) {
    baseUrl = window.location.origin;
  }

  // 2. Construir URL del iframe
  var embedParams = new URLSearchParams();
  embedParams.set('id', surveyId);
  if (ownerUid) embedParams.set('owner', ownerUid);
  if (primaryColor) embedParams.set('color', primaryColor.replace('#', ''));
  if (theme) embedParams.set('theme', theme);
  embedParams.set('transparent', 'true');
  embedParams.set('hide_title', 'false');
  embedParams.set('popup', 'true');
  embedParams.set('src', 'widget');
  embedParams.set('auto_submit', 'true');
  try {
    if (window.location && window.location.href) {
      embedParams.set('parent_url', window.location.href);
    }
  } catch(e) {}
  if (extUser) embedParams.set('ext_user', extUser);
  if (extEmail) embedParams.set('ext_email', extEmail);
  if (extId) embedParams.set('ext_id', extId);

  var iframeUrl = baseUrl + '/embed.html?' + embedParams.toString();

  // 3. Inyectar estilos CSS
  var styleEl = document.createElement('style');
  styleEl.id = 'oppros-widget-css';
  var isLeft = position.indexOf('left') !== -1;

  styleEl.textContent = [
    '#oppros-widget-btn {',
    '  position: fixed;',
    '  bottom: 20px;',
    (isLeft ? '  left: 20px;' : '  right: 20px;'),
    '  z-index: 2147483640;',
    '  display: inline-flex;',
    '  align-items: center;',
    '  gap: 8px;',
    '  background: ' + primaryColor + ';',
    '  color: #ffffff;',
    '  border: none;',
    '  border-radius: 9999px;',
    '  padding: 11px 18px;',
    '  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;',
    '  font-size: 14px;',
    '  font-weight: 600;',
    '  cursor: pointer;',
    '  box-shadow: 0 4px 18px rgba(15, 23, 42, 0.2), 0 2px 6px rgba(0, 0, 0, 0.08);',
    '  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s, background 0.2s;',
    '  user-select: none;',
    '}',
    '#oppros-widget-btn:hover {',
    '  transform: translateY(-2px) scale(1.02);',
    '  box-shadow: 0 6px 22px rgba(15, 23, 42, 0.25);',
    '}',
    '#oppros-widget-btn svg {',
    '  width: 18px;',
    '  height: 18px;',
    '  fill: currentColor;',
    '}',
    '#oppros-widget-card {',
    '  position: fixed;',
    '  bottom: 74px;',
    (isLeft ? '  left: 20px;' : '  right: 20px;'),
    '  width: 380px;',
    '  max-width: calc(100vw - 36px);',
    '  max-height: calc(100vh - 100px);',
    '  background: ' + (theme === 'dark' ? '#1e293b' : '#ffffff') + ';',
    '  border-radius: 16px;',
    '  border: 1px solid ' + (theme === 'dark' ? '#334155' : '#e2e8f0') + ';',
    '  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.18), 0 4px 12px rgba(0, 0, 0, 0.08);',
    '  z-index: 2147483641;',
    '  overflow: hidden;',
    '  opacity: 0;',
    '  visibility: hidden;',
    '  transform: translateY(14px) scale(0.96);',
    '  pointer-events: none;',
    '  transition: opacity 0.22s cubic-bezier(0.16, 1, 0.3, 1), transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), visibility 0.22s;',
    '  display: flex;',
    '  flex-direction: column;',
    '}',
    '#oppros-widget-card.open {',
    '  opacity: 1;',
    '  visibility: visible;',
    '  transform: translateY(0) scale(1);',
    '  pointer-events: auto;',
    '}',
    '#oppros-widget-header {',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: space-between;',
    '  padding: 10px 14px 6px;',
    '  border-bottom: 1px solid ' + (theme === 'dark' ? '#334155' : '#f1f5f9') + ';',
    '}',
    '#oppros-widget-header-title {',
    '  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;',
    '  font-size: 12px;',
    '  font-weight: 600;',
    '  color: ' + (theme === 'dark' ? '#94a3b8' : '#64748b') + ';',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 6px;',
    '}',
    '#oppros-widget-close {',
    '  background: none;',
    '  border: none;',
    '  cursor: pointer;',
    '  color: ' + (theme === 'dark' ? '#94a3b8' : '#94a3b8') + ';',
    '  font-size: 16px;',
    '  line-height: 1;',
    '  padding: 4px;',
    '  border-radius: 4px;',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '}',
    '#oppros-widget-close:hover {',
    '  color: ' + (theme === 'dark' ? '#ffffff' : '#0f172a') + ';',
    '}',
    '#oppros-widget-frame {',
    '  width: 100%;',
    '  height: 220px;',
    '  min-height: 140px;',
    '  max-height: calc(100vh - 145px);',
    '  border: none;',
    '  display: block;',
    '  box-sizing: border-box;',
    '}'
  ].join('\n');
  document.head.appendChild(styleEl);

  // 4. Crear elementos DOM
  var btn = document.createElement('button');
  btn.id = 'oppros-widget-btn';
  btn.type = 'button';
  btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/></svg><span>' + title + '</span>';

  var card = document.createElement('div');
  card.id = 'oppros-widget-card';
  card.innerHTML = [
    '<div id="oppros-widget-header">',
    '  <div id="oppros-widget-header-title">',
    '    <span>OPPROS Feedback</span>',
    '  </div>',
    '  <button id="oppros-widget-close" title="Cerrar">&times;</button>',
    '</div>',
    '<iframe id="oppros-widget-frame" src="' + iframeUrl + '" title="Encuesta OPPROS" allowtransparency="true"></iframe>'
  ].join('\n');

  document.body.appendChild(btn);
  document.body.appendChild(card);

  var frame = card.querySelector('#oppros-widget-frame');
  var closeBtn = card.querySelector('#oppros-widget-close');
  var isOpen = false;

  function toggleWidget() {
    isOpen = !isOpen;
    if (isOpen) {
      card.classList.add('open');
      btn.style.transform = 'scale(0.95)';
    } else {
      card.classList.remove('open');
      btn.style.transform = '';
    }
  }

  btn.addEventListener('click', toggleWidget);
  closeBtn.addEventListener('click', function(e) {
    e.stopPropagation();
    isOpen = false;
    card.classList.remove('open');
    btn.style.transform = '';
  });

  // 5. Escuchar eventos postMessage desde embed.html (solo del iframe propio del widget)
  window.addEventListener('message', function(event) {
    if (!event.data || typeof event.data !== 'object') return;
    if (frame && frame.contentWindow && event.source !== frame.contentWindow) return;

    // A. Auto-resize del iframe (con umbral para evitar bucles)
    if (event.data.type === 'oppros:resize') {
      if (event.data.height && frame) {
        var newH = Math.max(140, Math.min(event.data.height + 4, window.innerHeight - 145));
        var curH = parseInt(frame.style.height || '0', 10) || frame.offsetHeight || 0;
        if (Math.abs(newH - curH) >= 3) {
          frame.style.height = newH + 'px';
        }
      }
    }

    // B. Encuesta respondida exitosamente
    if (event.data.type === 'oppros:survey_submitted') {
      try {
        localStorage.setItem('oppros_widget_done_' + surveyId, '1');
      } catch(e) {}

      // Actualizar botón temporalmente
      var span = btn.querySelector('span');
      if (span) span.textContent = '✓ ¡Gracias!';

      // Cerrar tarjeta suavemente tras 2.8 segundos
      setTimeout(function() {
        isOpen = false;
        card.classList.remove('open');
        btn.style.transform = '';
      }, 2800);
    }
  });

  // Auto-open si se configuró
  if (autoOpenMs > 0) {
    var hasAnswered = false;
    try {
      hasAnswered = !!localStorage.getItem('oppros_widget_done_' + surveyId);
    } catch(e) {}

    if (!hasAnswered) {
      setTimeout(function() {
        if (!isOpen) toggleWidget();
      }, autoOpenMs);
    }
  }

  // API global para que la web anfitriona pueda abrirlo programáticamente si desea
  window.OpprosWidget = {
    open: function() { if (!isOpen) toggleWidget(); },
    close: function() { if (isOpen) toggleWidget(); },
    toggle: toggleWidget
  };
})();
