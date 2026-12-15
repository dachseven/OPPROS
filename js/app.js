// ============================================================
// app.js — Home screen, survey list, init & seed demo
// ============================================================

import { getSurveys, getSurveyById, getAllResponses, isSurveyOpen, getSurveyClosedReason, uid, saveSurveyItem } from './data.js';
import { showScreen } from './data.js';
import { currentUser } from './firebase-config.js';
import { parseSurveyText, serializeSurvey } from './parser.js';
import { t } from './i18n.js?v=3';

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

  // Auditoría psicométrica y de calidad de opciones
  const psychometricWarnings = [];
  let firstOptCorrectCount = 0;
  let totalWithCorrect = 0;

  (survey.questions || []).forEach((q, idx) => {
    // 1. Preguntas de selección sin opciones
    if (['single', 'multi', 'dropdown'].includes(q.type) && (!q.options || !q.options.length)) {
      psychometricWarnings.push(`P${idx + 1}: Es de selección pero no tiene opciones de respuesta definidas.`);
    }

    if (q.hasCorrectAnswer && Array.isArray(q.options) && q.options.length > 1) {
      totalWithCorrect++;
      const correctAns = Array.isArray(q.correctAnswers) ? q.correctAnswers[0] : (q.correctAnswer || '');
      const normCorrect = String(correctAns || '').trim().toLowerCase();

      // Verificar si la respuesta correcta siempre está en la primera opción
      if (q.options[0] && q.options[0].trim().toLowerCase() === normCorrect) {
        firstOptCorrectCount++;
      }

      // 2. Detección de tautologías o auto-revelación (la pregunta contiene la respuesta)
      if (normCorrect.length >= 4 && q.text && q.text.toLowerCase().includes(normCorrect)) {
        psychometricWarnings.push(`P${idx + 1}: El enunciado parece contener o regalar la respuesta correcta ("${escapeHtml(correctAns)}").`);
      }

      // 3. Patrón delator de longitud (la correcta es mucho más larga que los distractores)
      const correctLen = String(correctAns).length;
      const distractors = q.options.filter(o => o.trim().toLowerCase() !== normCorrect);
      if (distractors.length > 0) {
        const avgDistractorLen = distractors.reduce((a, b) => a + b.length, 0) / distractors.length;
        if (correctLen > 2.2 * avgDistractorLen && correctLen > 25) {
          psychometricWarnings.push(`P${idx + 1}: La respuesta correcta es notablemente más larga que las demás opciones (patrón delator).`);
        }
      }
    }
  });

  if (totalWithCorrect >= 4 && firstOptCorrectCount === totalWithCorrect) {
    psychometricWarnings.push(`Patrón de posición: Todas las respuestas correctas (${totalWithCorrect}) están en la primera opción.`);
  }

  let msg = `<i class="ti ti-check"></i> <strong>${escapeHtml(survey.title)}</strong> — ${survey.questions.length} pregunta(s) detectada(s).`;
  if (errors.length) {
    msg += `<br><small style="color:var(--warn)">Avisos del parser: ${errors.map(e => `• ${escapeHtml(e)}`).join('; ')}</small>`;
  }
  if (psychometricWarnings.length) {
    msg += `<div style="margin-top:8px;padding:8px 12px;background:#FFFBEB;border:1px solid #FCD34D;border-radius:6px;color:#92400E;font-size:12px;text-align:left">
      <div style="font-weight:700;margin-bottom:4px;display:flex;align-items:center;gap:6px">
        <i class="ti ti-alert-triangle"></i> Avisos de Calidad Psicométrica detectados:
      </div>
      ${psychometricWarnings.map(w => `<div style="margin-bottom:2px">• ${w}</div>`).join('')}
    </div>`;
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

export function getMasterESDLPrompt() {
  return `==============================================================
GUÍA Y ESPECIFICACIÓN DE FORMATO ESDL PARA IA — OPPROS
EASY SURVEY DEFINITION LANGUAGE (v3.0)
==============================================================

[ROL DE LA IA]
Actúa como especialista en diseño de encuestas, evaluaciones y cuestionarios.
Tu objetivo es generar cuestionarios en formato ESDL claros, equilibrados y técnicamente correctos.

==============================================================
PAUTAS DE CALIDAD Y REDACCIÓN
==============================================================

1. CLARIDAD EN EL ENUNCIADO:
   - No reveles la respuesta correcta ni incluyas pistas evidentes dentro del texto de la pregunta.
   - Ejemplo correcto:
     Q: ¿En qué disciplina deportiva profesional se destacó LeBron James?
     tipo: una opcion
     opciones: Béisbol profesional | Baloncesto | Fútbol americano | Atletismo
     correcta: Baloncesto

2. SIMETRÍA EN LAS OPCIONES:
   - La opción correcta y los distractores deben mantener longitud y nivel de detalle similares.
   - Evita redactar la respuesta correcta con explicaciones extensas mientras los distractores son palabras breves.

3. DISTRACTORES HOMOGÉNEOS Y VEROSÍMILES:
   - Todas las opciones deben pertenecer a la misma categoría temática y tener sentido dentro del contexto de la pregunta.

4. DISTRIBUCIÓN EQUILIBRADA DE RESPUESTAS CORRECTAS:
   - Alterna la posición de la respuesta correcta a lo largo del cuestionario (no la sitúes siempre en el primer lugar).

5. ESPECIFICACIÓN COMPLETA DE OPCIONES:
   - Toda pregunta de selección ('una opcion', 'multiple', 'desplegable', 'quiz') debe listar obligatoriamente sus opciones.
     opciones: Roma, capital de Italia | París, capital de Francia | Madrid, capital de España | Berlín, capital de Alemania

3. REGLA DE HOMOGENEIDAD Y PLAUSIBILIDAD DE DISTRACTORES:
   - Todos los distractores DEBEN pertenecer exactamente a la misma categoría conceptual y ser verosímiles en el contexto.
   - Si la pregunta es sobre deportes, las 4 opciones deben ser deportes reales. NUNCA mezcles videojuegos, comidas o conceptos absurdos.
   - ❌ ERROR: "¿A qué deporte juega Lionel Messi?" -> Opciones: Fútbol | Minecraft | FIFA 24 | Call of Duty
   - ✅ CORRECTO: "¿Qué deporte practica profesionalmente Lionel Messi?" -> Opciones: Fútbol asociación | Baloncesto | Tenis profesional | Rugby

4. REGLA DE DISTRIBUCIÓN ALEATORIA DE LA RESPUESTA CORRECTA:
   - NUNCA coloques la respuesta correcta siempre en la opción A ni siempre en la opción C.
   - Distribuye las respuestas correctas de forma variada y equilibrada en todo el cuestionario.

5. REGLA DE COMPLETITUD Y SINTAXIS ESTRICTA:
   - Toda pregunta de selección ('una opcion', 'multiple', 'desplegable', 'quiz') DEBE incluir explícitamente sus opciones.
   - Formato estándar recomendado:
     Q: ¿Cuál es el océano más extenso de la Tierra?
     tipo: una opcion
     opciones: Océano Atlántico | Océano Pacífico | Océano Índico | Océano Ártico
     correcta: Océano Pacífico
     puntos: 2

==============================================================
ESTRUCTURA GENERAL DEL ARCHIVO ESDL
==============================================================

[ENCUESTA]
titulo: [Título del cuestionario o evaluación]
descripcion: [Breve descripción del propósito]
categoria: educacion | tecnologia | negocios | entretenimiento | salud | opinion | ciencia | otros
estado: active
visibilidad: public | private_link | private_access
progreso: si
paso_a_paso: si | no   # 'si' muestra 1 pregunta a la vez con botón Siguiente
tiempo_limite: 15 min  # o '0' para sin límite
gracias: ¡Gracias por completar la evaluación!

[PREGUNTAS]

# 1. SELECCIÓN ÚNICA CON RESPUESTA CORRECTA Y PUNTOS
Q: ¿Cuál es la unidad básica funcional del sistema nervioso humano?
tipo: una opcion
opciones: La nefrona renal | La neurona cerebral | El miocito cardíaco | El osteocito óseo
correcta: La neurona cerebral
puntos: 5
obligatoria: si

# 2. SELECCIÓN MÚLTIPLE (TODAS LAS CORRECTAS SON OBLIGATORIAS)
Q: ¿Cuáles de las siguientes fuentes energéticas son consideradas renovables?
tipo: multiple
opciones: Energía solar | Carbón mineral | Energía eólica | Petróleo crudo
correcta: Energía solar | Energía eólica
puntos: 10
obligatoria: si

# 3. TEXTO CORTO (CON SINÓNIMOS ACEPTADOS)
Q: ¿Cuál es el satélite natural de la Tierra?
tipo: texto
correcta: Luna | La Luna
puntos: 3

# 4. MATRIZ ASOCIATIVA (FILAS = COLUMNAS)
Q: Asocia cada país con su respectiva capital
tipo: matriz
filas: Argentina | Francia | Japón
columnas: Buenos Aires | París | Tokio | Roma
correcta: Argentina=Buenos Aires | Francia=París | Japón=Tokio
puntos: 6

# 5. TEST DE PERFILES / ARQUETIPOS (LIDERAZGO, PERSONALIDAD, PERSONAJES)
# En este tipo de test, cada respuesta suma a un perfil diferente:
[PERFILES]
PERFIL: visionario | Líder Visionario
descripcion: Inspirás con una visión clara de futuro y entusiasmo contagioso.
color: #4F46E5

PERFIL: democratico | Líder Democrático
descripcion: Fomentás el consenso, la participación activa y el trabajo en equipo.
color: #10B981

PERFIL: coach | Líder Coach
descripcion: Ayudás a cada integrante a identificar sus fortalezas y crecer.
color: #F59E0B

# 6. RANGOS DE RESULTADO / ESCALAS PARA EXÁMENES
[RESULTADOS]
R: Aprobado con Distinción
desde: 85
hasta: 100
descripcion: Demostraste un dominio sobresaliente y riguroso de la materia.
color: #10B981

R: Aprobado
desde: 60
hasta: 84
descripcion: Aprobaste satisfactoriamente demostrando comprensión de los conceptos clave.
color: #3B82F6

R: Necesita Repasar
desde: 0
hasta: 59
descripcion: Se sugiere repasar los fundamentos antes de rendir una nueva instancia.
color: #EF4444

==============================================================
INSTRUCCIÓN FINAL PARA LA IA:
Generá la encuesta solicitada respetando estrictamente todas las reglas psicométricas y de formato.
Responde ÚNICAMENTE con el bloque ESDL dentro de \`\`\`esdl o \`\`\`. Sin textos antes ni después.
==============================================================`;
}

export async function copyMasterAIPrompt() {
  const promptText = getMasterESDLPrompt();
  try {
    await navigator.clipboard.writeText(promptText);
    alert('📋 Instrucciones de formato ESDL copiadas al portapapeles.\n\nPegalas en ChatGPT, Gemini o Claude junto con el tema de tu cuestionario.');
  } catch (err) {
    const ta = document.createElement('textarea');
    ta.value = promptText;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    alert('📋 Instrucciones de formato ESDL copiadas al portapapeles.');
  }
}

export function downloadESDLFile() {
  const text = getMasterESDLPrompt();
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
window.copyMasterAIPrompt = copyMasterAIPrompt;
window.getMasterESDLPrompt = getMasterESDLPrompt;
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
window._copyMasterAIPrompt     = copyMasterAIPrompt;
window._openGuideModal         = openGuideModal;
window._closeGuideModal        = closeGuideModal;
window._executeImportAction    = executeImportAction;
window._closeImportActionModal = closeImportActionModal;
window.closeImportActionModal  = closeImportActionModal;
