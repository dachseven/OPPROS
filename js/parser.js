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
    stepMode:      false,
    allowEdit:     false,
    requireLogin:  false,
    responseLimit: 0,
    closeDate:     '',
    isQuiz:              false,
    allowReviewAnswers:  false,
    quizResults:         [],
    isProfileTest:       false,
    profileResults:      [],
    questions:           [],
    createdAt:           Date.now(),
  };

  let i          = 0;
  let section    = 'header';
  let currentQ   = null;

  // ---- helpers ----
  const push = () => {
    if (currentQ) {
      if (!currentQ.text) errors.push(`Pregunta sin texto cerca de línea ${i}`);

      // Si la pregunta tiene opciones definidas y el tipo no se especificó o quedó en texto, auto-promover a 'single'
      if (currentQ.options && currentQ.options.length > 0 && ['text', 'textarea'].includes(currentQ.type)) {
        currentQ.type = 'single';
      }

      // Expand profile matrices into ordinary single-choice questions because
      // response scoring and the UI consume optionProfiles on standard options.
      if (currentQ.type === 'matrix' && currentQ.matrixRows?.length && currentQ.matrixProfiles) {
        const known = new Set(survey.profileResults.map(p => p.id));
        const mapped = (currentQ.matrixCols || []).map(label => currentQ.matrixProfiles[label]);
        if (mapped.some(id => !id || !known.has(id))) {
          errors.push(`La matriz "${currentQ.text}" debe asignar un perfil válido a cada columna.`);
        } else {
          for (const row of currentQ.matrixRows) {
            survey.questions.push({
              ...currentQ,
              id: uid(),
              type: 'single',
              text: `${currentQ.text} — ${row}`,
              options: [...(currentQ.matrixCols || [])],
              optionProfiles: mapped,
              matrixRows: undefined,
              matrixCols: undefined,
              matrixProfiles: undefined
            });
          }
          currentQ = null;
          return;
        }
      }

      // Normalizar respuestas correctas si la IA las expresó con letras o prefijos (ej: "B", "b", "B) París")
      if (currentQ.correctAnswers && Array.isArray(currentQ.correctAnswers) && currentQ.options && currentQ.options.length) {
        currentQ.correctAnswers = currentQ.correctAnswers.map(ans => {
          const raw = String(ans).trim();
          // Caso 1: letra aislada (ej: "A", "b", "c")
          if (/^[a-h]$/i.test(raw)) {
            const letterIdx = raw.toLowerCase().charCodeAt(0) - 97;
            if (currentQ.options[letterIdx]) return currentQ.options[letterIdx];
          }
          // Caso 2: prefijo tipo letra o número (ej: "B) París", "2. París")
          const m = raw.match(/^[a-h0-9]+[\)\].:\-]\s*(.+)$/i);
          if (m && m[1]) {
            const stripped = m[1].trim();
            const found = currentQ.options.find(o => o.trim().toLowerCase() === stripped.toLowerCase());
            if (found) return found;
          }
          return raw;
        });
      }

      // Advertir si es tipo de selección pero no tiene opciones
      if (['single', 'multi', 'dropdown'].includes(currentQ.type) && (!currentQ.options || !currentQ.options.length)) {
        errors.push(`Pregunta "${currentQ.text || 'Sin texto'}" (línea ${i}): no tiene opciones definidas.`);
      }

      // Adaptabilidad universal de quiz: si se especificó tipo quiz pero tiene estructura de otro tipo
      if (currentQ.type === 'quiz') {
        if (currentQ.matrixRows && currentQ.matrixRows.length) {
          currentQ.type = 'matrix';
        } else if (currentQ.rankingItems && currentQ.rankingItems.length) {
          currentQ.type = 'ranking';
        } else if (currentQ.sliderMin !== undefined || currentQ.sliderMax !== undefined) {
          currentQ.type = 'slider';
        } else if (currentQ.stars !== undefined) {
          currentQ.type = 'rating';
        } else if (currentQ.imageOpts && currentQ.imageOpts.length) {
          currentQ.type = 'image_choice';
        } else if ((!currentQ.quizOpts || !currentQ.quizOpts.length) && currentQ.options && currentQ.options.length) {
          // Si el autor o la IA puso opciones estándar con o sin respuesta correcta:
          const pts = (currentQ.points != null && currentQ.points > 0) ? currentQ.points : 1;
          const correctList = Array.isArray(currentQ.correctAnswers) ? currentQ.correctAnswers.map(x => String(x).trim().toLowerCase()) : [];
          currentQ.quizOpts = currentQ.options.map((opt, idx) => {
            const isCor = correctList.includes(String(opt).trim().toLowerCase()) || (correctList.length === 0 && idx === 0);
            return {
              label: opt,
              isCorrect: isCor,
              points: isCor ? pts : 0
            };
          });
          if (correctList.length > 1) {
            currentQ.quizMulti = true;
          }
        }
      }

      if (currentQ.correctAnswers && currentQ.correctAnswers.length > 0) {
        currentQ.hasCorrectAnswer = true;
      }

      if (Array.isArray(currentQ.optionProfiles) && currentQ.optionProfiles.length) {
        if (currentQ.type === 'quiz') currentQ.type = 'single';
        if (currentQ.type === 'matrix') {
          errors.push(`La pregunta de matriz "${currentQ.text}" no admite perfiles por opción; conviértela en preguntas de opción única.`);
        } else {
          if (currentQ.optionProfiles.length !== (currentQ.options || []).length) {
            errors.push(`La pregunta "${currentQ.text}" tiene ${currentQ.options?.length || 0} opciones y ${currentQ.optionProfiles.length} perfiles asignados; deben coincidir.`);
          }
          const known = new Set(survey.profileResults.map(p => p.id));
          currentQ.optionProfiles.forEach((id, idx) => {
            if (id && !known.has(id)) errors.push(`Perfil "${id}" no definido en la opción ${idx + 1} de "${currentQ.text}".`);
          });
        }
      }

      if ((!currentQ.optionProfiles?.length) && (currentQ.hasCorrectAnswer || currentQ.type === 'quiz' || (currentQ.points != null && currentQ.points > 0))) {
        survey.isQuiz = true;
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

  // Parseo inteligente de tiempo límite para autoentrega (soporta minutos, horas, segundos, mm:ss o números)
  const parseTimeLimit = (v) => {
    if (!v) return 0;
    const s = String(v).trim().toLowerCase();
    if (['no', '0', 'ninguno', 'false', 'desactivado', 'sin limite', 'sin_limite'].includes(s)) return 0;

    // Formato mm:ss o hh:mm:ss (ej: 10:00, 05:30, 01:15:00)
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(s)) {
      const parts = s.split(':').map(Number);
      if (parts.length === 2) return Math.min(86400, Math.max(10, parts[0] * 60 + parts[1]));
      if (parts.length === 3) return Math.min(86400, Math.max(10, parts[0] * 3600 + parts[1] * 60 + parts[2]));
    }

    // Horas (ej: "1 hora", "1.5 h", "2 hrs")
    const hoursMatch = s.match(/^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hora|horas)$/i);
    if (hoursMatch) {
      const hrs = parseFloat(hoursMatch[1]);
      return Math.min(86400, Math.max(10, Math.round(hrs * 3600)));
    }

    // Minutos explícitos (ej: "15 min", "10m", "20 minutos", "30 mins")
    const minsMatch = s.match(/^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minuto|minutos)$/i);
    if (minsMatch) {
      const mins = parseFloat(minsMatch[1]);
      return Math.min(86400, Math.max(10, Math.round(mins * 60)));
    }

    // Segundos explícitos (ej: "300 s", "90 seg", "120 segundos")
    const secsMatch = s.match(/^(\d+)\s*(?:s|sec|secs|seg|segundo|segundos)$/i);
    if (secsMatch) {
      const secs = parseInt(secsMatch[1], 10);
      return Math.min(86400, Math.max(10, secs));
    }

    // Número puro sin unidad
    const num = parseFloat(s);
    if (!isNaN(num) && num > 0) {
      // Si es <= 180 (ej: 10, 15, 30, 45, 60, 90, 120), se asumen minutos
      // Si es > 180 (ej: 300, 600, 900), ya son segundos directos
      const totalSecs = num <= 180 ? Math.round(num * 60) : Math.round(num);
      return Math.min(86400, Math.max(10, totalSecs));
    }

    return 0;
  };

  // Helper para extraer min y max de expresiones de rango ("0-5", "6 a 10", ">= 60", "8..10")
  const extractMinMaxFromRange = (str) => {
    const s = String(str).trim();
    const mBetween = s.match(/(\d+(?:\.\d+)?)\s*(?:-|a|\.\.|to)\s*(\d+(?:\.\d+)?)/i);
    if (mBetween) {
      return { minScore: parseFloat(mBetween[1]), maxScore: parseFloat(mBetween[2]) };
    }
    const mGreater = s.match(/(?:>=?|\+)\s*(\d+(?:\.\d+)?)|^(\d+(?:\.\d+)?)\+/);
    if (mGreater) {
      const val = parseFloat(mGreater[1] || mGreater[2]);
      return { minScore: val, maxScore: 99999 };
    }
    const mLess = s.match(/<=?\s*(\d+(?:\.\d+)?)/);
    if (mLess) {
      return { minScore: 0, maxScore: parseFloat(mLess[1]) };
    }
    const single = parseFloat(s);
    if (!isNaN(single)) {
      return { minScore: single, maxScore: single };
    }
    return { minScore: 0, maxScore: 100 };
  };

  // Helper para parsear rangos/resultados en una sola línea (ej: "0-3 | Fan Casual | Descripción | #F59E0B")
  const parseSingleLineRange = (val) => {
    if (!val) return null;
    const raw = String(val).trim();

    if (raw.includes('|')) {
      const parts = raw.split('|').map(p => p.trim());
      if (parts.length >= 2) {
        let rangePart = '';
        let titlePart = '';
        let descPart = '';
        let colorPart = '';
        let imgPart = '';

        const isRangeStr = (s) => /^(?:>=?|<=?)?\s*\d+\s*(?:-|a|\.\.|to)\s*\d+|^\d+\+?$|^[><]=?\s*\d+/i.test(s);

        if (isRangeStr(parts[0])) {
          rangePart = parts[0];
          titlePart = parts[1];
          descPart = parts[2] || '';
          colorPart = parts[3] || '';
          imgPart = parts[4] || '';
        } else if (isRangeStr(parts[1])) {
          titlePart = parts[0];
          rangePart = parts[1];
          descPart = parts[2] || '';
          colorPart = parts[3] || '';
          imgPart = parts[4] || '';
        }

        if (rangePart && titlePart) {
          const { minScore, maxScore } = extractMinMaxFromRange(rangePart);
          return {
            title: sanitizeStr(titlePart, MAX_TITLE_LEN),
            minScore,
            maxScore,
            description: sanitizeStr(descPart),
            color: colorPart ? sanitizeColor(colorPart) : '#4F46E5',
            imageUrl: imgPart ? sanitizeUrl(imgPart) : ''
          };
        }
      }
    }

    const mColon = raw.match(/^([><]=?\s*\d+|\d+\s*(?:-|a|\.\.|to)\s*\d+|\d+\+?)\s*[:=]\s*([^:]+)(?::\s*(.+))?$/i);
    if (mColon) {
      const rangePart = mColon[1];
      const titlePart = mColon[2];
      const descPart = mColon[3] || '';
      const { minScore, maxScore } = extractMinMaxFromRange(rangePart);
      return {
        title: sanitizeStr(titlePart.trim(), MAX_TITLE_LEN),
        minScore,
        maxScore,
        description: sanitizeStr(descPart.trim()),
        color: '#4F46E5',
        imageUrl: ''
      };
    }

    return null;
  };

  // Helper para crear automáticamente los rangos de Aprobado / Desaprobado en base a un puntaje mínimo
  const applyApprovalShorthand = (surveyObj, val) => {
    const parts = val.split('|').map(p => p.trim());
    const scoreNum = parseFloat(parts[0].replace('%', ''));
    if (isNaN(scoreNum) || scoreNum < 0) return;

    const passTitle = parts[1] ? parts[1].split(':')[0].trim() : 'Aprobado';
    const passDesc = (parts[1] && parts[1].includes(':')) ? parts[1].split(':').slice(1).join(':').trim() : '¡Felicitaciones! Has alcanzado el puntaje de aprobación requerido.';

    const failTitle = parts[2] ? parts[2].split(':')[0].trim() : 'Desaprobado';
    const failDesc = (parts[2] && parts[2].includes(':')) ? parts[2].split(':').slice(1).join(':').trim() : `No has alcanzado el puntaje mínimo de aprobación (${scoreNum} pts).`;

    surveyObj.isQuiz = true;
    if (!surveyObj.quizResults) surveyObj.quizResults = [];

    surveyObj.quizResults.push({
      title: failTitle,
      minScore: 0,
      maxScore: Math.max(0, scoreNum - 1),
      description: failDesc,
      color: '#EF4444',
      imageUrl: ''
    });

    surveyObj.quizResults.push({
      title: passTitle,
      minScore: scoreNum,
      maxScore: 99999,
      description: passDesc,
      color: '#10B981',
      imageUrl: ''
    });
  };

  const kv = (line) => {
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
    if (/^\[(ENCUESTA|SURVEY)\]$/i.test(line)) {
      push(); section = 'header'; continue;
    }
    if (/^\[(PREGUNTAS?|QUESTIONS?)\]$/i.test(line)) {
      push(); section = 'questions'; continue;
    }
    if (/^\[(PERFILES?|PROFILES?)\]$/i.test(line)) {
      push(); section = 'profiles'; survey.isProfileTest = true; continue;
    }
    if (/^\[(RESULTADOS?|RESULTS?|RANGOS?|RANGOS_APROBACION|RANGOS_DE_APROBACION|APROBACION|EVALUACION|NIVELES?|TIERS?|PUNTAJES?|ESCALA)\]$/i.test(line)) {
      push();
      if (survey.isProfileTest) { section = 'ignored_results'; continue; }
      section = 'results'; survey.isQuiz = true; continue;
    }

    if (section === 'ignored_results') continue;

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
        case 'paso_a_paso':
        case 'step_mode':
        case 'stepmode':
        case 'una_a_la_vez':
        case 'one_by_one':    survey.stepMode      = parseBool(v); break;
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
        case 'tiempo':
        case 'duracion':
        case 'duracion_maxima':
        case 'timelimit':
        case 'time_limit':
        case 'autoentrega':
        case 'auto_entrega':
        case 'tiempo_autoentrega':
        case 'timer': {
          survey.timeLimit = parseTimeLimit(v);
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
        case 'isquiz':        survey.isQuiz             = parseBool(v); break;
        case 'ver_respuestas':
        case 'review_answers':
        case 'allow_review':
        case 'allowreview':   survey.allowReviewAnswers = parseBool(v); break;
        case 'rango':
        case 'resultado':
        case 'nivel':
        case 'tier': {
          const parsedRange = parseSingleLineRange(v);
          if (parsedRange) {
            survey.isQuiz = true;
            if (!survey.quizResults) survey.quizResults = [];
            survey.quizResults.push(parsedRange);
          }
          break;
        }
        case 'aprobacion':
        case 'rango_aprobacion':
        case 'rango_de_aprobacion':
        case 'puntaje_aprobacion':
        case 'nota_aprobacion':
        case 'passing_score':
        case 'aprobar': {
          applyApprovalShorthand(survey, v);
          break;
        }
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

    // ---- PROFILE definitions ----
    if (section === 'profiles') {
      const profileMatch = line.match(/^(?:PERFIL|PROFILE)\s*:\s*(.+)$/i);
      if (profileMatch) {
        const parts = profileMatch[1].split('|').map(x => x.trim());
        const id = sanitizeStr(parts[0] || '', 80).replace(/\s+/g, '_');
        if (!id) {
          errors.push(`Perfil sin identificador (línea ${i})`);
          continue;
        }
        if (survey.profileResults.some(p => p.id === id)) {
          errors.push(`Identificador de perfil duplicado "${id}" (línea ${i})`);
          continue;
        }
        survey.profileResults.push({
          id,
          title: sanitizeStr(parts[1] || parts[0], MAX_TITLE_LEN),
          description: '',
          color: '#4F46E5',
          imageUrl: ''
        });
        continue;
      }
      if (!survey.profileResults.length) {
        errors.push(`Propiedad de perfil sin PERFIL previo (línea ${i})`);
        continue;
      }
      const [k, v] = kv(line);
      const profile = survey.profileResults[survey.profileResults.length - 1];
      switch (k) {
        case 'titulo': case 'title': case 'nombre':
          profile.title = sanitizeStr(v, MAX_TITLE_LEN); break;
        case 'descripcion': case 'description': case 'desc':
          profile.description = sanitizeStr(v); break;
        case 'color':
          profile.color = sanitizeColor(v); break;
        case 'imagen': case 'image': case 'imageurl':
          profile.imageUrl = sanitizeUrl(v); break;
        default:
          errors.push(`Propiedad desconocida en perfil: "${sanitizeStr(k, 50)}" (línea ${i})`);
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

      // Detección tolerante de opciones individuales generadas por IA (viñetas: -, *, • o prefijos: A), b., 1))
      const bulletMatch = line.match(/^([-*•]|(?:[A-Ha-h0-9]+[\)\].:\-]))\s+(.+)$/);
      if (bulletMatch && currentQ) {
        let optText = bulletMatch[2].trim();
        let isMarkedCorrect = false;
        if (/\((correcta|correct|valida)\)|\[(x|✓)\]/i.test(optText)) {
          isMarkedCorrect = true;
          optText = optText.replace(/\((correcta|correct|valida)\)|\[(x|✓)\]/gi, '').trim();
        }
        if (optText) {
          if (!Array.isArray(currentQ.options)) currentQ.options = [];
          currentQ.options.push(sanitizeStr(optText, 300));
          if (isMarkedCorrect) {
            if (!Array.isArray(currentQ.correctAnswers)) currentQ.correctAnswers = [];
            currentQ.correctAnswers.push(sanitizeStr(optText, 300));
            currentQ.hasCorrectAnswer = true;
          }
          if (['text', 'textarea'].includes(currentQ.type)) {
            currentQ.type = 'single';
          }
        }
        continue;
      }

      const [k, v] = kv(line);
      switch (k) {
        case 'a':
        case 'b':
        case 'c':
        case 'd':
        case 'e':
        case 'f':
        case 'g':
        case 'h': {
          let optText = v.trim();
          let isMarkedCorrect = false;
          if (/\((correcta|correct|valida)\)|\[(x|✓)\]/i.test(optText)) {
            isMarkedCorrect = true;
            optText = optText.replace(/\((correcta|correct|valida)\)|\[(x|✓)\]/gi, '').trim();
          }
          if (optText) {
            if (!Array.isArray(currentQ.options)) currentQ.options = [];
            currentQ.options.push(sanitizeStr(optText, 300));
            if (isMarkedCorrect) {
              if (!Array.isArray(currentQ.correctAnswers)) currentQ.correctAnswers = [];
              currentQ.correctAnswers.push(sanitizeStr(optText, 300));
              currentQ.hasCorrectAnswer = true;
            }
            if (['text', 'textarea'].includes(currentQ.type)) {
              currentQ.type = 'single';
            }
          }
          break;
        }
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

        case 'perfiles':
        case 'profiles':
          if (currentQ.type === 'matrix' || v.includes('=')) {
            currentQ.matrixProfiles = {};
            v.split('|').forEach(pair => {
              const eq = pair.indexOf('=');
              if (eq > 0) {
                const label = sanitizeStr(pair.slice(0, eq).trim(), 200);
                const id = sanitizeStr(pair.slice(eq + 1).trim(), 80).replace(/\s+/g, '_');
                if (label && id) currentQ.matrixProfiles[label] = id;
              }
            });
          } else {
            currentQ.optionProfiles = v.split('|')
              .map(x => sanitizeStr(x.trim(), 80).replace(/\s+/g, '_'))
              .filter(Boolean)
              .slice(0, MAX_OPTIONS);
          }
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

        case 'opciones_likert':
        case 'likert_opts':
          currentQ.likertOpts = v.split('|').map(x => sanitizeStr(x.trim(), 200)).filter(Boolean).slice(0, 10);
          break;

        case 'opciones_prob':
        case 'prob_opts':
          currentQ.probOpts = v.split('|').map(x => sanitizeStr(x.trim(), 200)).filter(Boolean).slice(0, 10);
          break;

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

    // ---- RESULTS / RANGES section ----
    if (section === 'results') {
      // Detección de inicio de resultado/rango
      if (/^(R|RESULTADO|RANGO|NIVEL|TIER|TITULO|ESCALA)\s*:/i.test(line)) {
        const afterPrefix = line.replace(/^(R|RESULTADO|RANGO|NIVEL|TIER|TITULO|ESCALA)\s*:/i, '').trim();
        const singleLine = parseSingleLineRange(afterPrefix);
        if (singleLine) {
          survey.isQuiz = true;
          survey.quizResults.push(singleLine);
          continue;
        }

        const title = sanitizeStr(afterPrefix, MAX_TITLE_LEN);
        survey.isQuiz = true;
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

      // Soporte directo para rangos de una sola línea (ej: "0-3 | Fan Casual | ...")
      const directSingleLine = parseSingleLineRange(line);
      if (directSingleLine) {
        survey.isQuiz = true;
        survey.quizResults.push(directSingleLine);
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
        case 'title':
        case 'nombre':
          last.title = sanitizeStr(v, MAX_TITLE_LEN); break;
        case 'desde':
        case 'min':
        case 'minimo':
        case 'minscore':
        case 'from':
          last.minScore = parseNum(v); break;
        case 'hasta':
        case 'max':
        case 'maximo':
        case 'maxscore':
        case 'to':
          last.maxScore = parseNum(v); break;
        case 'rango':
        case 'puntos':
        case 'puntaje':
        case 'score': {
          const { minScore, maxScore } = extractMinMaxFromRange(v);
          last.minScore = minScore;
          last.maxScore = maxScore;
          break;
        }
        case 'descripcion':
        case 'description':
        case 'desc':
        case 'mensaje':
        case 'texto':
          last.description = sanitizeStr(v); break;
        case 'color':
          last.color = sanitizeColor(v); break;
        case 'imagen':
        case 'imageurl':
        case 'foto':
        case 'img':
          last.imageUrl = sanitizeUrl(v); break;
        default:
          errors.push(`Propiedad desconocida en resultado: "${sanitizeStr(k, 50)}" (línea ${i})`);
      }
      continue;
    }
  }

  // Push last open question
  push();

  // Asegurar que si hay resultados/rangos configurados, la encuesta active el modo quiz para evaluarlos
  if (survey.quizResults && survey.quizResults.length > 0) {
    survey.isQuiz = true;
  }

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
    'si_no':       'yes_no',
    'sí_no':       'yes_no',
    'verdadero/falso': 'yes_no',
    'v/f':         'yes_no',
    'likert':      'likert',
    'escala likert': 'likert',
    'acuerdo':     'likert',
    'de acuerdo':  'likert',
    'probabilidad': 'probabilidad',
    'escala probabilidad': 'probabilidad',
    'probable':    'probabilidad',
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
  lines.push(`paso_a_paso: ${bool(survey.stepMode)}`);
  lines.push(`editable: ${bool(survey.allowEdit)}`);
  lines.push(`login: ${bool(survey.requireLogin)}`);
  if (survey.responseLimit) lines.push(`limite: ${survey.responseLimit}`);
  if (survey.timeLimit) {
    // Serializar en formato legible: minutos si es divisible, mm:ss si no
    const secs = survey.timeLimit;
    const mins = secs / 60;
    const wholeMinutes = Math.floor(mins);
    const remSecs = secs % 60;
    if (remSecs === 0) {
      lines.push(`tiempo_limite: ${wholeMinutes} min`);
    } else {
      const mm = String(wholeMinutes).padStart(2, '0');
      const ss = String(remSecs).padStart(2, '0');
      lines.push(`tiempo_limite: ${mm}:${ss}`);
    }
  }
  if (survey.closeDate)     lines.push(`cierre: ${survey.closeDate}`);
  if (survey.isQuiz)        lines.push(`quiz: si`);
  if (survey.allowReviewAnswers) lines.push(`ver_respuestas: si`);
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
        if (q.optionProfiles?.length) lines.push(`perfiles: ${q.optionProfiles.join(' | ')}`);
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
      case 'likert':
        if (q.likertOpts?.length) lines.push(`opciones_likert: ${q.likertOpts.join(' | ')}`);
        break;
      case 'probabilidad':
        if (q.probOpts?.length) lines.push(`opciones_prob: ${q.probOpts.join(' | ')}`);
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
      // Serializar el rango: si maxScore es 99999 (infinito), omitir el límite superior
      lines.push(`desde: ${r.minScore ?? 0}`);
      if ((r.maxScore ?? 100) < 99999) {
        lines.push(`hasta: ${r.maxScore}`);
      }
      if (r.description) lines.push(`descripcion: ${r.description}`);
      if (r.color)       lines.push(`color: ${r.color}`);
      if (r.imageUrl)    lines.push(`imagen: ${r.imageUrl}`);
    }
  }

  if (survey.isProfileTest && survey.profileResults?.length) {
    lines.push('');
    lines.push('[PERFILES]');
    for (const p of survey.profileResults) {
      lines.push('');
      lines.push(`PERFIL: ${p.id} | ${p.title || p.id}`);
      if (p.description) lines.push(`descripcion: ${p.description}`);
      if (p.color)       lines.push(`color: ${p.color}`);
      if (p.imageUrl)    lines.push(`imagen: ${p.imageUrl}`);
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
    likert:'likert', probabilidad:'probabilidad',
  };
  return map[t] || t;
}
