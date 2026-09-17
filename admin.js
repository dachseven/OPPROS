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

window.doLogin = doLogin;
window.doLogout = doLogout;
window.adminNav = adminNav;
window.deleteSurveyFromAdmin = deleteSurveyFromAdmin;
window.checkAdminNotifications = checkAdminNotifications;
window._doLogin = doLogin;
window._doLogout = doLogout;
window._adminNav = adminNav;
