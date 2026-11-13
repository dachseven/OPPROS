// ============================================================
// app.js — Home screen, survey list, init & seed demo
// ============================================================

import { getSurveys, getSurveyById, getAllResponses, isSurveyOpen, getSurveyClosedReason, uid, saveSurveyItem } from './data.js';
import { showScreen } from './data.js';
import { currentUser } from './firebase-config.js';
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

    const categoryMeta = {
      educacion:       { icon: 'ti-school',             color: '#6366F1' },
      tecnologia:      { icon: 'ti-code',               color: '#0284C7' },
      negocios:        { icon: 'ti-briefcase',          color: '#D97706' },
      entretenimiento: { icon: 'ti-device-gamepad-2',   color: '#9333EA' },
      salud:           { icon: 'ti-heart-rate-monitor', color: '#E11D48' },
      opinion:         { icon: 'ti-users',              color: '#059669' },
      ciencia:         { icon: 'ti-flask',              color: '#2563EB' },
      otros:           { icon: 'ti-layout-grid',        color: '#EA580C' }
    };
    const catKey = s.category && categoryMeta[s.category] ? s.category : 'otros';
    const meta = categoryMeta[catKey];
    const color = s.color || meta.color;
    const catIcon = meta.icon;

    return `<div class="survey-card" style="--card-color:${color};--card-glow:${color}33;">
      <div class="survey-card-top-bar">
        <div class="feed-card-icon-badge" style="width:38px;height:38px;font-size:1.2rem;border-radius:12px">
          <i class="ti ${catIcon}"></i>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <span class="feed-category-pill" style="font-size:11px;padding:3px 8px">${t('categories.' + catKey)}</span>
          <span class="badge ${effectiveClass}">${effectiveLabel}</span>
        </div>
      </div>
      <div class="survey-card-header" style="margin-top:0.4rem">
        <h3 style="font-size:1.05rem;font-weight:700;color:var(--text)">${safeTitle}</h3>
      </div>
      <p class="text-muted" style="font-size:13px;line-height:1.5;margin-bottom:0.75rem">${safeDesc}</p>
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
OPPROS — EASY SURVEY DESCRIPTION LANGUAGE (v2.1)
==============================================================

INSTRUCCIONES PARA LA IA (ChatGPT, Gemini, Claude):
Generá siempre la encuesta siguiendo estrictamente esta estructura.
Respondé ÚNICAMENTE con el bloque de código ESDL, sin comentarios ni explicaciones adicionales fuera de las secciones ESDL.

VALORES PERMITIDOS:
- categoria: educacion | tecnologia | negocios | entretenimiento | salud | opinion | ciencia | otros
- estado: active | draft | closed
- visibilidad: public | private_link | private_access
- progreso / paso_a_paso / editable / login / quiz / obligatoria: si | no

MODO PASO A PASO (UNA PREGUNTA A LA VEZ):
Para que la persona responda una sola pregunta a la vez con botón 'Siguiente' y barra de progreso:
  paso_a_paso: si
Alias permitidos: paso_a_paso | step_mode | una_a_la_vez | one_by_one
Por defecto es 'no' (muestra todas las preguntas en una sola página).

TIEMPO LÍMITE (AUTOENTREGA AUTOMÁTICA):
Cuando el tiempo se agota, la encuesta se envía automáticamente con las respuestas cargadas hasta ese momento.
Formatos aceptados para 'tiempo_limite':
  * 15 min        → 15 minutos exactos
  * 1 hora        → 60 minutos
  * 10:30         → 10 minutos 30 segundos (formato mm:ss)
  * 1:15:00       → 1 hora 15 minutos (formato hh:mm:ss)
  * 300 seg       → 300 segundos
  * 0 / no / sin_limite → Sin tiempo límite
Alias: tiempo_limite | limite_tiempo | duracion | duracion_maxima | timer | autoentrega | tiempo_autoentrega

RESPUESTAS CORRECTAS Y PUNTAJES (EVALUACIONES Y QUIZZES):
Cualquier pregunta puede incluir respuesta(s) correcta(s) y puntaje:
- correcta: [valor o valores separados por '|']
- puntos: [número de puntos, ej: 5, 10, etc.] (por defecto 1 si tiene correcta)
Formatos de 'correcta:' según el tipo:
  * una opcion / desplegable / si_no / imagen: correcta: Opción A
  * multiple: correcta: Opción A | Opción B (el usuario debe marcar ambas)
  * texto / texto largo / email: correcta: Buenos Aires | CABA | Capital (acepta sinónimos)
  * numero / deslizable: correcta: 42
  * fecha / hora: correcta: 2026-05-25 | correcta: 14:30
  * calificacion / nps: correcta: 5 | correcta: 10
  * matriz: correcta: Fila 1=Columna A | Fila 2=Columna B
  * ranking: correcta: Elemento 1 | Elemento 2 | Elemento 3 (orden exacto)
  * quiz: quiz_opciones: Opción A=10 | Opción B=0  (o 'correcta: Opción A')

RANGOS DE RESULTADOS (EXÁMENES, NIVELES Y TESTS PERSONALIZADOS):
La sección [RESULTADOS] define los rangos de puntaje que determinan el mensaje/nivel que ve el usuario al finalizar.
Sirve para: rangos de aprobación/desaprobación, niveles de fandom, tests de personalidad, escalas de evaluación, etc.
El sistema ACTIVA QUIZ automáticamente cuando hay resultados definidos.

MÉTODOS PARA DEFINIR RANGOS:

1. BLOQUE CLÁSICO por resultado (máxima flexibilidad):
   R: Nombre del resultado
   desde: 0
   hasta: 39
   descripcion: Mensaje que verá el usuario
   color: #EF4444
   imagen: https://... (opcional)

2. LÍNEA ÚNICA (formato compacto):
   R: 0-3 | Fan Casual | Recién estás empezando tu aventura en el fandom. | #F59E0B
   R: 4-7 | Fan Apasionado | Ya conocés bastante bien el universo. | #3B82F6
   R: 8-10 | Fan Legendario | Sos una leyenda del fandom, nadie sabe más. | #10B981

3. ATAJOS DE APROBACIÓN (solo se especifica el puntaje mínimo para aprobar):
   aprobacion: 60 | Aprobado:¡Felicitaciones! Pasaste el examen. | Desaprobado:Necesitás repasar más.
   (Crea automáticamente los rangos Aprobado/Desaprobado en base al puntaje mínimo)

ALIAS DE SECCIÓN [RESULTADOS]:
   [RESULTADOS] | [RANGOS] | [RANGOS_APROBACION] | [APROBACION] | [EVALUACION] | [NIVELES] | [ESCALA]

ALIAS DE PROPIEDADES EN UN RANGO:
   titulo | nombre (= title)
   desde | min | minimo (= minScore)
   hasta | max | maximo (= maxScore)
   descripcion | desc | mensaje | texto (= description)
   rango | puntos | puntaje | score (= rango "X-Y" directo)

--------------------------------------------------------------
  SECCIÓN 1: METADATOS Y CONFIGURACIÓN GLOBAL
--------------------------------------------------------------

[ENCUESTA]
titulo: Encuesta de Experiencia y Evaluación
descripcion: Tus respuestas nos ayudan a entender tu experiencia y evaluar tus conocimientos.
categoria: tecnologia
estado: active
visibilidad: public
gracias: ¡Muchas gracias por participar!
progreso: si
paso_a_paso: no
editable: no
login: no
limite: 0
tiempo_limite: 30 min
cierre:
quiz: no
emails_restringidos:

--------------------------------------------------------------
  SECCIÓN 2: DEFINICIÓN DE PREGUNTAS
--------------------------------------------------------------

[PREGUNTAS]

# 1. TEXTO CORTO (CON RESPUESTA CORRECTA Y SINÓNIMOS)
Q: ¿Cuál es el satélite natural de la Tierra?
tipo: texto
obligatoria: si
descripcion: Ingresá el nombre común.
correcta: Luna | La Luna
puntos: 2

# 2. TEXTO LARGO (ÁREA DE TEXTO)
Q: ¿Tenés algún comentario adicional o sugerencia?
tipo: texto largo
obligatoria: no

# 3. SELECCIÓN ÚNICA (UNA OPCIÓN / RADIO CON RESPUESTA CORRECTA)
Q: ¿Cuál es el planeta más grande del sistema solar?
tipo: una opcion
opciones: Marte | Júpiter | Saturno | Neptuno
correcta: Júpiter
puntos: 3
obligatoria: si

# 4. SELECCIÓN MÚLTIPLE (CHECKBOXES CON RESPUESTAS CORRECTAS)
Q: ¿Cuáles de estos lenguajes se usan principalmente en la Web?
tipo: multiple
opciones: JavaScript | HTML | Cobol | CSS
correcta: JavaScript | HTML | CSS
puntos: 3
obligatoria: no

# 5. MENÚ DESPLEGABLE (DROPDOWN)
Q: Seleccioná tu provincia o región
tipo: desplegable
opciones: Buenos Aires | CABA | Córdoba | Santa Fe | Mendoza | Otra

# 6. SÍ / NO (BOOLEANO CON RESPUESTA CORRECTA)
Q: ¿El agua hierve a 100°C a nivel del mar?
tipo: si_no
obligatoria: si
correcta: sí
puntos: 1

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

# 10. ENTRADA NUMÉRICA (CON RESPUESTA EXACTA)
Q: ¿En qué año llegó el ser humano a la Luna?
tipo: numero
obligatoria: si
correcta: 1969
puntos: 5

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

# 14. OPCIÓN POR IMÁGENES (CON RESPUESTA CORRECTA)
Q: Seleccioná la imagen que corresponde a un servidor
tipo: imagen
imagenes: Servidor=https://images.unsplash.com/photo-1558494949-ef010cbdcc31 | Smartphone=https://images.unsplash.com/photo-1511707171634-5f897ff02aa9
correcta: Servidor
puntos: 2
multi_imagen: no

# 15. MATRIZ DE OPCIONES (CON RESPUESTAS CORRECTAS POR FILA)
Q: Asocia cada país con su capital
tipo: matriz
filas: Argentina | Francia | Japón
columnas: Buenos Aires | París | Tokio | Roma
correcta: Argentina=Buenos Aires | Francia=París | Japón=Tokio
puntos: 6

# 16. RANKING / ORDENAMIENTO (CON SECUENCIA CORRECTA)
Q: Ordená cronológicamente las siguientes etapas de la historia
tipo: ranking
elementos: Edad Antigua | Edad Media | Edad Moderna | Edad Contemporánea
correcta: Edad Antigua | Edad Media | Edad Moderna | Edad Contemporánea
puntos: 4

# 17. PREGUNTA DE QUIZ / TEST (PUNTAJES PERSONALIZADOS POR OPCIÓN)
Q: ¿Cuál es el océano más grande de la Tierra?
tipo: quiz
quiz_opciones: Pacífico=10 | Atlántico=0 | Índico=0 | Ártico=0
correcta: Pacífico

# CONDICIONALES ENTRE PREGUNTAS (OPCIONAL)
Q: ¿Por qué calificaste como Malo?
tipo: texto largo
condicion: P3 = "Malo"

--------------------------------------------------------------
  SECCIÓN 3: RESULTADOS / RANGOS (EXAMEN, TEST, ESCALA DE NIVELES)
  Funciona con quiz: si O automáticamente con [RESULTADOS]
--------------------------------------------------------------

# MÉTODO 1 — Bloques clásicos (máxima flexibilidad):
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

# MÉTODO 2 — Línea única compacta (para IAs, ideal para tests de fandom/personalidad):
# R: min-max | Título | Descripción | #color
[RESULTADOS]
R: 0-3 | Fan Casual | Recién estás descubriendo el universo. | #F59E0B
R: 4-6 | Fan Apasionado | Ya conocés bastante bien el mundo. | #3B82F6
R: 7-9 | Fan Legendario | Sos una leyenda, nadie sabe más que vos. | #10B981
R: 10-10 | Fan Absoluto | Nivel máximo. Sos la enciclopedia viviente. | #8B5CF6

# MÉTODO 3 — Atajo de aprobación en una sola línea (exámenes):
# Se escribe en la sección [ENCUESTA], activa quiz automáticamente
[ENCUESTA]
titulo: Examen de Matemáticas
aprobacion: 60 | Aprobado:¡Pasaste con éxito! | Desaprobado:Necesitás estudiar más.

# ALIAS DE SECCIÓN [RESULTADOS]:
# [RANGOS] | [RANGOS_APROBACION] | [APROBACION] | [EVALUACION] | [NIVELES] | [ESCALA]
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
