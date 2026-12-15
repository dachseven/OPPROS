// ============================================================
// admin.js — Admin login con Google, panel, análisis
// ============================================================

import { loginWithGoogle, logoutUser, onUserChange, currentUser, isAdmin, db, fetchHeroSurveyConfigFromDb, saveHeroSurveyConfigToDb } from './firebase-config.js';
import { getAllSurveysAdmin, getSurveyById, hexToRgb, showScreen } from './data.js';
import { t } from './i18n.js?v=3';
import { doc, setDoc, collection, getDocs, deleteDoc, arrayUnion }
  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

export let isLoggedIn = false;

// Escuchar cambios de auth
onUserChange(user => {
  if (user && isAdmin()) {
    isLoggedIn = true;
    if (document.getElementById('login-screen')?.classList.contains('active')) {
      showScreen('admin-screen');
      renderAdmin();
    }
  } else {
    isLoggedIn = false;
  }
});

// ============================================================
// LOGIN / LOGOUT
// ============================================================

export async function doLogin() {
  try {
    document.getElementById('login-error').style.display = 'none';
    const user = await loginWithGoogle();
    if (!isAdmin()) {
      await logoutUser();
      document.getElementById('login-error').textContent = 'Esta cuenta no tiene permisos de administrador.';
      document.getElementById('login-error').style.display = 'block';
      return;
    }
    isLoggedIn = true;
    showScreen('admin-screen');
    renderAdmin();
  } catch (e) {
    document.getElementById('login-error').textContent = 'Error al iniciar sesión. Intenta de nuevo.';
    document.getElementById('login-error').style.display = 'block';
  }
}

export async function doLogout() {
  await logoutUser();
  isLoggedIn = false;
  showScreen('home-screen');
  if (window.renderHomeScreen) window.renderHomeScreen();
}

// ============================================================
// NAV
// ============================================================

export function adminNav(section, btn) {
  document.querySelectorAll('.sidebar-item').forEach(s => s.classList.remove('active'));
  if (btn) btn.classList.add('active');
  document.querySelectorAll('.admin-section').forEach(s => s.classList.remove('active'));
  const el = document.getElementById('admin-' + section);
  if (el) el.classList.add('active');
  if (section === 'overview') renderOverview();
  if (section === 'surveys') renderAdminSurveys();
  if (section === 'embed-test') renderAdminEmbedTest();
  if (section === 'hero') renderAdminHero();
  if (section === 'theme') renderAdminThemeSettings();
}

export async function renderAdmin() {
  const u = currentUser();
  if (u) {
    const navLogo = document.querySelector('#admin-screen nav .nav-logo');
    if (navLogo) navLogo.title = u.email;
    if (!document.getElementById('admin-avatar')) {
      const avatar = document.createElement('img');
      avatar.id = 'admin-avatar';
      avatar.src = u.photoURL || '';
      avatar.style.cssText = 'width:32px;height:32px;border-radius:50%;object-fit:cover;margin-left:8px';
      document.querySelector('#admin-screen nav').appendChild(avatar);
    }
  }
  renderOverview();
  renderAdminSurveys();
}

// ============================================================
// OVERVIEW — El admin NO accede a respuestas individuales.
// Solo se muestran conteos estructurales (encuestas, preguntas, estados).
// ============================================================
async function renderOverview() {
  const surveys = await getAllSurveysAdmin();
  const active = surveys.filter(s => s.status === 'active').length;
  const closed = surveys.filter(s => s.status === 'closed').length;
  const totalQ = surveys.reduce((a, b) => a + b.questions.length, 0);

  document.getElementById('overview-stats').innerHTML = `
    <div class="stat-card"><div class="stat-label">${t('admin.totalSurveys')}</div><div class="stat-value">${surveys.length}</div><div class="stat-sub">${active} ${t('status.active')}</div></div>
    <div class="stat-card"><div class="stat-label">${t('admin.activeSurveys')}</div><div class="stat-value">${active}</div></div>
    <div class="stat-card"><div class="stat-label">${t('admin.totalQuestions')}</div><div class="stat-value">${totalQ}</div></div>
    <div class="stat-card"><div class="stat-label">${t('admin.closedSurveys')}</div><div class="stat-value">${closed}</div></div>
  `;

  // Las respuestas son privadas del creador — el admin no las ve
  const activity = document.getElementById('recent-activity');
  if (activity) {
    activity.innerHTML = `<p class="text-muted" style="display:flex;align-items:center;gap:6px">
      <i class="ti ti-lock"></i> ${t('admin.privateNotice')}
    </p>`;
  }
}

// ============================================================
// ADMIN SURVEYS LIST — solo lectura de estructura + eliminar
// Las respuestas, stats y CSV son EXCLUSIVOS del creador/encuestador.
// ============================================================
const Q_TYPE_LABELS = {
  text:'Texto corto', textarea:'Texto largo', single:'Única opción', multi:'Múltiple',
  slider:'Deslizable', rating:'Calificación', nps:'NPS', number:'Número',
  date:'Fecha', time:'Hora', email:'Email', image_choice:'Imagen',
  matrix:'Matriz', ranking:'Ranking', dropdown:'Desplegable', yes_no:'Sí/No', quiz:'Test/Quiz',
  likert:'Escala Likert', probabilidad:'Escala Probabilidad'
};

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function renderAdminSurveys() {
  const surveys = await getAllSurveysAdmin();
  const container = document.getElementById('admin-surveys-list');
  if (!surveys.length) {
    container.innerHTML = '<p class="text-muted">No hay encuestas en la plataforma.</p>';
    return;
  }

  container.innerHTML = surveys.map(s => {
    const st = { active: 'active', draft: 'draft', closed: 'closed' }[s.status] || 'draft';
    const stl = { active: 'Activa', draft: 'Borrador', closed: 'Cerrada' }[s.status] || 'Borrador';
    const owner = escapeHtml(s.ownerName || s.ownerId || 'Usuario desconocido');
    const ownerUid = s._ownerId || s.ownerId || '';
    const safeTitle = escapeHtml(s.title);
    const safeDesc = escapeHtml(s.description || 'Sin descripción');

    const questionsHTML = s.questions?.length
      ? `<div style="margin-top:12px;border-top:1px solid var(--border);padding-top:12px">
          <div style="font-size:12px;font-weight:600;color:var(--text2);margin-bottom:8px">
            <i class="ti ti-list"></i> ${s.questions.length} pregunta(s) — <span style="font-weight:400;color:var(--text3)">solo estructura, sin respuestas</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${s.questions.map((q, i) => {
              let optsSummary = '';
              if (['single','multi','dropdown'].includes(q.type) && q.options?.length) {
                optsSummary = `<div style="margin-top:3px;display:flex;flex-wrap:wrap;gap:4px">
                  ${q.options.map(o => `<span style="font-size:11px;background:var(--surface2);border:1px solid var(--border);border-radius:4px;padding:1px 6px">${escapeHtml(o)}</span>`).join('')}
                </div>`;
              } else if (q.type === 'quiz' && q.quizOpts?.length) {
                optsSummary = `<div style="margin-top:3px;display:flex;flex-wrap:wrap;gap:4px">
                  ${q.quizOpts.map(o => `<span style="font-size:11px;background:#EEF2FF;border:1px solid #C7D2FE;border-radius:4px;padding:1px 6px;color:#4338CA">${escapeHtml(o.label)} (${o.points}pts)</span>`).join('')}
                </div>`;
              } else if (q.type === 'rating') {
                optsSummary = `<span style="font-size:11px;color:var(--text3)">★ ${q.stars || 5} estrellas</span>`;
              } else if (q.type === 'slider') {
                optsSummary = `<span style="font-size:11px;color:var(--text3)">${q.sliderMin ?? 0} → ${q.sliderMax ?? 100}</span>`;
              }
              return `<div style="padding:8px 10px;background:var(--surface2);border-radius:6px;border-left:3px solid var(--primary)">
                <div style="display:flex;align-items:center;gap:6px">
                  <span style="font-size:11px;font-weight:700;color:var(--text3)">P${i+1}</span>
                  <span style="font-size:13px;flex:1">${escapeHtml(q.text || '(sin texto)')}</span>
                  <span style="font-size:11px;background:var(--surface);border:1px solid var(--border);border-radius:4px;padding:1px 6px;white-space:nowrap">${Q_TYPE_LABELS[q.type] || q.type}</span>
                  ${q.required ? '<span style="font-size:11px;color:#DC2626">*</span>' : ''}
                </div>
                ${optsSummary}
              </div>`;
            }).join('')}
          </div>
        </div>`
      : '<p class="text-muted" style="font-size:12px;margin-top:8px">Sin preguntas.</p>';

    // Solo acción disponible para el admin: eliminar.
    // Stats, respuestas y CSV son exclusivos del creador.
    return `<div class="analysis-card" style="margin-bottom:1rem">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap">
        <div style="flex:1;min-width:200px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px">
            <h3 style="margin:0">${safeTitle}</h3>
            <span class="badge ${st}">${stl}</span>
            ${s.isQuiz ? '<span class="badge" style="background:#EDE9FE;color:#6D28D9"><i class="ti ti-trophy"></i> Quiz</span>' : ''}
          </div>
          <p class="q-meta" style="margin:2px 0">${safeDesc}</p>
          <div style="font-size:12px;color:var(--text3);margin-top:4px">
            <i class="ti ti-user"></i> ${owner}
            ${s.createdAt ? ` · Creada ${new Date(s.createdAt).toLocaleDateString('es')}` : ''}
            <span style="margin-left:8px;background:#FEF3C7;color:#92400E;border-radius:4px;padding:1px 7px;font-size:11px">
              <i class="ti ti-lock"></i> Respuestas privadas del creador
            </span>
          </div>
        </div>
        <button class="btn-sm danger"
          onclick="deleteSurveyFromAdmin('${s.id}','${ownerUid}',${JSON.stringify(s.title).replace(/'/g,"\\'")})"
          title="Eliminar encuesta de la plataforma">
          <i class="ti ti-trash"></i> Eliminar
        </button>
      </div>
      ${questionsHTML}
    </div>`;
  }).join('');
}

// ============================================================
// ELIMINAR ENCUESTA DESDE ADMIN
// 1. Borra todas las respuestas (subcolección)
// 2. Borra el documento de la encuesta
// 3. Deja una notificación en users/{ownerUid} para que el
//    encuestador la vea al entrar a su perfil/panel.
// ============================================================
export async function deleteSurveyFromAdmin(surveyId, ownerUid, surveyTitle) {
  const reason = prompt(
    `¿Eliminar la encuesta "${surveyTitle || 'Sin título'}" de la plataforma?\n\nIngresá el motivo o justificación para la casilla de notificaciones del usuario:`,
    'Incumplimiento de las normas de la comunidad'
  );
  if (reason === null) return; // Cancelado por el admin

  const cleanReason = reason.trim() || 'Incumplimiento de las normas de la comunidad';

  try {
    if (ownerUid) {
      // 1. Borrar todas las respuestas de la subcolección
      const responsesSnap = await getDocs(
        collection(db, 'users', ownerUid, 'surveys', surveyId, 'responses')
      );
      await Promise.all(responsesSnap.docs.map(d => deleteDoc(d.ref)));

      // 2. Borrar todo el feedback anónimo de la subcolección
      const feedbackSnap = await getDocs(
        collection(db, 'users', ownerUid, 'surveys', surveyId, 'feedback')
      );
      await Promise.all(feedbackSnap.docs.map(d => deleteDoc(d.ref)));

      // 3. Borrar el documento principal de la encuesta
      await deleteDoc(doc(db, 'users', ownerUid, 'surveys', surveyId));

      // 4. Registrar notificación en la casilla del perfil del encuestador
      const notification = {
        id: 'notif_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        type: 'survey_deleted_by_admin',
        surveyId,
        surveyTitle: surveyTitle || 'Sin título',
        reason: cleanReason,
        message: `Tu encuesta "${surveyTitle || 'Sin título'}" fue eliminada por el administrador. Motivo: ${cleanReason}`,
        timestamp: Date.now(),
        read: false
      };

      await setDoc(
        doc(db, 'users', ownerUid),
        { adminNotifications: arrayUnion(notification) },
        { merge: true }
      );
    }

    // Refrescar vistas y caches
    if (window.renderAdmin) await renderAdmin();
    if (window.renderHomeScreen) window.renderHomeScreen();
    const me = currentUser ? currentUser() : null;
    if (me && window.renderProfileScreen) window.renderProfileScreen(me.uid);

    const toast = document.createElement('div');
    toast.textContent = `✓ Encuesta "${surveyTitle || 'Sin título'}" eliminada correctamente y notificación enviada.`;
    toast.style.cssText = `
      position:fixed;bottom:24px;right:24px;z-index:9999;
      background:#059669;color:#fff;padding:12px 20px;
      border-radius:8px;font-size:14px;font-weight:500;
      box-shadow:0 4px 12px rgba(0,0,0,.2);
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);

  } catch (e) {
    console.error('Error al eliminar encuesta desde admin:', e);
    alert('Error al eliminar: ' + e.message);
  }
}

// ============================================================
// NOTIFICACIONES PARA EL ENCUESTADOR
// Llamar esta función al cargar el panel/perfil del encuestador.
// Lee users/{uid}.adminNotifications y muestra un banner si hay
// notificaciones no leídas, luego las marca como leídas.
// ============================================================
export async function checkAdminNotifications() {
  const u = currentUser();
  if (!u) return;

  try {
    const { getDoc } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
    const userSnap = await getDoc(doc(db, 'users', u.uid));
    if (!userSnap.exists()) return;

    const notifications = userSnap.data().adminNotifications || [];
    const unread = notifications.filter(n => !n.read);
    if (!unread.length) return;

    // Mostrar banner por cada notificación no leída
    unread.forEach(n => {
      const banner = document.createElement('div');
      banner.innerHTML = `
        <div style="display:flex;align-items:flex-start;gap:12px">
          <i class="ti ti-alert-triangle" style="font-size:20px;color:#DC2626;flex-shrink:0;margin-top:2px"></i>
          <div style="flex:1">
            <div style="font-weight:600;margin-bottom:4px">Aviso del administrador</div>
            <div style="font-size:14px">${n.message}</div>
            <div style="font-size:12px;color:var(--text3);margin-top:4px">${new Date(n.timestamp).toLocaleString('es')}</div>
          </div>
          <button onclick="this.closest('.admin-notification-banner').remove()"
            style="background:none;border:none;cursor:pointer;font-size:18px;color:var(--text3);padding:0;line-height:1">×</button>
        </div>
      `;
      banner.className = 'admin-notification-banner';
      banner.style.cssText = `
        position:fixed;top:16px;right:16px;z-index:9998;
        background:#FEF2F2;border:1.5px solid #FECACA;
        border-radius:10px;padding:16px 18px;
        max-width:380px;width:90vw;
        box-shadow:0 4px 16px rgba(220,38,38,.15);
        animation:fadeIn .3s ease;
      `;
      document.body.appendChild(banner);
    });

    // Marcar todas como leídas
    const updatedNotifications = notifications.map(n => ({ ...n, read: true }));
    await setDoc(
      doc(db, 'users', u.uid),
      { adminNotifications: updatedNotifications },
      { merge: true }
    );

  } catch (e) {
    console.error('Error al leer notificaciones admin:', e);
  }
}

// ============================================================
// SIMULADOR Y TEST DE EMBEBIDO (EXCLUSIVO SUPERADMIN)
// ============================================================
export async function renderAdminEmbedTest() {
  if (!isAdmin()) {
    alert('Acceso restringido: Solo el Superadmin puede acceder a esta sección.');
    showScreen('home-screen');
    return;
  }

  const container = document.getElementById('admin-embed-test');
  if (!container) return;

  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:center;padding:40px;color:var(--text3)">
      <i class="ti ti-loader" style="font-size:24px;animation:spin 1s linear infinite;margin-right:10px"></i> Cargando simulador...
    </div>
  `;

  const surveys = await getAllSurveysAdmin();
  if (!surveys || !surveys.length) {
    container.innerHTML = `
      <div class="page-title"><i class="ti ti-code"></i> Test de Embebido</div>
      <p class="text-muted" style="margin-top:1rem">No hay encuestas disponibles en la base de datos para probar.</p>
    `;
    return;
  }

  container.innerHTML = `
    <div class="page-title" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <i class="ti ti-code" style="color:var(--primary)"></i> Laboratorio de Pruebas: Embebido & Widget
      <span style="background:rgba(99,102,241,0.12);color:var(--primary);font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px">EXCLUSIVO SUPERADMIN</span>
    </div>
    <div class="page-subtitle" style="margin-bottom:1.25rem">
      Entorno seguro de simulación para probar cómo se comportan los iframes y el widget flotante con cualquier encuesta en sitios externos.
    </div>

    <!-- PANEL DE CONTROL DEL TEST -->
    <div style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:16px;margin-bottom:1.5rem">
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:14px;align-items:flex-end">
        <div>
          <label class="form-label" style="font-size:12px;font-weight:600"><i class="ti ti-clipboard-list"></i> Encuesta para probar:</label>
          <select id="admin-test-survey-select" class="form-input" style="font-size:13px;padding:8px 10px">
            ${surveys.map(s => `
              <option value="${s.id}" data-owner="${s._ownerId||s.ownerId||''}">
                ${s.title || 'Sin título'} (${s.questions?.length || 0} preg) — ${s.status}
              </option>
            `).join('')}
          </select>
        </div>

        <div>
          <label class="form-label" style="font-size:12px;font-weight:600"><i class="ti ti-palette"></i> Color primario:</label>
          <div style="display:flex;align-items:center;gap:6px">
            <input type="color" id="admin-test-color" value="#6366f1" style="width:36px;height:36px;border:none;background:none;cursor:pointer;border-radius:6px">
            <span id="admin-test-color-val" style="font-size:12px;font-family:monospace;font-weight:600">#6366f1</span>
          </div>
        </div>

        <div>
          <label class="form-label" style="font-size:12px;font-weight:600"><i class="ti ti-sun-moon"></i> Tema visual:</label>
          <select id="admin-test-theme" class="form-input" style="font-size:13px;padding:8px 10px">
            <option value="light">Claro (Light)</option>
            <option value="dark">Oscuro (Dark)</option>
          </select>
        </div>

        <div>
          <label class="form-label" style="font-size:12px;font-weight:600"><i class="ti ti-device-desktop"></i> Ancho del contenedor:</label>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn-sm active" id="btn-w-mobile" onclick="setAdminTestWidth('360px', this)" title="Móvil (360px)"><i class="ti ti-device-mobile"></i> 360px</button>
            <button type="button" class="btn-sm" id="btn-w-tablet" onclick="setAdminTestWidth('540px', this)" title="Tablet (540px)"><i class="ti ti-device-tablet"></i> 540px</button>
            <button type="button" class="btn-sm" id="btn-w-full" onclick="setAdminTestWidth('100%', this)" title="100% Ancho"><i class="ti ti-arrows-maximize"></i> 100%</button>
          </div>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:16px;margin-top:14px;padding-top:12px;border-top:1px solid var(--border);font-size:13px;align-items:center">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
          <input type="checkbox" id="admin-test-transparent" checked>
          <span>Fondo transparente</span>
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
          <input type="checkbox" id="admin-test-hidetitle">
          <span>Ocultar título</span>
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
          <input type="checkbox" id="admin-test-oneshot" checked>
          <span>Envío en 1 clic (1 preg)</span>
        </label>
        <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn-primary-sm" onclick="reloadAdminTestIframe()">
            <i class="ti ti-refresh"></i> Recargar iFrame
          </button>
          <button type="button" class="btn-sm" onclick="launchAdminWidgetLive()" style="background:#10b981;color:white;border:none">
            <i class="ti ti-message-dots"></i> Probar Widget Flotante Aquí
          </button>
          <a id="admin-test-open-link" href="#" target="_blank" class="btn-sm" style="display:inline-flex;align-items:center;gap:4px">
            <i class="ti ti-external-link"></i> Abrir directo
          </a>
        </div>
      </div>
    </div>

    <!-- CONTENEDOR DE LA SIMULACIÓN VISUAL -->
    <div style="display:grid;grid-template-columns:1fr 320px;gap:20px;align-items:flex-start">
      <!-- ÁREA DE SIMULACIÓN DE SITIO EXTERNO -->
      <div style="background:var(--surface2);border:2px dashed var(--border);border-radius:16px;padding:24px;min-height:380px;display:flex;flex-direction:column;align-items:center;position:relative">
        <div style="font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:1px;margin-bottom:14px;display:flex;align-items:center;gap:6px">
          <i class="ti ti-browser"></i> Simulación de página web externa
        </div>

        <div id="admin-test-viewport" style="width:360px;max-width:100%;transition:width 0.25s ease;box-shadow:0 8px 30px rgba(0,0,0,0.08);border-radius:12px;overflow:hidden;background:var(--bg)">
          <iframe id="admin-test-iframe" src="" style="width:100%;min-height:220px;border:none;display:block" allowtransparency="true"></iframe>
        </div>
      </div>

      <!-- CONSOLA DE EVENTOS EN TIEMPO REAL -->
      <div style="background:#0f172a;border-radius:14px;color:#f8fafc;padding:14px;font-family:Consolas, monospace;font-size:11.5px;min-height:380px;display:flex;flex-direction:column;box-shadow:0 8px 24px rgba(0,0,0,0.15)">
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #334155;padding-bottom:8px;margin-bottom:10px">
          <span style="color:#38bdf8;font-weight:700;display:flex;align-items:center;gap:6px">
            <i class="ti ti-terminal-2"></i> Log de Eventos (Live)
          </span>
          <button type="button" onclick="clearAdminTestLogs()" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:11px" title="Limpiar log">
            <i class="ti ti-trash"></i>
          </button>
        </div>
        <div id="admin-test-logs" style="flex:1;overflow-y:auto;max-height:300px;display:flex;flex-direction:column;gap:6px;line-height:1.4">
          <div style="color:#64748b">> Esperando eventos del iframe o widget...</div>
        </div>
        <div style="border-top:1px solid #1e293b;padding-top:8px;margin-top:8px;font-size:10.5px;color:#64748b">
          Captura eventos 'oppros:resize' y 'oppros:survey_submitted' vía postMessage.
        </div>
      </div>
    </div>
  `;

  // Attach change listeners
  const select = document.getElementById('admin-test-survey-select');
  const colorInput = document.getElementById('admin-test-color');
  const themeSelect = document.getElementById('admin-test-theme');
  const transparentCb = document.getElementById('admin-test-transparent');
  const hideTitleCb = document.getElementById('admin-test-hidetitle');
  const autoSubmitCb = document.getElementById('admin-test-oneshot');

  if (colorInput) {
    colorInput.addEventListener('input', () => {
      const valEl = document.getElementById('admin-test-color-val');
      if (valEl) valEl.textContent = colorInput.value;
      window.reloadAdminTestIframe();
    });
  }
  if (select) select.addEventListener('change', window.reloadAdminTestIframe);
  if (themeSelect) themeSelect.addEventListener('change', window.reloadAdminTestIframe);
  if (transparentCb) transparentCb.addEventListener('change', window.reloadAdminTestIframe);
  if (hideTitleCb) hideTitleCb.addEventListener('change', window.reloadAdminTestIframe);
  if (autoSubmitCb) autoSubmitCb.addEventListener('change', window.reloadAdminTestIframe);

  window.reloadAdminTestIframe();
}

window.setAdminTestWidth = function(width, btn) {
  document.querySelectorAll('#btn-w-mobile, #btn-w-tablet, #btn-w-full').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  const vp = document.getElementById('admin-test-viewport');
  if (vp) vp.style.width = width;
};

window.reloadAdminTestIframe = function() {
  const select = document.getElementById('admin-test-survey-select');
  if (!select) return;
  const surveyId = select.value;
  const selectedOpt = select.options[select.selectedIndex];
  const ownerUid = selectedOpt ? selectedOpt.getAttribute('data-owner') : '';
  const color = document.getElementById('admin-test-color')?.value?.replace('#', '') || '6366f1';
  const theme = document.getElementById('admin-test-theme')?.value || 'light';
  const isTransparent = document.getElementById('admin-test-transparent')?.checked !== false;
  const isHideTitle = document.getElementById('admin-test-hidetitle')?.checked === true;
  const isAutoSubmit = document.getElementById('admin-test-oneshot')?.checked !== false;

  let url = `${window.location.origin}/embed.html?id=${surveyId}`;
  if (ownerUid) url += `&owner=${ownerUid}`;
  if (color) url += `&color=${color}`;
  if (theme !== 'light') url += `&theme=${theme}`;
  if (isTransparent) url += `&transparent=true`;
  if (isHideTitle) url += `&hide_title=true`;
  if (!isAutoSubmit) url += `&auto_submit=false`;

  const iframe = document.getElementById('admin-test-iframe');
  if (iframe) iframe.src = url;

  const openLink = document.getElementById('admin-test-open-link');
  if (openLink) openLink.href = url;

  if (window.addAdminTestLog) window.addAdminTestLog(`> iFrame cargado: ${url}`);
};

window.launchAdminWidgetLive = function() {
  const select = document.getElementById('admin-test-survey-select');
  if (!select) return;
  const surveyId = select.value;
  const selectedOpt = select.options[select.selectedIndex];
  const ownerUid = selectedOpt ? selectedOpt.getAttribute('data-owner') : '';
  const color = document.getElementById('admin-test-color')?.value || '#6366f1';

  // Remover widget anterior si existe
  const oldBtn = document.getElementById('oppros-widget-btn');
  if (oldBtn) oldBtn.remove();
  const oldCard = document.getElementById('oppros-widget-card');
  if (oldCard) oldCard.remove();
  const oldScript = document.getElementById('injected-oppros-widget-script');
  if (oldScript) oldScript.remove();
  window._opprosWidgetLoaded = false;

  const script = document.createElement('script');
  script.id = 'injected-oppros-widget-script';
  script.src = `${window.location.origin}/widget.js`;
  script.setAttribute('data-survey', surveyId);
  if (ownerUid) script.setAttribute('data-owner', ownerUid);
  script.setAttribute('data-color', color);
  script.setAttribute('data-position', 'bottom-right');
  script.setAttribute('data-title', '💬 Probar Widget');

  document.body.appendChild(script);
  if (window.addAdminTestLog) window.addAdminTestLog(`> Widget flotante inyectado en pantalla (esquina inferior derecha) con encuesta: ${surveyId}`);
};

window.addAdminTestLog = function(msg) {
  const logs = document.getElementById('admin-test-logs');
  if (!logs) return;
  const time = new Date().toLocaleTimeString('es');
  const row = document.createElement('div');
  row.style.wordBreak = 'break-all';
  row.innerHTML = `<span style="color:#64748b">[${time}]</span> ${msg}`;
  logs.appendChild(row);
  logs.scrollTop = logs.scrollHeight;
};

window.clearAdminTestLogs = function() {
  const logs = document.getElementById('admin-test-logs');
  if (logs) logs.innerHTML = '<div style="color:#64748b">> Log limpiado.</div>';
};

// Escuchar eventos postMessage desde embed.html
window.addEventListener('message', function(e) {
  if (!e.data || typeof e.data !== 'object') return;
  if (e.data.type === 'oppros:resize') {
    const iframe = document.getElementById('admin-test-iframe');
    if (iframe && e.data.height) {
      iframe.style.height = e.data.height + 'px';
    }
    if (window.addAdminTestLog) {
      window.addAdminTestLog(`<span style="color:#38bdf8">oppros:resize</span> -> Altura auto-ajustada a <strong style="color:#10b981">${e.data.height}px</strong>`);
    }
  } else if (e.data.type === 'oppros:survey_submitted') {
    if (window.addAdminTestLog) {
      window.addAdminTestLog(`<span style="color:#22c55e">✓ oppros:survey_submitted</span> -> Encuesta: ${e.data.surveyId} | ID respuesta: ${e.data.responseId}`);
    }
  }
});

// ============================================================
// ADMIN HERO SURVEY CONFIGURATION
// ============================================================
// ADMIN HERO SURVEY MANAGER
// ============================================================
let _adminHeroSurveysCache = [];
let _heroPoolIds = [];
let _lastHeroAdminContainer = null;

export async function renderAdminHero(targetContainer = null) {
  const container = targetContainer || document.getElementById('admin-hero') || document.getElementById('profile-admin-hero-container');
  if (!container) return;
  _lastHeroAdminContainer = container;

  container.innerHTML = `
    <div style="text-align:center;padding:3rem;color:var(--text3)">
      <div class="spinner" style="margin:0 auto 1rem"></div>
      <p>Cargando lista de encuestas del servidor...</p>
    </div>
  `;

  try {
    const [config, allSurveys] = await Promise.all([
      fetchHeroSurveyConfigFromDb(),
      getAllSurveysAdmin()
    ]);
    _adminHeroSurveysCache = allSurveys || [];

    const activeConfig = config || {
      mode: 'random',
      guestSurveyId: '',
      loggedSurveyId: '',
      pool: []
    };

    const publicActiveSurveys = _adminHeroSurveysCache.filter(s => s.status === 'active');

    const optionsHtml = publicActiveSurveys.map(s => {
      const qCount = s.questions?.length || 0;
      const firstQType = s.questions?.[0]?.type || 'sin preguntas';
      const label = `${escapeHtml(s.title)} (${qCount} preg, 1a: ${firstQType}) [${s.id}]`;
      return `<option value="${s.id}">${label}</option>`;
    }).join('');

    _heroPoolIds = Array.isArray(activeConfig.pool) ? [...activeConfig.pool] : [];

    container.innerHTML = `
      <div class="page-title">Encuestas de la Portada (Hero)</div>
      <div class="page-subtitle">
        Definí la lista exacta de encuestas que van a ir apareciendo y rotando en la portada principal del sitio.
        Podés agregar las que quieras escribiendo su ID o seleccionándolas de tus encuestas activas, reordenarlas o eliminarlas.
      </div>

      <div id="admin-hero-alert" style="display:none;margin-bottom:1.5rem;padding:12px 16px;border-radius:var(--radius);font-size:13.5px;font-weight:600"></div>

      <!-- CARD 1: FORMULARIO DE AGREGADO -->
      <div class="analysis-card" style="margin-bottom:1.5rem">
        <h3 style="margin-bottom:1rem;display:flex;align-items:center;gap:8px">
          <i class="ti ti-plus" style="color:var(--primary)"></i> Agregar Encuesta a la Lista
        </h3>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:16px;margin-bottom:1rem">
          <!-- A: Escribir o pegar ID manual -->
          <div style="background:var(--surface2);padding:14px;border-radius:10px;border:1px solid var(--border)">
            <label class="form-label" style="font-size:12.5px;font-weight:700;margin-bottom:6px">
              <i class="ti ti-writing"></i> 1. Escribir o pegar ID de encuesta:
            </label>
            <div style="display:flex;gap:6px">
              <input type="text" class="form-input" id="admin-hero-manual-id" placeholder="Pegá o escribí un ID (ej: abc123xyz)" style="font-family:monospace;font-size:12.5px;flex:1">
              <button class="btn-sm primary" type="button" onclick="addManualSurveyToHeroPool()" style="white-space:nowrap">
                <i class="ti ti-plus"></i> Agregar ID
              </button>
            </div>
            <p style="font-size:11px;color:var(--text3);margin:5px 0 0">
              Podés pegar cualquier ID de encuesta pública que quieras sumar a la rotación.
            </p>
          </div>

          <!-- B: Seleccionar de existentes -->
          <div style="background:var(--surface2);padding:14px;border-radius:10px;border:1px solid var(--border)">
            <label class="form-label" style="font-size:12.5px;font-weight:700;margin-bottom:6px">
              <i class="ti ti-list"></i> 2. O seleccionar de encuestas activas:
            </label>
            <div style="display:flex;gap:6px">
              <select class="form-select" id="admin-hero-pool-add-select" style="font-size:12.5px;flex:1">
                <option value="">-- Seleccionar encuesta --</option>
                ${optionsHtml}
              </select>
              <button class="btn-sm" type="button" onclick="addSurveyToHeroPool()" style="white-space:nowrap">
                <i class="ti ti-plus"></i> Agregar
              </button>
            </div>
            <p style="font-size:11px;color:var(--text3);margin:5px 0 0">
              Elegí una encuesta de la lista desplegable y pulsá "Agregar".
            </p>
          </div>
        </div>

        <div style="display:flex;gap:8px;padding-top:10px;border-top:1px solid var(--border);flex-wrap:wrap;align-items:center">
          <span style="font-size:12px;color:var(--text3);font-weight:600">Acciones rápidas:</span>
          <button class="btn-sm" type="button" onclick="populateAdminHeroPoolFromPublic()">
            <i class="ti ti-list-check"></i> Cargar todas las públicas (${publicActiveSurveys.length})
          </button>
          <button class="btn-sm" type="button" onclick="clearHeroPool()" style="color:var(--danger);border-color:var(--danger)">
            <i class="ti ti-trash"></i> Vaciar toda la lista
          </button>
        </div>
      </div>

      <!-- CARD 2: LISTA DE ENCUESTAS CONFIGURADAS -->
      <div class="analysis-card" style="margin-bottom:1.5rem">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem;flex-wrap:wrap;gap:8px">
          <h3 style="margin:0;display:flex;align-items:center;gap:8px">
            <i class="ti ti-arrows-shuffle" style="color:var(--primary)"></i> Encuestas en Rotación
          </h3>
          <span id="admin-hero-pool-count" style="font-size:13px;font-weight:700;color:var(--primary);background:var(--surface2);padding:4px 10px;border-radius:12px">
            ${_heroPoolIds.length} encuesta(s)
          </span>
        </div>

        <p style="font-size:12.5px;color:var(--text2);margin-bottom:12px">
          Estas son las encuestas que se mostrarán en la portada. Solo aparecerán las que tengas en esta lista.
        </p>

        <!-- Contenedor dinámico de chips/tarjetas -->
        <div id="admin-hero-pool-chips" style="display:flex;flex-direction:column;gap:8px;margin-bottom:1.25rem"></div>

        <input type="hidden" id="admin-hero-pool" value="${escapeHtml(JSON.stringify(_heroPoolIds))}">

        <!-- MODO DE VISUALIZACIÓN -->
        <div style="border-top:1px solid var(--border);padding-top:1.25rem;margin-top:1rem">
          <label style="font-size:13px;font-weight:700;display:block;margin-bottom:8px">
            <i class="ti ti-adjustments"></i> Modo de visualización:
          </label>
          <div style="display:flex;gap:20px;flex-wrap:wrap">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13.5px;font-weight:600">
              <input type="radio" name="admin-hero-mode" value="random" ${activeConfig.mode !== 'single' ? 'checked' : ''}>
              <span>🔄 Rotación en cada visita (cada persona que entra o recarga ve una encuesta diferente de la lista)</span>
            </label>
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13.5px;font-weight:600">
              <input type="radio" name="admin-hero-mode" value="single" ${activeConfig.mode === 'single' ? 'checked' : ''}>
              <span>🔒 Fija (mostrar siempre la primera encuesta #1 de la lista)</span>
            </label>
          </div>
        </div>

        <!-- ACCIONES PRINCIPALES: GUARDAR Y VERIFICAR -->
        <div style="display:flex;gap:12px;margin-top:1.5rem;padding-top:1.25rem;border-top:1px solid var(--border);align-items:center;flex-wrap:wrap">
          <button class="hero-btn white" style="background:var(--primary);color:#fff;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px" onclick="saveAdminHeroConfig()">
            <i class="ti ti-device-floppy"></i> Guardar Lista en el Servidor (Firestore)
          </button>
          <button class="btn-sm" type="button" onclick="verifyWholeHeroPool()">
            <i class="ti ti-search"></i> Verificar y Analizar IDs
          </button>
          <span class="text-muted" style="font-size:12px;margin-left:auto">
            <i class="ti ti-cloud-check"></i> Sincronización en tiempo real vía Firestore
          </span>
        </div>
        <div id="admin-hero-pool-verify-results" style="margin-top:0.75rem"></div>
      </div>

      <!-- GUIA DE TIPOS DE PREGUNTA COMPATIBLES -->
      <div class="analysis-card">
        <h4 style="margin-bottom:8px"><i class="ti ti-info-circle" style="color:var(--primary)"></i> Compatibilidad de Preguntas para el Hero</h4>
        <p class="text-muted" style="font-size:12.5px;line-height:1.6;margin-bottom:12px">
          El Hero embebe interactivamente la primera pregunta de la encuesta. Los tipos de pregunta ideales son los directos y táctiles:
        </p>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(200px, 1fr));gap:10px;font-size:12px">
          <div style="background:var(--surface2);padding:8px 12px;border-radius:6px;border-left:3px solid #10b981">
            <strong>✅ Opción única / Sí-No</strong><br><span style="color:var(--text3)">Excelente para clics rápidos</span>
          </div>
          <div style="background:var(--surface2);padding:8px 12px;border-radius:6px;border-left:3px solid #10b981">
            <strong>✅ Test / Quiz con puntos</strong><br><span style="color:var(--text3)">Muestra feedback inmediato</span>
          </div>
          <div style="background:var(--surface2);padding:8px 12px;border-radius:6px;border-left:3px solid #10b981">
            <strong>✅ Calificación / Estrellas / NPS</strong><br><span style="color:var(--text3)">Muy intuitivo en móvil y PC</span>
          </div>
          <div style="background:var(--surface2);padding:8px 12px;border-radius:6px;border-left:3px solid #10b981">
            <strong>✅ Slider / Multi / Texto</strong><br><span style="color:var(--text3)">Mockup táctil interactivo</span>
          </div>
        </div>
      </div>
    `;

    _syncHeroPoolToHidden();
    _renderHeroPoolChips();
  } catch (err) {
    container.innerHTML = `
      <div class="analysis-card" style="color:var(--danger)">
        <h3>Error al cargar configuración</h3>
        <p>${err.message}</p>
        <button class="btn-sm" onclick="renderAdminHero()">Reintentar</button>
      </div>
    `;
  }
}

function _syncHeroPoolToHidden() {
  const hidden = document.getElementById('admin-hero-pool');
  if (hidden) hidden.value = JSON.stringify(_heroPoolIds);
  const countEl = document.getElementById('admin-hero-pool-count');
  if (countEl) countEl.textContent = `${_heroPoolIds.length} encuesta(s)`;
}

function _renderHeroPoolChips() {
  const container = document.getElementById('admin-hero-pool-chips');
  if (!container) return;
  if (!_heroPoolIds.length) {
    container.innerHTML = `
      <div style="text-align:center;padding:2rem 1rem;background:var(--surface2);border-radius:10px;border:1px dashed var(--border);color:var(--text3)">
        <i class="ti ti-clipboard-list" style="font-size:2rem;margin-bottom:6px;display:block"></i>
        <strong style="color:var(--text)">La lista de encuestas está vacía</strong>
        <p style="margin:4px 0 0;font-size:12.5px">Agregá uno o más IDs arriba para que se muestren en la portada. Si la lista está vacía, el sistema mostrará la encuesta pública más reciente.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = _heroPoolIds.map((id, idx) => {
    const survey = _adminHeroSurveysCache.find(s => s.id === id);
    const title = survey ? escapeHtml(survey.title) : escapeHtml(id);
    const qCount = survey?.questions?.length ?? '?';
    const firstQ = survey?.questions?.[0];
    const firstType = firstQ ? firstQ.type : 'sin preguntas';
    const isActive = survey ? survey.status === 'active' : null;
    const dotColor = survey ? (isActive ? '#10b981' : '#f59e0b') : 'var(--danger)';
    const statusText = survey ? (isActive ? 'Activa' : 'Inactiva') : 'No encontrada';

    return `
      <div style="display:flex;align-items:center;gap:12px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:10px 14px;font-size:13px">
        <span style="font-weight:700;font-size:12px;color:var(--text3);min-width:26px">#${idx + 1}</span>
        <span style="width:9px;height:9px;border-radius:50%;background:${dotColor};flex-shrink:0" title="${statusText}"></span>
        <div style="flex:1;min-width:0">
          <div style="font-weight:700;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${title}">${title}</div>
          <div style="font-size:11.5px;color:var(--text3);display:flex;gap:8px;align-items:center;margin-top:2px;flex-wrap:wrap">
            <span><strong>${qCount}</strong> preg</span>
            <span>·</span>
            <span>1a: <strong style="color:var(--text2)">${firstType}</strong></span>
            <span>·</span>
            <code style="font-size:10.5px;background:var(--bg);padding:1px 5px;border-radius:4px">${escapeHtml(id)}</code>
            <span style="color:${dotColor};font-size:11px;font-weight:600">(${statusText})</span>
          </div>
        </div>
        <div style="display:flex;gap:4px;align-items:center;flex-shrink:0">
          <button class="btn-sm" type="button" onclick="moveHeroPoolItem(${idx}, ${idx - 1})" ${idx === 0 ? 'disabled style="opacity:0.3;cursor:not-allowed"' : ''} title="Subir en el orden">▲</button>
          <button class="btn-sm" type="button" onclick="moveHeroPoolItem(${idx}, ${idx + 1})" ${idx === _heroPoolIds.length - 1 ? 'disabled style="opacity:0.3;cursor:not-allowed"' : ''} title="Bajar en el orden">▼</button>
          <button class="btn-sm" type="button" onclick="removeFromHeroPool(${idx})" style="color:var(--danger);border-color:var(--danger);margin-left:4px" title="Eliminar de la lista">
            <i class="ti ti-trash"></i> Eliminar
          </button>
        </div>
      </div>
    `;
  }).join('');
}

window.removeFromHeroPool = function(idx) {
  _heroPoolIds.splice(idx, 1);
  _syncHeroPoolToHidden();
  _renderHeroPoolChips();
};

window.moveHeroPoolItem = function(fromIdx, toIdx) {
  if (toIdx < 0 || toIdx >= _heroPoolIds.length) return;
  const item = _heroPoolIds.splice(fromIdx, 1)[0];
  _heroPoolIds.splice(toIdx, 0, item);
  _syncHeroPoolToHidden();
  _renderHeroPoolChips();
};

window.addSurveyToHeroPool = function() {
  const sel = document.getElementById('admin-hero-pool-add-select');
  const id = sel?.value?.trim();
  if (!id) return;
  if (!_heroPoolIds.includes(id)) {
    _heroPoolIds.push(id);
    _syncHeroPoolToHidden();
    _renderHeroPoolChips();
  } else {
    alert('Esta encuesta ya se encuentra en la lista.');
  }
  if (sel) sel.value = '';
};

window.addManualSurveyToHeroPool = async function() {
  const input = document.getElementById('admin-hero-manual-id');
  const id = input?.value?.trim();
  const alertEl = document.getElementById('admin-hero-alert');
  if (!id) {
    if (alertEl) {
      alertEl.style.display = 'block';
      alertEl.style.background = '#FEF2F2';
      alertEl.style.color = '#991B1B';
      alertEl.innerHTML = '<i class="ti ti-alert-circle"></i> Escribí o pegá un ID de encuesta válido.';
      setTimeout(() => { alertEl.style.display = 'none'; }, 3000);
    }
    return;
  }
  if (_heroPoolIds.includes(id)) {
    alert('Esta encuesta ya se encuentra en la lista.');
    return;
  }

  let found = _adminHeroSurveysCache.find(s => s.id === id);
  if (!found) {
    try {
      found = await getSurveyById(id);
      if (found) _adminHeroSurveysCache.push(found);
    } catch (_) {}
  }

  _heroPoolIds.push(id);
  _syncHeroPoolToHidden();
  _renderHeroPoolChips();
  if (input) input.value = '';

  if (alertEl) {
    alertEl.style.display = 'block';
    alertEl.style.background = '#ECFDF5';
    alertEl.style.color = '#065F46';
    alertEl.innerHTML = found ? `✓ Encuesta "${escapeHtml(found.title)}" agregada a la lista.` : `✓ ID "${escapeHtml(id)}" agregado a la lista.`;
    setTimeout(() => { alertEl.style.display = 'none'; }, 4000);
  }
};

window.populateAdminHeroPoolFromPublic = function() {
  const publicActiveSurveys = _adminHeroSurveysCache.filter(s => s.status === 'active');
  if (!publicActiveSurveys.length) return;
  _heroPoolIds = [...new Set(publicActiveSurveys.map(s => s.id))];
  _syncHeroPoolToHidden();
  _renderHeroPoolChips();
  const alertEl = document.getElementById('admin-hero-alert');
  if (alertEl) {
    alertEl.style.display = 'block';
    alertEl.style.background = '#ECFDF5';
    alertEl.style.color = '#065F46';
    alertEl.innerHTML = `✓ ${_heroPoolIds.length} encuestas públicas cargadas a la lista.`;
    setTimeout(() => { alertEl.style.display = 'none'; }, 4000);
  }
};

window.clearHeroPool = function() {
  if (!_heroPoolIds.length) return;
  if (!confirm('¿Seguro que querés vaciar la lista de encuestas del Hero?')) return;
  _heroPoolIds = [];
  _syncHeroPoolToHidden();
  _renderHeroPoolChips();
};

window.verifyWholeHeroPool = async function() {
  const resultsEl = document.getElementById('admin-hero-pool-verify-results');
  if (!resultsEl) return;

  if (!_heroPoolIds.length) {
    resultsEl.innerHTML = '<div style="padding:10px;color:var(--text3);font-size:13px">La lista está vacía. Agregá IDs primero para verificarlos.</div>';
    return;
  }

  resultsEl.innerHTML = '<span style="color:var(--text3)"><i class="ti ti-loader"></i> Verificando encuestas en el servidor...</span>';

  const rows = await Promise.all(_heroPoolIds.map(async id => {
    let found = _adminHeroSurveysCache.find(s => s.id === id);
    if (!found) {
      try { found = await getSurveyById(id); } catch (e) {}
    }
    if (found) {
      const qCount = found.questions?.length || 0;
      const firstType = found.questions?.[0]?.type || 'ninguna';
      const isActive = found.status === 'active';
      const optimal = ['single', 'multi', 'yes_no', 'quiz', 'rating', 'nps', 'slider', 'likert', 'probabilidad'].includes(firstType);
      const statusColor = isActive ? '#10b981' : '#f59e0b';
      const typeBadge = optimal
        ? `<span style="color:#10b981;font-weight:600">✅ Óptimo (${firstType})</span>`
        : `<span style="color:#f59e0b;font-weight:600">⚠️ Complejo (${firstType})</span>`;
      return `
        <tr>
          <td style="font-family:monospace;font-size:12px">${escapeHtml(id)}</td>
          <td style="font-weight:600">${escapeHtml(found.title)}</td>
          <td style="color:${statusColor}">${isActive ? '✓ Activa' : '⚠ Inactiva'}</td>
          <td>${qCount} preg.</td>
          <td>${typeBadge}</td>
        </tr>`;
    } else {
      return `
        <tr style="background:#FEF2F2">
          <td style="font-family:monospace;font-size:12px;color:var(--danger)">${escapeHtml(id)}</td>
          <td colspan="4" style="color:var(--danger)">❌ No encontrada en la base de datos o sin acceso</td>
        </tr>`;
    }
  }));

  resultsEl.innerHTML = `
    <div style="border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;margin-top:0.75rem">
      <div style="background:var(--surface2);padding:8px 14px;font-size:12px;font-weight:700;border-bottom:1px solid var(--border)">
        Resultado — ${_heroPoolIds.length} encuesta(s) verificadas en tiempo real
      </div>
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:12.5px">
          <thead>
            <tr style="background:var(--surface2);border-bottom:1px solid var(--border)">
              <th style="padding:6px 10px;text-align:left">ID</th>
              <th style="padding:6px 10px;text-align:left">Título</th>
              <th style="padding:6px 10px;text-align:left">Estado</th>
              <th style="padding:6px 10px;text-align:left">Preguntas</th>
              <th style="padding:6px 10px;text-align:left">1a pregunta</th>
            </tr>
          </thead>
          <tbody>${rows.join('')}</tbody>
        </table>
      </div>
    </div>`;
};

window.saveAdminHeroConfig = async function() {
  const alertEl = document.getElementById('admin-hero-alert');
  const mode = document.querySelector('input[name="admin-hero-mode"]:checked')?.value || 'random';
  const pool = [..._heroPoolIds];
  const firstId = pool[0] || '';

  const payload = {
    mode,
    guestSurveyId: firstId,
    loggedSurveyId: firstId,
    pool: pool,
    poolGuest: pool,
    poolLogged: pool,
    separatePools: false,
    updatedAt: Date.now()
  };

  try {
    await saveHeroSurveyConfigToDb(payload);
    localStorage.setItem('oppros_hero_survey_config', JSON.stringify(payload));
    if (alertEl) {
      alertEl.style.display = 'block';
      alertEl.style.background = '#ECFDF5';
      alertEl.style.color = '#065F46';
      alertEl.style.border = '1px solid #A7F3D0';
      alertEl.innerHTML = '<i class="ti ti-circle-check"></i> ¡Lista guardada exitosamente en Firestore! La portada ya está actualizada con tus encuestas.';
      setTimeout(() => { alertEl.style.display = 'none'; }, 6000);
    }
    if (window.initHeroSurvey) window.initHeroSurvey(true);
  } catch (e) {
    if (alertEl) {
      alertEl.style.display = 'block';
      alertEl.style.background = '#FEF2F2';
      alertEl.style.color = '#991B1B';
      alertEl.style.border = '1px solid #FECACA';
      alertEl.innerHTML = '<i class="ti ti-alert-triangle"></i> Error al guardar en el servidor: ' + e.message;
    }
  }
};

export function renderAdminThemeSettings() {
  const container = document.getElementById('admin-theme');
  if (!container) return;
  if (window.renderThemeCustomizerInContainer) {
    window.renderThemeCustomizerInContainer(container);
  }
}

export function openAdminPanel(section = 'hero') {
  if (window.showScreen) window.showScreen('admin-screen');
  const btn = document.querySelector(`.sidebar-item[data-admin-sec="${section}"]`) || document.querySelector(`.sidebar-item[onclick*="'${section}'"]`);
  if (window.adminNav) window.adminNav(section, btn);
}

window.doLogin = doLogin;
window.doLogout = doLogout;
window.adminNav = adminNav;
window.openAdminPanel = openAdminPanel;
window.renderAdminHero = renderAdminHero;
window.renderAdminThemeSettings = renderAdminThemeSettings;
window.deleteSurveyFromAdmin = deleteSurveyFromAdmin;
window.checkAdminNotifications = checkAdminNotifications;
window.renderAdminEmbedTest = renderAdminEmbedTest;
window._doLogin = doLogin;
window._doLogout = doLogout;
window._adminNav = adminNav;
window._openAdminPanel = openAdminPanel;
window._renderAdminHero = renderAdminHero;
window._renderAdminThemeSettings = renderAdminThemeSettings;
