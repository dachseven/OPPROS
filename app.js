// ============================================================
// app.js — Home screen, survey list, init & seed demo
// ============================================================

import { getSurveys, getSurveyById, getAllResponses, isSurveyOpen, getSurveyClosedReason, uid, saveSurveyItem, addResponse } from './data.js';
import { showScreen } from './data.js';
import { isAdmin, currentUser, loginWithGoogle, logoutUser, onUserChange } from './firebase-config.js';
import { adminNav, doLogin, doLogout } from './admin.js';
import { parseSurveyText, serializeSurvey } from './parser.js';
import { t } from './i18n.js';

// builder.js y survey.js exponen sus funciones vía window (no son ES modules)
const takeSurvey = (id, ownerUid = null) => {
  const ownerPart = ownerUid ? `${ownerUid}/` : '';
  location.hash = `#survey/${ownerPart}${id}`;
  if (window.takeSurvey) window.takeSurvey(id, ownerUid);
};
const editSurvey = (id) => {
  location.hash = `#builder/${id}`;
  if (window.editSurvey) window.editSurvey(id);
};

export { showScreen };

// ============================================================
// RENDER SURVEY LIST
// ============================================================
function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export async function renderSurveyList() {
  const container = document.getElementById('surveys-grid');
  if (!container) return;

  container.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:2rem;color:var(--text3)"><i class="ti ti-loader" style="font-size:2rem"></i><p>${t('feed.loading')}</p></div>`;

  const surveys = await getSurveys();
  if (!surveys.length) {
    container.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
      <i class="ti ti-clipboard-list"></i>
      <h3>${t('profile.noSurveysYet')}</h3>
      <p>${t('profile.noSurveysDesc')}</p>
      <button class="nav-btn primary" onclick="requireLoginThenCreate()" style="margin:1rem auto;display:flex;gap:6px"><i class="ti ti-plus"></i>${t('profile.createFirst')}</button>
    </div>`;
    return;
  }

  const responsesMap = await getAllResponses(surveys);

  container.innerHTML = surveys.map(s => {
    const resps = (responsesMap[s.id] || []).length;
    const statusClass = { active: 'active', draft: 'draft', closed: 'closed' }[s.status] || 'draft';
    const statusLabel = { active: t('status.active'), draft: t('status.draft'), closed: t('status.closed') }[s.status] || t('status.draft');
    const isOpen = isSurveyOpen(s, resps);
    const closedReason = getSurveyClosedReason(s, resps);
    const effectiveLabel = s.status === 'active' && !isOpen ? t('status.closedLimit') : statusLabel;
    const effectiveClass = s.status === 'active' && !isOpen ? 'closed' : statusClass;
    const reqLogin = s.requireLogin
      ? `<span style="font-size:11px;color:#6D28D9"><i class="ti ti-lock"></i> ${t('meta.requireLogin')}</span>`
      : '';

    let limitBar = '';
    if (s.responseLimit > 0 && s.status === 'active') {
      const pct = Math.min(100, Math.round(resps / s.responseLimit * 100));
      limitBar = `<div style="margin-top:8px">
        <div style="height:4px;background:var(--border);border-radius:2px;overflow:hidden">
          <div style="height:100%;width:${pct}%;background:${pct >= 100 ? 'var(--danger)' : 'var(--primary)'};border-radius:2px;transition:width 0.3s"></div>
        </div>
        <span style="font-size:11px;color:var(--text3)">${resps}/${s.responseLimit} ${t('meta.responses', { count: '' }).trim()}</span>
      </div>`;
    }

    const safeTitle = escapeHtml(s.title);
    const safeDesc = escapeHtml(s.description || t('meta.noDesc'));

    return `<div class="survey-card">
      <div class="survey-card-header">
        <h3>${safeTitle}</h3>
        <span class="badge ${effectiveClass}">${effectiveLabel}</span>
      </div>
      <p class="text-muted">${safeDesc}</p>
      <div class="survey-meta">
        <span><i class="ti ti-help-circle"></i> ${t('meta.questions', { count: s.questions.length })}</span>
        <span><i class="ti ti-users"></i> ${t('meta.responses', { count: resps })}</span>
        ${reqLogin}
        ${s.closeDate ? `<span><i class="ti ti-calendar"></i> ${new Date(s.closeDate).toLocaleDateString('es')}</span>` : ''}
      </div>
      ${limitBar}
      <div class="survey-actions">
        ${isOpen || !closedReason
          ? `<button class="btn-sm primary" onclick="takeSurvey('${s.id}','${s._ownerId || s.ownerId || ''}')"><i class="ti ti-send"></i> ${t('actions.respond')}</button>`
          : `<button class="btn-sm" disabled title="${closedReason}"><i class="ti ti-lock"></i> ${t('status.closed')}</button>`}
        <button class="btn-sm" onclick="editSurvey('${s.id}')"><i class="ti ti-edit"></i> ${t('actions.edit')}</button>
        <button class="btn-sm" onclick="viewAnalysisFromHome('${s.id}')"><i class="ti ti-chart-bar"></i> ${t('analysis.stats')}</button>
        <button class="btn-sm" onclick="exportSurvey('${s.id}')" title="Exportar como archivo .survey"><i class="ti ti-download"></i></button>
        <button class="btn-sm danger" onclick="deleteSurveyFromHome('${s.id}')"><i class="ti ti-trash"></i></button>
      </div>
    </div>`;
  }).join('');
}

export async function deleteSurveyFromHome(id) {
  if (!confirm('¿Eliminar esta encuesta y todas sus respuestas?')) return;
  const { deleteSurvey } = await import('./data.js');
  await deleteSurvey(id);
  renderSurveyList();
}

// El análisis es exclusivo del encuestador/creador.
// Navega al panel del encuestador (dashboard), nunca al panel admin.
export async function viewAnalysisFromHome(id) {
  const u = currentUser();
  if (!u) {
    if (window.openUserLogin) window.openUserLogin();
    return;
  }
  const survey = await getSurveyById(id);
  const ownerUid = survey ? (survey._ownerId || survey.ownerId) : u.uid;

  location.hash = `#analysis/${ownerUid}/${id}`;
}

export function newSurvey() {
  location.hash = '#builder';
  import('./builder.js').then(m => m.newSurvey());
}

// ============================================================
// EXPORT SURVEY → .survey file (ESDL)
// ============================================================
export async function exportSurvey(id) {
  const survey = await getSurveyById(id);
  if (!survey) return;

  const text = serializeSurvey(survey);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  const slug = survey.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'encuesta';
  a.href     = url;
  a.download = `${slug}.survey`;
  a.click();
  URL.revokeObjectURL(url);
}

// ============================================================
// IMPORT MODAL — open / close
// ============================================================
export function openImportModal() {
  const modal = document.getElementById('import-modal');
  if (modal) {
    modal.classList.add('open');
    modal.style.display = 'flex';
  }
  resetImportModal();
}

export function closeImportModal() {
  const modal = document.getElementById('import-modal');
  if (modal) {
    modal.classList.remove('open');
    modal.style.display = 'none';
  }
  resetImportModal();
}

function resetImportModal() {
  const ta  = document.getElementById('import-textarea');
  const fb  = document.getElementById('import-feedback');
  const btn = document.getElementById('import-confirm-btn');
  const fi  = document.getElementById('import-file-input');
  if (ta)  ta.value = '';
  if (fb)  { fb.textContent = ''; fb.className = 'import-feedback'; }
  if (btn) btn.disabled = true;
  if (fi)  fi.value = '';
  window._pendingImportSurvey = null;
}

export function previewImport() {
  const ta   = document.getElementById('import-textarea');
  const fb   = document.getElementById('import-feedback');
  const btn  = document.getElementById('import-confirm-btn');
  const text = ta ? ta.value.trim() : '';

  if (!text) {
    fb.textContent = '';
    fb.className   = 'import-feedback';
    btn.disabled   = true;
    window._pendingImportSurvey = null;
    return;
  }

  const { survey, errors } = parseSurveyText(text);

  if (!survey || !survey.questions.length) {
    fb.innerHTML   = `<i class="ti ti-alert-circle"></i> No se pudo leer la encuesta. Verificá el formato ESDL.<br>${errors.map(e => `• ${e}`).join('<br>')}`;
    fb.className   = 'import-feedback error';
    btn.disabled   = true;
    window._pendingImportSurvey = null;
    return;
  }

  let msg = `<i class="ti ti-check"></i> <strong>${survey.title}</strong> — ${survey.questions.length} pregunta(s) detectada(s).`;
  if (errors.length) {
    msg += `<br><small style="color:var(--warn)">Advertencias: ${errors.map(e => `• ${e}`).join('; ')}</small>`;
  }
  fb.innerHTML   = msg;
  fb.className   = 'import-feedback ok';
  btn.disabled   = false;
  window._pendingImportSurvey = survey;
}

export function handleImportFile(input) {
  const file = input.files[0];
  if (!file) return;

  if (file.size > 10_000_000) {
    const fb = document.getElementById('import-feedback');
    fb.textContent = 'El archivo es demasiado grande (máximo 10 MB).';
    fb.className   = 'import-feedback error';
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    const ta = document.getElementById('import-textarea');
    if (ta) ta.value = e.target.result;
    previewImport();
  };
  reader.readAsText(file, 'utf-8');
}

export function openGuideModal() {
  const modal = document.getElementById('esdl-guide-modal');
  if (modal) {
    modal.classList.add('open');
    modal.style.display = 'flex';
  }
}

export function closeGuideModal() {
  const modal = document.getElementById('esdl-guide-modal');
  if (modal) {
    modal.classList.remove('open');
    modal.style.display = 'none';
  }
}

export function downloadESDLFile() {
  const text = `==============================================================
GUÍA DE ESPECIFICACIÓN Y FORMATO ESDL PARA INTELIGENCIA ARTIFICIAL
OPPROS — EASY SURVEY DESCRIPTION LANGUAGE (v2.0)
==============================================================

INSTRUCCIONES PARA LA IA (ChatGPT, Gemini, Claude):
Generá siempre la encuesta siguiendo estrictamente esta estructura.
Respondé ÚNICAMENTE con el bloque de código ESDL, sin comentarios ni explicaciones adicionales fuera de las secciones ESDL.

VALORES PERMITIDOS:
- categoria: educacion | tecnologia | negocios | entretenimiento | salud | opinion | ciencia | otros
- estado: active | draft | closed
- visibilidad: public | private_link | private_access
- progreso / editable / login / quiz / obligatoria: si | no

--------------------------------------------------------------
  SECCIÓN 1: METADATOS Y CONFIGURACIÓN GLOBAL
--------------------------------------------------------------

[ENCUESTA]
titulo: Encuesta de Experiencia y Satisfacción
descripcion: Tus respuestas nos ayudan a entender tu experiencia y seguir mejorando.
categoria: tecnologia
estado: active
visibilidad: public
gracias: ¡Muchas gracias por ayudarnos a mejorar!
progreso: si
editable: no
login: no
limite: 0
cierre:
quiz: no
emails_restringidos:

--------------------------------------------------------------
  SECCIÓN 2: DEFINICIÓN DE PREGUNTAS
--------------------------------------------------------------

[PREGUNTAS]

# 1. TEXTO CORTO
Q: ¿Cuál es tu nombre o apodo?
tipo: texto
obligatoria: no
descripcion: Ingresá tu nombre opcionalmente.

# 2. TEXTO LARGO (ÁREA DE TEXTO)
Q: ¿Tenés algún comentario adicional o sugerencia?
tipo: texto largo
obligatoria: no

# 3. SELECCIÓN ÚNICA (UNA OPCIÓN / RADIO)
Q: ¿Cuál es tu nivel de satisfacción general?
tipo: una opcion
opciones: Excelente | Bueno | Regular | Malo
obligatoria: si

# 4. SELECCIÓN MÚLTIPLE (CHECKBOXES)
Q: ¿Qué canales de comunicación preferís?
tipo: multiple
opciones: Email | WhatsApp | Llamada | Redes Sociales
obligatoria: no

# 5. MENÚ DESPLEGABLE (DROPDOWN)
Q: Seleccioná tu provincia o región
tipo: desplegable
opciones: Buenos Aires | CABA | Córdoba | Santa Fe | Mendoza | Otra

# 6. SÍ / NO (BOOLEANO)
Q: ¿Es la primera vez que usás nuestra plataforma?
tipo: si_no
obligatoria: si

# 7. CALIFICACIÓN (ESTRELLAS)
Q: Evalúa la atención recibida por nuestro equipo
tipo: calificacion
estrellas: 5

# 8. ESCALA NPS (NET PROMOTER SCORE 0-10)
Q: ¿Qué tan probable es que nos recomiendes a un amigo o colega?
tipo: nps
obligatoria: si

# 9. DESLIZADOR NUMÉRICO (SLIDER)
Q: ¿Cuántas horas al día dedicás a estudiar o trabajar?
tipo: deslizable
min: 0
max: 24
paso: 1
etiqueta_izq: 0 hs
etiqueta_der: 24 hs

# 10. ENTRADA NUMÉRICA (ENTEROS GRANDES)
Q: ¿En qué año naciste?
tipo: numero
obligatoria: si

# 11. FECHA
Q: Indicá la fecha del evento
tipo: fecha

# 12. HORA
Q: Horario preferido para la llamada
tipo: hora

# 13. CORREO ELECTRÓNICO
Q: Ingresá tu email de contacto
tipo: email
obligatoria: si

# 14. OPCIÓN POR IMÁGENES
Q: Seleccioná el diseño de interfaz que más te gusta
tipo: imagen
imagenes: Opción A=https://images.unsplash.com/photo-1507238691740-187a5b1d37b8 | Opción B=https://images.unsplash.com/photo-1498050108023-c5249f4df085
multi_imagen: no

# 15. MATRIZ DE OPCIONES
Q: Calificá los siguientes aspectos del servicio
tipo: matriz
filas: Rapidez de entrega | Calidad del producto | Atención al cliente
columnas: Excelente | Bueno | Regular | Malo

# 16. RANKING / ORDENAMIENTO
Q: Ordená las siguientes características según tu prioridad
tipo: ranking
elementos: Precio accesible | Alta velocidad | Seguridad sólida | Fácil soporte

# 17. PREGUNTA DE QUIZ / TEST (PUNTAJES)
Q: ¿Cuál es el océano más grande de la Tierra?
tipo: quiz
quiz_opciones: Pacífico=10 | Atlántico=0 | Índico=0 | Ártico=0
correcta: Pacífico

# CONDICIONALES ENTRE PREGUNTAS (OPCIONAL)
Q: ¿Por qué calificaste como Malo?
tipo: texto largo
condicion: P3 = "Malo"

--------------------------------------------------------------
  SECCIÓN 3: RESULTADOS DEL QUIZ (SOLO SI quiz: si)
--------------------------------------------------------------

[RESULTADOS]

R: Experto
desde: 80
hasta: 100
descripcion: ¡Felicitaciones! Tenés un conocimiento brillante.
color: #10B981

R: Nivel Intermedio
desde: 40
hasta: 79
descripcion: ¡Buen trabajo! Conocés los conceptos principales.
color: #3B82F6

R: Principiante
desde: 0
hasta: 39
descripcion: Seguí practicando para mejorar tus respuestas.
color: #F59E0B
`;
  const blob = new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ESDL_Guia_IA_OPPROS.txt';
  a.click();
  URL.revokeObjectURL(url);
}

export function handleConfirmImport() {
  const survey = window._pendingImportSurvey;
  if (!survey) return;

  const titleEl = document.getElementById('import-action-title');
  const countEl = document.getElementById('import-action-count');
  const catEl   = document.getElementById('import-action-category');

  if (titleEl) titleEl.textContent = survey.title || 'Sin título';
  if (countEl) countEl.textContent = (survey.questions || []).length;
  if (catEl)   catEl.textContent   = survey.category || 'otros';

  const importModal = document.getElementById('import-modal');
  if (importModal) {
    importModal.classList.remove('open');
    importModal.style.display = 'none';
  }

  const actionModal = document.getElementById('import-action-modal');
  if (actionModal) {
    actionModal.classList.add('open');
    actionModal.style.display = 'flex';
  }
}

export function closeImportActionModal() {
  const modal = document.getElementById('import-action-modal');
  if (modal) {
    modal.classList.remove('open');
    modal.style.display = 'none';
  }
}

export async function executeImportAction(action) {
  const survey = window._pendingImportSurvey;
  if (!survey) {
    console.warn('[executeImportAction] No hay encuesta pendiente en window._pendingImportSurvey.');
    alert('No se encontró ninguna encuesta pendiente para importar.');
    return;
  }

  const user = currentUser ? currentUser() : null;

  // Si elige publicar directamente, requiere sesión activa
  if (action === 'publish' && !user) {
    alert('Iniciá sesión para publicar la encuesta en tu cuenta.');
    if (window.openUserLogin) window.openUserLogin();
    return;
  }

  closeImportActionModal();

  if (user) {
    survey.ownerId = user.uid;
    survey._ownerId = user.uid;
    survey.ownerName = user.displayName || user.email;
  }

  try {
    if (action === 'edit') {
      survey.status = 'draft';
      // 1. Cargar INMEDIATAMENTE al constructor/editor borrando cualquier encuesta previa
      if (typeof window.loadSurveyObjectToBuilder === 'function') {
        window.loadSurveyObjectToBuilder(survey);
      } else {
        const m = await import('./builder.js');
        m.loadSurveyObjectToBuilder(survey);
      }
      // 2. Si el usuario está autenticado, intentar guardar borrador en background
      if (user) {
        saveSurveyItem(survey).catch(e => console.warn('[AutoSaveImportDraft]', e));
      }
    } else if (action === 'publish') {
      survey.status = 'active';
      survey.visibility = 'public';
      await saveSurveyItem(survey);
      if (document.getElementById('surveys-grid') && window.renderSurveyList) {
        renderSurveyList();
      }
      if (window.renderHomeScreen) {
        window.renderHomeScreen();
      }
      if (window.showScreen) {
        window.showScreen('home-screen');
      }
    }
    resetImportModal();
  } catch(err) {
    console.error('[ImportError]', err);
    alert('Ocurrió un error al procesar la encuesta: ' + (err.message || err));
  }
}

window.downloadGuide = openGuideModal;
window.openGuideModal = openGuideModal;
window.closeGuideModal = closeGuideModal;
window.downloadESDLFile = downloadESDLFile;
window.handleConfirmImport = handleConfirmImport;
window.confirmImport = handleConfirmImport;
window.executeImportAction = executeImportAction;

// ============================================================
// INIT
// ============================================================
if (document.getElementById('surveys-grid')) renderSurveyList();

(async function seedDemo() {
  return;
  const surveys = await getSurveys();
  if (surveys.length > 0) return;

  const seedUser = currentUser();
  const demoSurvey = {
    id: 'demo1',
    ownerId: seedUser?.uid || null,
    ownerName: seedUser?.displayName || seedUser?.email || 'Demo',
    title: 'Encuesta de satisfacción del cliente',
    description: 'Queremos conocer tu experiencia con nuestro servicio.',
    status: 'active',
    visibility: 'public',
    thanks: '¡Muchas gracias! Tu opinión es muy valiosa.',
    showProgress: true,
    allowEdit: true,
    responseLimit: 100,
    requireLogin: false,
    closeDate: '',
    createdAt: Date.now() - 86400000,
    questions: [
      { id: 'q1', type: 'single', text: '¿Cómo calificarías nuestro servicio general?', required: true, options: ['Excelente', 'Bueno', 'Regular', 'Malo', 'Pésimo'], condition: null },
      { id: 'q2', type: 'nps', text: '¿Qué tan probable es que nos recomiendes a un amigo?', required: true, condition: null },
      { id: 'q3', type: 'rating', text: '¿Qué puntuación le das a nuestro equipo de atención?', required: false, stars: 5, condition: null },
      { id: 'q4', type: 'slider', text: '¿Cuánto tiempo llevas siendo cliente?', required: false, sliderMin: 0, sliderMax: 10, sliderStep: 1, labelLeft: '0 años', labelRight: '10+ años', condition: null },
      { id: 'q5', type: 'multi', text: '¿Qué aspectos valoras más?', required: false, options: ['Precio', 'Calidad', 'Atención', 'Rapidez', 'Variedad'], condition: null },
      { id: 'q6', type: 'textarea', text: 'Si tu calificación fue Regular o Malo, ¿qué mejorarías?', required: false, condition: { questionId: 'q1', operator: 'equals', value: 'Regular' } },
      { id: 'q7', type: 'textarea', text: '¿Tienes algún comentario adicional?', required: false, condition: null },
    ]
  };
  await saveSurveyItem(demoSurvey);

  const opts1 = ['Excelente', 'Bueno', 'Regular', 'Malo'];
  const opts5 = ['Precio', 'Calidad', 'Atención', 'Rapidez', 'Variedad'];
  for (let i = 0; i < 24; i++) {
    const q1ans = opts1[Math.floor(Math.random() * opts1.length)];
    const chosen = [opts5[Math.floor(Math.random() * 5)]];
    if (Math.random() > 0.5) chosen.push(opts5[Math.floor(Math.random() * 5)]);
    await addResponse('demo1', {
      id: uid(),
      timestamp: Date.now() - Math.random() * 86400000 * 7,
      userName: 'Demo',
      userEmail: '',
      userPhoto: '',
      userId: null,
      answers: {
        q1: q1ans,
        q2: Math.floor(Math.random() * 11),
        q3: Math.ceil(Math.random() * 5),
        q4: Math.floor(Math.random() * 10),
        q5: [...new Set(chosen)],
        ...(q1ans === 'Regular' ? { q6: 'Mejoraría los tiempos de espera.' } : {}),
        q7: Math.random() > 0.6 ? 'Buen servicio, seguiré usando la plataforma.' : ''
      }
    }, seedUser?.uid || null);
  }
  if (document.getElementById('surveys-grid')) renderSurveyList();
})();

// Exponer funciones al window para que el HTML inline pueda llamarlas
window._newSurvey              = newSurvey;
window._renderSurveyList       = renderSurveyList;
window._deleteSurveyFromHome   = deleteSurveyFromHome;
window._viewAnalysisFromHome   = viewAnalysisFromHome;
window._exportSurvey           = exportSurvey;
window._openImportModal        = openImportModal;
window._closeImportModal       = closeImportModal;
window._previewImport          = previewImport;
window._handleImportFile       = handleImportFile;
window._confirmImport          = handleConfirmImport;
window._downloadESDLFile       = downloadESDLFile;
window._openGuideModal         = openGuideModal;
window._closeGuideModal        = closeGuideModal;
window._executeImportAction    = executeImportAction;
window._closeImportActionModal = closeImportActionModal;
window.closeImportActionModal  = closeImportActionModal;
