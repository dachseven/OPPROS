// ============================================================
// admin.js — Admin login con Google, panel, análisis
// ============================================================

import { loginWithGoogle, logoutUser, onUserChange, currentUser, isAdmin,
         fetchAllSurveysAdmin, fetchResponses, deleteResponseFromDb,
         deleteSurveyFromDb, db } from './firebase-config.js';
import { getAllSurveysAdmin } from './data.js';
import { showScreen } from './data.js';
import { t } from './i18n.js';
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
  matrix:'Matriz', ranking:'Ranking', dropdown:'Desplegable', yes_no:'Sí/No', quiz:'Test/Quiz'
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

window.doLogin = doLogin;
window.doLogout = doLogout;
window.adminNav = adminNav;
window.deleteSurveyFromAdmin = deleteSurveyFromAdmin;
window.checkAdminNotifications = checkAdminNotifications;
window.renderAdminEmbedTest = renderAdminEmbedTest;
window._doLogin = doLogin;
window._doLogout = doLogout;
window._adminNav = adminNav;
