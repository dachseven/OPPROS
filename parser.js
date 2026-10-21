// ============================================================
// parser.js — Encuestario Survey Definition Language (ESDL)
// Parses .survey text files into survey objects compatible
// with the SurveyLab data model.
// ============================================================

// ---- Tiny UID (same logic as data.js) ----------------------
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ============================================================
// SECURITY — Sanitize all string values before use
// ============================================================

const MAX_FILE_SIZE   = 10_000_000; // 10 MB – límite ampliado para encuestas masivas
const MAX_QUESTIONS   = 1000;       // hasta 1000 preguntas por encuesta
const MAX_OPTIONS     = 250;        // hasta 250 opciones por pregunta
const MAX_STR_LEN     = 10000;      // hasta 10000 caracteres por campo
const MAX_TITLE_LEN   = 500;
const ALLOWED_STATUSES = new Set(['draft', 'active', 'closed']);

// Strip HTML tags, null bytes, control chars (keep newlines for textarea fields)
function sanitizeStr(raw, maxLen = MAX_STR_LEN) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\0/g, '')                        // null bytes
    .replace(/<[^>]*>/g, '')                   // HTML tags
    .replace(/javascript\s*:/gi, '')           // JS protocol
    .replace(/on\w+\s*=/gi, '')                // event handlers
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') // control chars
    .slice(0, maxLen)
    .trim();
}

// Validate a URL: must be https, no data: or javascript: URIs
function sanitizeUrl(raw) {
  const s = sanitizeStr(raw, 500);
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return '';
    return s;
  } catch {
    return '';
  }
}

// Validate hex color
function sanitizeColor(raw) {
  const s = sanitizeStr(raw, 20);
  return /^#[0-9A-Fa-f]{3,8}$/.test(s) ? s : '#C86A08';
}

// Validate date string YYYY-MM-DD
function sanitizeDate(raw) {
  const s = sanitizeStr(raw, 20);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

// ============================================================
// MAIN PARSE FUNCTION
// Input:  raw text string (contents of a .survey / .txt file)
// Output: { survey, errors[] }  — survey is null if fatal error
// ============================================================
export function parseSurveyText(raw) {
  // ---- Size gate ----
  if (typeof raw !== 'string') return { survey: null, errors: ['Entrada inválida.'] };
  if (raw.length > MAX_FILE_SIZE) {
    return { survey: null, errors: [`El archivo supera el tamaño máximo permitido (${MAX_FILE_SIZE / 1000} KB).`] };
  }

  const errors = [];
  const lines  = raw.split(/\r?\n/);

  // ---- State machine ----
  const survey = {
    id:            uid(),
    title:         'Sin título',
    description:   '',
    status:        'draft',
    // FIX: campo visibility ausente hace que fetchPublicSurveys() nunca devuelva
    // esta encuesta (filtra por visibility == "public" y un campo ausente no matchea).
    // Se importa como private_link para que el usuario la revise antes de publicar.
    visibility:    'private_link',
    thanks:        '¡Gracias por tu respuesta!',
    showProgress:  true,
    allowEdit:     false,
    requireLogin:  false,
    responseLimit: 0,
    closeDate:     '',
    isQuiz:        false,
    quizResults:   [],
    questions:     [],
    createdAt:     Date.now(),
  };

  let i          = 0;
  let section    = 'header';
  let currentQ   = null;

  // ---- helpers ----
  const push = () => {
    if (currentQ) {
      if (!currentQ.text) errors.push(`Pregunta sin texto cerca de línea ${i}`);
      if (currentQ.hasCorrectAnswer) {
        if (currentQ.points == null) {
          currentQ.points = 1;
        }
        if (currentQ.type === 'matrix' && Array.isArray(currentQ.correctAnswers)) {
          const matrixMap = {};
          for (const item of currentQ.correctAnswers) {
            const eq = item.indexOf('=');
            if (eq >= 0) {
              const row = sanitizeStr(item.slice(0, eq).trim(), 200);
              const col = sanitizeStr(item.slice(eq + 1).trim(), 200);
              if (row) matrixMap[row] = col;
            }
          }
          currentQ.correctAnswers = matrixMap;
        }
      }
      survey.questions.push(currentQ);
      currentQ = null;
    }
  };

  const parseBool = (v) => /^(true|si|sí|yes|1|on)$/i.test(v.trim());
  const parseNum  = (v) => { const n = Number(v.trim()); return isNaN(n) ? 0 : n; };
  const kv        = (line) => {
    const idx = line.indexOf(':');
    if (idx < 0) return [line.trim().toLowerCase(), ''];
    const k = line.slice(0, idx).trim().toLowerCase();
    let v = line.slice(idx + 1).trim();
    // Remover comentarios inline con ' #' (ej: 'active # borrador')
    const hashIdx = v.indexOf(' #');
    if (hashIdx >= 0) {
      v = v.slice(0, hashIdx).trim();
    }
    // Si no es un campo de color y el valor empieza con '#' (ej: cierre: # vacio)
    if (k !== 'color' && k !== 'color_tema' && k !== 'theme' && v.startsWith('#')) {
      v = '';
    }
    return [k, v];
  };

  while (i < lines.length) {
    const raw_line = lines[i];
    const line     = raw_line.trim();
    i++;

    if (!line || line.startsWith('#')) continue;

    // ---- Section markers ----
    if (/^\[ENCUESTA\]$/i.test(line) || /^\[SURVEY\]$/i.test(line)) {
      push(); section = 'header'; continue;
    }
    if (/^\[PREGUNTAS?\]$/i.test(line) || /^\[QUESTIONS?\]$/i.test(line)) {
      push(); section = 'questions'; continue;
    }
    if (/^\[RESULTADOS?\]$/i.test(line) || /^\[RESULTS?\]$/i.test(line)) {
      push(); section = 'results'; continue;
    }

    // ---- HEADER section ----
    if (section === 'header') {
      const [k, v] = kv(line);
      switch (k) {
        case 'titulo':
        case 'title':         survey.title         = sanitizeStr(v, MAX_TITLE_LEN); break;
        case 'descripcion':
        case 'description':   survey.description   = sanitizeStr(v); break;
        case 'estado':
        case 'status': {
          const st = v.toLowerCase().trim();
          survey.status = ALLOWED_STATUSES.has(st) ? st : 'draft';
          break;
        }
        case 'gracias':
        case 'thanks':        survey.thanks        = sanitizeStr(v); break;
        case 'progreso':
        case 'progress':      survey.showProgress  = parseBool(v); break;
        case 'editable':
        case 'allowedit':     survey.allowEdit     = parseBool(v); break;
        case 'login':
        case 'requirelogin':  survey.requireLogin  = parseBool(v); break;
        case 'limite':
        case 'responselimit': {
          const lim = parseNum(v);
          survey.responseLimit = (lim >= 0 && lim <= 1_000_000) ? Math.floor(lim) : 0;
          break;
        }
        case 'tiempo_limite':
        case 'limite_tiempo':
        case 'timelimit': {
          const lim = parseNum(v);
          survey.timeLimit = (lim >= 0 && lim <= 86400) ? Math.floor(lim) : 0;
          break;
        }
        case 'cierre':
        case 'closedate':     survey.closeDate     = sanitizeDate(v); break;
        case 'visibilidad':
        case 'visibility': {
          const vis = v.toLowerCase().trim();
          const visMap = { publica: 'public', privada: 'private_link', restringida: 'private_access' };
          const allowed = new Set(['public', 'private_link', 'private_access']);
          survey.visibility = visMap[vis] || (allowed.has(vis) ? vis : 'private_link');
          break;
        }
        case 'quiz':
        case 'isquiz':        survey.isQuiz        = parseBool(v); break;
        case 'emails_restringidos':
        case 'emails_autorizados':
        case 'restricted_emails':
        case 'emails':
          survey.restrictedEmails = v.split(/[|,]/)
            .map(e => sanitizeStr(e.trim().toLowerCase(), 150))
            .filter(Boolean);
          break;
        case 'categoria':
        case 'category':
        case 'cat':
          survey.category = sanitizeStr(v.toLowerCase().trim(), 50);
          break;
        case 'color':
        case 'color_tema':
        case 'theme':
          survey.color = sanitizeColor(v);
          break;
        default:
          errors.push(`Encabezado desconocido: "${sanitizeStr(k, 50)}" (línea ${i})`);
      }
      continue;
    }

    // ---- QUESTIONS section ----
    if (section === 'questions') {
      if (survey.questions.length >= MAX_QUESTIONS && !currentQ) {
        errors.push(`Se alcanzó el límite de ${MAX_QUESTIONS} preguntas. El resto fue ignorado.`);
        break;
      }

      if (/^(Q|PREGUNTA)\s*:/i.test(line) || /^---+$/.test(line)) {
        push();
        currentQ = { id: uid(), type: 'text', text: '', required: false, condition: null, options: [] };
        const text = line.replace(/^(Q|PREGUNTA)\s*:/i, '').trim();
        if (text) currentQ.text = sanitizeStr(text);
        continue;
      }

      if (!currentQ) {
        errors.push(`Línea fuera de pregunta (línea ${i}): "${sanitizeStr(line, 60)}"`);
        continue;
      }

      const [k, v] = kv(line);
      switch (k) {
        case 'texto':
        case 'text':        currentQ.text        = sanitizeStr(v); break;
        case 'tipo':
        case 'type':        currentQ.type        = mapType(v, errors, i); break;
        case 'obligatoria':
        case 'required':    currentQ.required    = parseBool(v); break;
        case 'descripcion':
        case 'desc':
        case 'description': currentQ.description = sanitizeStr(v); break;

        case 'opciones':
        case 'options':
          currentQ.options = v.split('|')
            .map(o => sanitizeStr(o.trim(), 300))
            .filter(Boolean)
            .slice(0, MAX_OPTIONS);
          break;

        case 'min':         currentQ.sliderMin   = parseNum(v); break;
        case 'max':         currentQ.sliderMax   = parseNum(v); break;
        case 'paso':
        case 'step':        currentQ.sliderStep  = Math.max(0.01, parseNum(v)); break;
        case 'etiqueta_izq':
        case 'labelleft':   currentQ.labelLeft   = sanitizeStr(v, 100); break;
        case 'etiqueta_der':
        case 'labelright':  currentQ.labelRight  = sanitizeStr(v, 100); break;

        case 'estrellas':
        case 'stars': {
          const s = parseNum(v);
          currentQ.stars = (s >= 1 && s <= 10) ? Math.floor(s) : 5;
          break;
        }

        case 'filas':
        case 'rows':
          currentQ.matrixRows = v.split('|').map(r => sanitizeStr(r.trim(), 200)).filter(Boolean).slice(0, MAX_OPTIONS);
          break;
        case 'columnas':
        case 'cols':
          currentQ.matrixCols = v.split('|').map(c => sanitizeStr(c.trim(), 200)).filter(Boolean).slice(0, MAX_OPTIONS);
          break;

        case 'elementos':
        case 'items':
          currentQ.rankingItems = v.split('|').map(x => sanitizeStr(x.trim(), 200)).filter(Boolean).slice(0, MAX_OPTIONS);
          break;

        case 'imagenes':
        case 'images':
          currentQ.imageOpts = v.split('|').map(pair => {
            const eq = pair.indexOf('=');
            if (eq < 0) return { label: sanitizeStr(pair.trim(), 200), imageUrl: '' };
            return {
              label:    sanitizeStr(pair.slice(0, eq).trim(), 200),
              imageUrl: sanitizeUrl(pair.slice(eq + 1).trim())
            };
          }).filter(Boolean).slice(0, MAX_OPTIONS);
          break;
        case 'multi_imagen':
        case 'imagemulti':  currentQ.imageMulti = parseBool(v); break;

        case 'quiz_opciones':
        case 'quizopts':
          currentQ.quizOpts = v.split('|').map(pair => {
            const eq = pair.lastIndexOf('=');
            if (eq < 0) return { label: sanitizeStr(pair.trim(), 300), points: 0 };
            const pts = parseNum(pair.slice(eq + 1));
            return {
              label:  sanitizeStr(pair.slice(0, eq).trim(), 300),
              points: Math.max(-10000, Math.min(10000, pts))
            };
          }).filter(Boolean).slice(0, MAX_OPTIONS);
          break;
        case 'quiz_multi':
        case 'quizmulti':   currentQ.quizMulti  = parseBool(v); break;

        case 'correcta':
        case 'correctas':
        case 'correct':
        case 'correctanswer':
        case 'correctanswers':
          currentQ.hasCorrectAnswer = true;
          currentQ.correctAnswers = v.split('|')
            .map(x => sanitizeStr(x.trim(), 300))
            .filter(Boolean)
            .slice(0, MAX_OPTIONS);
          break;

        case 'puntos':
        case 'points':
        case 'puntaje':
        case 'score':
          currentQ.points = Math.max(0, parseNum(v));
          break;

        case 'condicion':
        case 'condition':
          currentQ.condition = parseCondition(v, survey.questions, errors, i);
          break;

        default:
          errors.push(`Propiedad desconocida en pregunta: "${sanitizeStr(k, 50)}" (línea ${i})`);
      }
      continue;
    }

    // ---- RESULTS section ----
    if (section === 'results') {
      if (/^(R|RESULTADO)\s*:/i.test(line)) {
        const title = sanitizeStr(line.replace(/^(R|RESULTADO)\s*:/i, '').trim(), MAX_TITLE_LEN);
        survey.quizResults.push({
          title:       title || 'Resultado',
          minScore:    0,
          maxScore:    100,
          description: '',
          color:       '#4F46E5',
          imageUrl:    ''
        });
        continue;
      }

      if (!survey.quizResults.length) {
        errors.push(`Línea fuera de bloque de resultado (línea ${i}): "${sanitizeStr(line, 60)}"`);
        continue;
      }
      const last = survey.quizResults[survey.quizResults.length - 1];
      const [k, v] = kv(line);
      switch (k) {
        case 'titulo':
        case 'title':       last.title       = sanitizeStr(v, MAX_TITLE_LEN); break;
        case 'desde':
        case 'min':
        case 'minscore':    last.minScore    = parseNum(v); break;
        case 'hasta':
        case 'max':
        case 'maxscore':    last.maxScore    = parseNum(v); break;
        case 'descripcion':
        case 'description': last.description = sanitizeStr(v); break;
        case 'color':       last.color       = sanitizeColor(v); break;
        case 'imagen':
        case 'imageurl':    last.imageUrl    = sanitizeUrl(v); break;
        default:
          errors.push(`Propiedad desconocida en resultado: "${sanitizeStr(k, 50)}" (línea ${i})`);
      }
      continue;
    }
  }

  // Push last open question
  push();

  if (!survey.title || survey.title === 'Sin título') {
    errors.push('La encuesta no tiene título (titulo: Mi encuesta)');
  }

  return { survey, errors };
}

// ============================================================
// HELPER: map human-friendly type name → internal type key
// ============================================================
function mapType(raw, errors, lineNum) {
  const map = {
    'texto':       'text',
    'texto corto': 'text',
    'texto largo': 'textarea',
    'area':        'textarea',
    'parrafo':     'textarea',
    'párrafo':     'textarea',
    'una opcion':  'single',
    'una opción':  'single',
    'opcion unica':'single',
    'opción única':'single',
    'opcion simple':'single',
    'opción simple':'single',
    'radio':       'single',
    'multiple':    'multi',
    'múltiple':    'multi',
    'seleccion':   'multi',
    'selección':   'multi',
    'checkbox':    'multi',
    'casilla':     'multi',
    'casillas':    'multi',
    'deslizable':  'slider',
    'rango':       'slider',
    'escala':      'slider',
    'calificacion':'rating',
    'calificación':'rating',
    'puntuacion':  'rating',
    'puntuación':  'rating',
    'estrellas':   'rating',
    'nps':         'nps',
    'numero':      'number',
    'número':      'number',
    'fecha':       'date',
    'hora':        'time',
    'email':       'email',
    'correo':      'email',
    'imagen':      'image_choice',
    'imagenes':    'image_choice',
    'imágenes':    'image_choice',
    'matriz':      'matrix',
    'ranking':     'ranking',
    'orden':       'ranking',
    'desplegable': 'dropdown',
    'lista':       'dropdown',
    'lista desplegable': 'dropdown',
    'menu':        'dropdown',
    'menú':        'dropdown',
    'opcion':      'single',
    'opción':      'single',
    'opciones':    'single',
    'seleccion unica': 'single',
    'selección única': 'single',
    'seleccion simple': 'single',
    'selección simple': 'single',
    'una sola opcion': 'single',
    'una sola opción': 'single',
    'opcion multiple': 'multi',
    'opción múltiple': 'multi',
    'multiple choice': 'multi',
    'varias opciones': 'multi',
    'si o no':     'yes_no',
    'sí o no':     'yes_no',
    'si/no':       'yes_no',
    'sí/no':       'yes_no',
    'verdadero/falso': 'yes_no',
    'v/f':         'yes_no',
    'quiz':        'quiz',
    'test':        'quiz',
    'cuestionario': 'quiz',
    'evaluacion':  'quiz',
    'evaluación':  'quiz',
    // English fallback
    'text':          'text',
    'textarea':      'textarea',
    'single':        'single',
    'multi':         'multi',
    'slider':        'slider',
    'rating':        'rating',
    'number':        'number',
    'date':          'date',
    'time':          'time',
    'image_choice':  'image_choice',
    'image':         'image_choice',
    'matrix':        'matrix',
    'dropdown':      'dropdown',
    'yes_no':        'yes_no',
  };
  const key = raw.trim().toLowerCase();
  if (map[key]) return map[key];
  errors.push(`Tipo de pregunta desconocido: "${sanitizeStr(raw, 50)}" (línea ${lineNum}). Se usará "text".`);
  return 'text';
}

// ============================================================
// HELPER: parse condition string
// ============================================================
function parseCondition(raw, questionsSoFar, errors, lineNum) {
  const s = raw.trim();
  const match = s.match(/^P(\d+)\s*(!=|>=|<=|=|contiene|contains|respondida|answered)\s*"?([^"]*)"?$/i);
  if (!match) {
    errors.push(`Condición no reconocida: "${sanitizeStr(raw, 80)}" (línea ${lineNum}). Formato: P2 = "Valor"`);
    return null;
  }

  const pNum   = parseInt(match[1], 10) - 1;
  const opRaw  = match[2].toLowerCase();
  const value  = sanitizeStr(match[3].trim(), 300);

  const sourceQ = questionsSoFar[pNum];
  if (!sourceQ) {
    errors.push(`Condición referencia P${pNum + 1} que aún no existe (línea ${lineNum})`);
    return null;
  }

  const opMap = {
    '=':          'equals',
    '!=':         'not_equals',
    '>=':         'gte',
    '<=':         'lte',
    'contiene':   'contains',
    'contains':   'contains',
    'respondida': 'answered',
    'answered':   'answered',
  };

  return {
    questionId: sourceQ.id,
    operator:   opMap[opRaw] || 'equals',
    value,
  };
}

// ============================================================
// SERIALIZER: survey object → ESDL text
// ============================================================
export function serializeSurvey(survey) {
  const lines = [];
  const bool  = (v) => v ? 'si' : 'no';

  lines.push('[ENCUESTA]');
  lines.push(`titulo: ${survey.title || 'Sin título'}`);
  if (survey.description) lines.push(`descripcion: ${survey.description}`);
  lines.push(`estado: ${survey.status || 'draft'}`);
  lines.push(`visibilidad: ${survey.visibility || 'public'}`);
  lines.push(`gracias: ${survey.thanks || '¡Gracias!'}`);
  lines.push(`progreso: ${bool(survey.showProgress)}`);
  lines.push(`editable: ${bool(survey.allowEdit)}`);
  lines.push(`login: ${bool(survey.requireLogin)}`);
  if (survey.responseLimit) lines.push(`limite: ${survey.responseLimit}`);
  if (survey.timeLimit)     lines.push(`tiempo_limite: ${survey.timeLimit}`);
  if (survey.closeDate)     lines.push(`cierre: ${survey.closeDate}`);
  if (survey.isQuiz)        lines.push(`quiz: si`);
  if (survey.restrictedEmails?.length) lines.push(`emails_restringidos: ${survey.restrictedEmails.join(' | ')}`);
  if (survey.category)      lines.push(`categoria: ${survey.category}`);
  if (survey.color)         lines.push(`color: ${survey.color}`);
  lines.push('');

  lines.push('[PREGUNTAS]');
  for (const q of (survey.questions || [])) {
    lines.push('');
    lines.push(`Q: ${q.text || ''}`);
    lines.push(`tipo: ${humanType(q.type)}`);
    if (q.required)     lines.push(`obligatoria: si`);
    if (q.description)  lines.push(`descripcion: ${q.description}`);

    switch (q.type) {
      case 'single':
      case 'multi':
      case 'dropdown':
        if (q.options?.length) lines.push(`opciones: ${q.options.join(' | ')}`);
        break;
      case 'slider':
        lines.push(`min: ${q.sliderMin ?? 0}`);
        lines.push(`max: ${q.sliderMax ?? 100}`);
        lines.push(`paso: ${q.sliderStep ?? 1}`);
        if (q.labelLeft)  lines.push(`etiqueta_izq: ${q.labelLeft}`);
        if (q.labelRight) lines.push(`etiqueta_der: ${q.labelRight}`);
        break;
      case 'rating':
        lines.push(`estrellas: ${q.stars || 5}`);
        break;
      case 'matrix':
        if (q.matrixRows?.length) lines.push(`filas: ${q.matrixRows.join(' | ')}`);
        if (q.matrixCols?.length) lines.push(`columnas: ${q.matrixCols.join(' | ')}`);
        break;
      case 'ranking':
        if (q.rankingItems?.length) lines.push(`elementos: ${q.rankingItems.join(' | ')}`);
        break;
      case 'image_choice':
        if (q.imageOpts?.length)
          lines.push(`imagenes: ${q.imageOpts.map(o => `${o.label}=${o.imageUrl||''}`).join(' | ')}`);
        if (q.imageMulti) lines.push(`multi_imagen: si`);
        break;
      case 'quiz':
        if (q.quizOpts?.length)
          lines.push(`quiz_opciones: ${q.quizOpts.map(o => `${o.label}=${o.points ?? 0}`).join(' | ')}`);
        if (q.quizMulti) lines.push(`quiz_multi: si`);
        break;
    }

    if (q.hasCorrectAnswer) {
      if (q.type === 'matrix' && typeof q.correctAnswers === 'object' && q.correctAnswers && !Array.isArray(q.correctAnswers)) {
        const entries = Object.entries(q.correctAnswers);
        if (entries.length) {
          lines.push(`correcta: ${entries.map(([r, c]) => `${r}=${c}`).join(' | ')}`);
        }
      } else if (Array.isArray(q.correctAnswers) && q.correctAnswers.length) {
        lines.push(`correcta: ${q.correctAnswers.join(' | ')}`);
      }
      if (q.points != null && q.points !== 0) {
        lines.push(`puntos: ${q.points}`);
      }
    }

    if (q.condition?.questionId) {
      const srcIdx = survey.questions.findIndex(x => x.id === q.condition.questionId);
      const opMap  = { equals:'=', not_equals:'!=', gte:'>=', lte:'<=', contains:'contiene', answered:'respondida' };
      const op     = opMap[q.condition.operator] || '=';
      const val    = q.condition.operator === 'answered' ? '' : ` "${q.condition.value}"`;
      if (srcIdx >= 0) lines.push(`condicion: P${srcIdx + 1} ${op}${val}`);
    }
  }

  if (survey.isQuiz && survey.quizResults?.length) {
    lines.push('');
    lines.push('[RESULTADOS]');
    for (const r of survey.quizResults) {
      lines.push('');
      lines.push(`R: ${r.title}`);
      lines.push(`desde: ${r.minScore ?? 0}`);
      lines.push(`hasta: ${r.maxScore ?? 100}`);
      if (r.description) lines.push(`descripcion: ${r.description}`);
      if (r.color)       lines.push(`color: ${r.color}`);
      if (r.imageUrl)    lines.push(`imagen: ${r.imageUrl}`);
    }
  }

  return lines.join('\n');
}

function humanType(t) {
  const map = {
    text:'texto', textarea:'texto largo', single:'una opcion', multi:'multiple',
    slider:'deslizable', rating:'calificacion', nps:'nps', number:'numero',
    date:'fecha', time:'hora', email:'email', image_choice:'imagen',
    matrix:'matriz', ranking:'ranking', dropdown:'desplegable', yes_no:'si_no', quiz:'quiz',
  };
  return map[t] || t;
}
