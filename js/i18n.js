// ============================================================
// i18n.js — Internacionalización nativa para OPPROS
// Soporta Español (es) e Inglés (en)
// ============================================================

const STORAGE_KEY = 'oppros_lang';
let currentLang = 'es';

export const dictionaries = {
  es: {
    nav: {
      home: "Inicio",
      createSurvey: "Crear encuesta",
      search: "Explorar",
      myProfile: "Mi Perfil",
      login: "Iniciar sesión",
      logout: "Cerrar sesión",
      adminPanel: "Panel Admin",
      importGuide: "Guía de importación",
      embedTutorial: "Tutorial Embebidos",
      appTutorial: "Guía de la App",
      langTitle: "Cambiar idioma (ES / EN)"
    },
    hero: {
      badge: "Plataforma de encuestas y evaluaciones",
      title: "Creá encuestas claras <br> que sí te <em>respondan</em>",
      subtitle: "17 tipos de preguntas, lógica condicional, modo examen con cronómetro, tests de perfiles y análisis en tiempo real.<br>Simple de armar, fácil de compartir y cómodo para responder desde cualquier celular.",
      createBtn: "Crear encuesta gratis",
      exploreBtn: "Explorar encuestas públicas",
      guestStart: "Empezar gratis con Google",
      loggedCreate: "Crear encuesta",
      loggedProfile: "Mi perfil",
      embedGuideBtn: "Integrar en tu web o app ↗",
      statTypes: "17 tipos de preguntas",
      statQuiz: "Modo Quiz y Perfiles",
      statRealtime: "Métricas en tiempo real",
      statPrivacy: "Privacidad configurable",
      statEmbeds: "Embebidos y Widgets",
      statExport: "Exportar a Excel",
      statCreatedOne: "{count} encuesta creada",
      statCreatedMany: "{count} encuestas creadas",
      loadingSurvey: "Cargando encuesta..."
    },
    embedBanner: {
      helpTitle: "¿Querés poner una encuesta en tu página?",
      helpDesc: "Podés integrarla como bloque en tu web, ventana emergente o botón flotante con una sola línea de código.",
      viewTutorial: "Ver ejemplos y código ↗"
    },
    features: {
      sectionTitle: "Todo lo que podés hacer con OPPROS",
      sectionSubtitle: "Herramientas claras para crear, compartir y analizar respuestas sin complicaciones.",
      f1Title: "17 Tipos de Preguntas y Exámenes",
      f1Desc: "Opciones con imágenes, estrellas, escalas NPS, matrices, rankings y cuestionarios con corrección automática.",
      f2Title: "Integración en Webs y Widgets",
      f2Desc: "Insertá tus encuestas en cualquier sitio externo con ajuste automático a la pantalla del celular.",
      f3Title: "Estadísticas y Descarga en Excel",
      f3Desc: "Gráficos instantáneos, tiempos promedio de respuesta y descarga de datos en Excel (.xlsx) o CSV.",
      f4Title: "Privacidad y Control de Duplicados",
      f4Desc: "Publicá en el feed, compartí solo por link o restringí por email con control de 1 respuesta por cuenta.",
      f5Title: "Preguntas Adaptativas con Lógica",
      f5Desc: "Mostrá u ocultá preguntas según las opciones que fue eligiendo el participante.",
      f6Title: "Importación con IA y Plantillas",
      f6Desc: "Pegá preguntas escritas en texto plano o generadas con ChatGPT/Gemini y cargalas en un segundo.",
      seeEmbedTutorial: "Ver cómo insertar encuestas en tu web ↗",
      seeLogicTutorial: "Ver cómo funciona la lógica condicional ↗",
      seeImportGuide: "Ver formato de importación ESDL ↗"
    },
    feed: {
      searchPlaceholder: "Buscar encuestas públicas...",
      popularSurveys: "Encuestas populares",
      latestSurveys: "Últimas encuestas públicas",
      surveysCount: "{count} encuesta{s}",
      loading: "Cargando encuestas...",
      emptyTitle: "No hay encuestas públicas todavía",
      emptyDesc: "Sé el primero en publicar una.",
      takeSurvey: "Responder",
      takeQuiz: "Hacer test",
      share: "Compartir",
      questionsCount: "{count} preguntas",
      responsesCount: "{count} respuestas",
      ownerBy: "Por {name}",
      closesOn: "Cierra {date}",
      faqTitle: "Preguntas frecuentes",
      useCasesLabel: "Guías por caso de uso",
      useCaseTeachers: "Para Profesores",
      useCaseStudents: "Para Alumnos",
      useCaseFeedback: "Para Feedback",
      useCaseSurveys: "Para Encuestas",
      useCaseTests: "Para Tests",
      useCaseAutoGrade: "Autocorrección",
      useCaseEmbeds: "Embebidos Web"
    },
    howItWorks: {
      title: "¿Cómo funciona?",
      step1Title: "1. Creá tu cuenta",
      step1Desc: "Iniciá sesión con Google para gestionar encuestas, ver tus respuestas y personalizar tu perfil.",
      step2Title: "2. Creá una encuesta o evaluación",
      step2Desc: "Elegí entre 17 tipos de preguntas: opción múltiple, texto, matrices, rankings, o tests con respuestas correctas y tiempo límite.",
      step3Title: "3. Compartila",
      step3Desc: "Publicala para que todos la vean, compartila solo por link, o restringí el acceso a emails específicos.",
      step4Title: "4. Analizá resultados",
      step4Desc: "Visualizá estadísticas en tiempo real, NPS, tasa de finalización, descargá resultados en Excel o CSV y revisá cada respuesta individual."
    },
    privacy: {
      title: "Control total sobre tu privacidad",
      publicTitle: "Pública",
      publicDesc: "Aparece en el feed público. Cualquier persona puede encontrarla y responderla sin necesidad de cuenta.",
      linkTitle: "Privada con link",
      linkDesc: "No aparece en el feed. Solo pueden responderla quienes tengan el link directo que vos compartís.",
      accessTitle: "Acceso restringido",
      accessDesc: "Solo responden las personas cuyo email autorizaste específicamente. Requiere inicio de sesión."
    },
    categories: {
      all: "Todas las categorías",
      educacion: "Educación & Universidad",
      education: "Educación & Universidad",
      tecnologia: "Tecnología & Software",
      negocios: "Negocios & Empresa",
      business: "Negocios & Empresa",
      entretenimiento: "Entretenimiento & Juegos",
      salud: "Salud & Bienestar",
      opinion: "Opinión Pública & Sociedad",
      ciencia: "Ciencia & Investigación",
      otros: "Otros"
    },
    status: {
      active: "Activa",
      draft: "Borrador",
      closed: "Cerrada",
      closedLimit: "Cerrada (límite)"
    },
    meta: {
      noDesc: "Sin descripción",
      requireLogin: "Requiere cuenta",
      questions: "{count} preguntas",
      responses: "{count} respuestas"
    },
    actions: {
      respond: "Responder",
      takeQuiz: "Hacer test",
      edit: "Editar",
      analysis: "Análisis",
      export: "Exportar",
      delete: "Eliminar",
      share: "Compartir",
      close: "Cerrar",
      save: "Guardar",
      cancel: "Cancelar",
      back: "Volver",
      apply: "Aplicar"
    },
    search: {
      title: "Explorador de Encuestas",
      inputPlaceholder: "Buscar por título, temas, preguntas o usuario...",
      searchBtn: "Buscar",
      filtersTitle: "Filtros de búsqueda",
      clearFilters: "Limpiar",
      categories: "Categorías",
      availability: "Disponibilidad",
      onlyActive: "🟢 Solo Activas",
      allSurveys: "🌐 Todas (Incluye cerradas)",
      type: "Tipo",
      allTypes: "📄 Todas las encuestas",
      onlyQuizzes: "🏆 Solo Tests / Quizzes",
      sortBy: "Ordenar por:",
      recent: "Más recientes",
      oldest: "Más antiguas",
      popular: "Más populares (respuestas)",
      alpha: "Nombre (A-Z)",
      resultsFound: "<strong>{count}</strong> encuesta{s} encontrada{s}",
      noResultsTitle: "No encontramos encuestas con estos filtros",
      noResultsDesc: "Probá buscar con otras palabras o cambiar los filtros laterales."
    },
    survey: {
      loginRequiredTitle: "Inicio de sesión requerido",
      sharedInfoTitle: "¿Qué información se compartirá con el encuestador?",
      sharedInfo1: "Tu nombre de Google",
      sharedInfo2: "Tu dirección de email",
      sharedInfo3: "Tu foto de perfil (opcional)",
      sharedInfo4: "Tus respuestas a esta encuesta",
      sharedNotice: "Esta información solo será visible para el administrador de la encuesta.",
      loginGoogleBtn: "Iniciar sesión con Google y continuar",
      cancelBtn: "Cancelar",
      helloUser: "Hola, {name}",
      consentTitle: "Información que se compartirá",
      consentNotice: "Solo el administrador de esta encuesta verá esta información. Solo podés responder una vez.",
      consentBtn: "Entendido, continuar",
      timeRemaining: "Tiempo restante:",
      submit: "Enviar respuestas",
      submitAnswers: "Enviar respuestas",
      required: "Obligatorio",
      saveChanges: "Guardar cambios",
      testCompleted: "¡Test completado!",
      pointsRatio: "{score} / {total} pts",
      thankYou: "¡Gracias por tu respuesta!",
      anonymousFeedbackTitle: "¿Querés dejarle un comentario anónimo al creador?",
      anonymousFeedbackDesc: "Tu opinión o sugerencia será enviada de forma <strong>100% anónima</strong>.",
      anonymousFeedbackPlaceholder: "Escribí tu comentario o sugerencia anónima aquí...",
      sendFeedbackBtn: "Enviar comentario anónimo",
      feedbackSent: "¡Comentario anónimo enviado con éxito!",
      backHome: "Volver al inicio",
      backPanel: "Volver al panel",
      closedTitle: "Encuesta cerrada",
      noResponse: "Sin respuesta",
      correct: "Correcto",
      incorrect: "Incorrecto",
      notExist: "La encuesta no existe o ya no se encuentra disponible.",
      restrictedAccess: "Acceso restringido: La cuenta ({email}) no se encuentra autorizada para responder esta encuesta.",
      alreadyResponded: "Ya enviaste una respuesta a esta encuesta. Solo se permite una respuesta por cuenta.",
      notAvailable: "Encuesta no disponible",
      respondingAs: "Respondiendo como",
      editModeNotice: "Modo edición: Estás modificando una respuesta existente.",
      yourAnswer: "Tu respuesta...",
      writeAnswer: "Escribe tu respuesta...",
      enterNumber: "Ingresa un número",
      yes: "Sí",
      no: "No",
      veryUnlikely: "Muy improbable",
      veryLikely: "Muy probable",
      savingResponses: "Guardando respuestas...",
      responseUpdated: "¡Respuesta actualizada!",
      changesSaved: "Los cambios han sido guardados correctamente.",
      answersSaved: "Tus respuestas han sido guardadas correctamente.",
      cooldownNotice: "Por favor aguardá unos segundos antes de enviar otra respuesta.",
      requiredQuestionWarning: "La pregunta \"{text}\" es obligatoria.",
      fastSubmitWarning: "Completado demasiado rápido. Por favor tómate un momento para revisar tus respuestas antes de enviar."
    },
    questionTypes: {
      text: "Texto corto",
      textarea: "Texto largo",
      single: "Una opción",
      multi: "Múltiple",
      slider: "Deslizable",
      rating: "Calificación",
      nps: "NPS",
      number: "Número",
      date: "Fecha",
      time: "Hora",
      email: "Email",
      image_choice: "Imagen",
      matrix: "Matriz",
      ranking: "Ranking",
      dropdown: "Desplegable",
      yes_no: "Sí / No",
      likert: "Escala Likert",
      probabilidad: "Escala de Probabilidad",
      quiz: "Test / Quiz"
    },
    builder: {
      title: "Constructor de Encuestas",
      surveyTitlePlaceholder: "Título de la encuesta...",
      surveyDescPlaceholder: "Agregá una breve descripción u objetivo...",
      addQuestion: "Agregar pregunta",
      saveSurvey: "Guardar encuesta",
      publishSurvey: "Publicar encuesta",
      publish: "Publicar",
      previewSurvey: "Previsualizar",
      statusDraft: "Borrador",
      statusActive: "Activa",
      statusClosed: "Cerrada",
      visPublic: "Pública",
      visLink: "Privada con link",
      visAccess: "Acceso restringido",
      saved: "Guardado ✓",
      unsaved: "Sin guardar",
      question: "Pregunta",
      questionNum: "Pregunta {num}",
      required: "Obligatoria",
      conditionalLogic: "Lógica condicional",
      ifQuestion: "Si P{num} {op}{val}",
      questionPlaceholder: "Escribe la pregunta aquí...",
      mySurvey: "Mi encuesta",
      clearSurvey: "Borrar encuesta",
      confirmReset: "¿Estás seguro de que deseas borrar toda la encuesta y empezar de cero? Se perderán las preguntas no guardadas.",
      resetSuccess: "✓ Encuesta borrada. Empezando de cero.",
      markCorrectOpts: "Marcar opción(es) correcta(s):",
      enableCorrect: "Habilitar respuesta correcta",
      correctNotice: "Al activar esto, la encuesta no se podrá publicar hasta que marques la(s) respuesta(s) correcta(s) en cada pregunta que lo tenga habilitado.",
      enableCondition: "Activar condición",
      showIf: "Mostrar esta pregunta si…",
      sourceQuestion: "— Pregunta fuente —",
      condition: "Condición",
      value: "Valor",
      wasAnswered: "fue respondida",
      equals: "es igual a",
      notEquals: "no es igual a",
      contains: "contiene",
      gte: "es mayor o igual a",
      lte: "es menor o igual a",
      removeCondition: "Quitar condición",
      resultTitlePlaceholder: "Nombre del resultado (ej: Experto)",
      fromPts: "Desde (pts)",
      toPts: "Hasta (pts)",
      resultDescPlaceholder: "Descripción del resultado...",
      resultImgPlaceholder: "URL imagen resultado (opcional)",
      draftRestored: "✓ Borrador restaurado con éxito.",
      publishedSuccess: "¡Encuesta publicada con éxito!\n\nTu encuesta ya se encuentra activa y disponible para los usuarios."
    },
    analysis: {
      title: "Panel de Análisis",
      stats: "Estadísticas",
      tabStats: "Estadísticas",
      correctOption: "Opción Correcta",
      correctAccuracy: "Aciertos en opción correcta",
      tabResponses: "Respuestas individuales",
      tabFeedback: "Comentarios anónimos",
      totalResponses: "Total respuestas",
      completionRate: "Tasa de completado",
      exportCSV: "Exportar CSV",
      exportOptions: "Exportar Datos",
      exportData: "Exportar Datos",
      exportExcel: "Descargar Excel Completo (.xlsx)",
      exportExcelDesc: "Libro de cálculo multi-hoja: Resumen/Análisis de métricas, Respuestas individuales y Comentarios.",
      exportCSVResponses: "CSV de Respuestas Individuales (.csv)",
      exportCSVResponsesDesc: "Matriz con todas las respuestas encuestado por encuestado para Excel o SPSS.",
      exportCSVAnalytics: "CSV de Análisis y Estadísticas (.csv)",
      exportCSVAnalyticsDesc: "Totales, conteos por opción, porcentajes y promedios de cada pregunta.",
      exportCSVUnified: "CSV Completo Unificado (.csv)",
      exportCSVUnifiedDesc: "Archivo CSV único que reúne el resumen, análisis por pregunta y respuestas.",
      exportPDFReport: "Exportar Reporte a PDF / Imprimir",
      exportPDFReportDesc: "Documento formal imprimible con portada, métricas, desglose de preguntas y tabla matriz.",
      printPDF: "Imprimir / PDF",
      deleteResponse: "Eliminar respuesta",
      noResponses: "No hay respuestas registradas aún.",
      loading: "Cargando análisis y estadísticas...",
      notFoundTitle: "Encuesta no encontrada",
      notFoundDesc: "No pudimos encontrar la encuesta solicitada.",
      privateAccessTitle: "Acceso Privado",
      privateAccessDesc: "Las respuestas y el análisis de esta encuesta son privados. Únicamente el usuario creador tiene permiso para acceder a esta pantalla.",
      avgTime: "Tiempo Promedio",
      dropOff: "Abandono (Drop-off)",
      anonymousFeedback: "Comentarios Anónimos",
      avgQuizScore: "Puntaje Promedio Quiz",
      peakHoursTitle: "Distribución de Actividad por Horario",
      morning: "Mañana (06 - 12h)",
      afternoon: "Tarde (12 - 18h)",
      night: "Noche (18 - 24h)",
      earlyMorning: "Madrugada (00 - 06h)",
      respsAbbr: "resp.",
      loyaltyMetric: "Métrica de Lealtad",
      npsScore: "Net Promoter Score (NPS)",
      promoters: "Promotores (9-10)",
      passives: "Pasivos (7-8)",
      detractors: "Detractores (0-6)",
      votes: "votos",
      noAnswersYet: "Aún no hay respuestas",
      noAnswersForQ: "Sin respuestas registradas para esta pregunta.",
      matrixTableTitle: "Tabla Matriz de Respuestas Completa",
      row: "Fila",
      option: "Opción",
      responses: "Respuestas",
      percentage: "Porcentaje",
      date: "Fecha",
      duration: "Duración",
      user: "Usuario",
      score: "Puntaje",
      anonymousComment: "Comentario Anónimo",
      randomOrder: "Orden aleatorio anónimo",
      anonymousNotice: "Los comentarios son 100% anónimos y se muestran desordenados al azar para proteger la identidad de los participantes.",
      deleteConfirm: "¿Estás seguro de eliminar esta respuesta? Esta acción no se puede deshacer.",
      deletedSuccess: "Respuesta eliminada correctamente."
    },
    profile: {
      mySurveys: "Mis encuestas",
      notifications: "Notificaciones",
      myResponses: "Mis respuestas",
      settings: "Configuración",
      themeCustomizer: "Personalizar Tema App",
      superadmin: "Panel Superadmin",
      editProfile: "Editar perfil",
      deleteAccount: "Eliminar mi cuenta",
      saveProfile: "Guardar",
      profileSaved: "Guardado ✓",
      noSurveysYet: "Sin encuestas aún",
      noSurveysDesc: "Crea tu primera encuesta y empieza a recopilar respuestas.",
      createFirst: "Crear primera encuesta",
      filterAll: "Todas",
      filterActive: "Activas",
      filterDraft: "Borradores",
      filterClosed: "Cerradas",
      publicSurveys: "Encuestas públicas",
      import: "Importar",
      noPublicSurveys: "Este usuario no tiene encuestas públicas",
      notificationsBox: "Casilla de Notificaciones",
      clearAll: "Limpiar todas",
      noNotifications: "No tenés notificaciones pendientes",
      notificationsDesc: "Acá recibirás avisos sobre tus encuestas y avisos del administrador.",
      surveysIResponded: "Encuestas que respondí",
      photoTitle: "Foto de perfil",
      importTitle: "Importar encuesta",
      supportTitle: "Apoyar a OPPROS"
    },
    admin: {
      title: "Panel de Administración",
      totalSurveys: "Total encuestas",
      activeSurveys: "Encuestas activas",
      totalQuestions: "Total preguntas",
      closedSurveys: "Encuestas cerradas",
      privateNotice: "Las respuestas son privadas de cada encuestador. El superadmin no tiene acceso a ellas."
    },
    cookie: {
      text: "Usamos cookies esenciales para el funcionamiento del sitio (inicio de sesión) y guardamos tu preferencia de tema (claro/oscuro) e idioma en tu navegador. No usamos cookies de rastreo publicitario ni compartimos datos con terceros con ese fin.",
      moreInfo: "Más información",
      accept: "Entendido"
    },
    footer: {
      brand: "OPPROS Encuestario",
      tagline: "Plataforma de creación y gestión de encuestas en línea. Simple, clara y sin costos ocultos.",
      legalTitle: "Legal",
      terms: "Términos de uso",
      privacy: "Política de privacidad",
      cookies: "Uso de cookies",
      supportTitle: "Soporte",
      dataHandling: "Manejo de datos",
      contact: "Contacto",
      supportAppTitle: "Apoyar OPPROS",
      coffee: "Invitame un Cafecito",
      copyright: "OPPROS Encuestario. Todos los derechos reservados.",
      cloudNotice: "Almacenamiento seguro con Firebase / Google Cloud",
      close: "Cerrar"
    },
    seo: {
      title: "OPPROS — Plataforma Libre de Encuestas, Tests y Exámenes Online",
      description: "Crea encuestas profesionales, cuestionarios con tiempo límite y autoentrega, exámenes con corrección automática y widgets embebidos en 1 clic. 100% gratuito y sin límites."
    }
  },
  en: {
    nav: {
      home: "Home",
      createSurvey: "Create survey",
      search: "Explore",
      myProfile: "My Profile",
      login: "Log in",
      logout: "Log out",
      adminPanel: "Admin Panel",
      importGuide: "Import guide",
      embedTutorial: "Embed Tutorial",
      appTutorial: "App Guide",
      langTitle: "Switch language (ES / EN)"
    },
    hero: {
      badge: "Survey & Assessment Platform",
      title: "Create surveys and tests<br>people actually answer",
      subtitle: "17 question types, smart conditional logic, timed quizzes, profile tests, and real-time analytics.<br>Easy to set up, share anywhere, and comfortable to answer from any phone.",
      createBtn: "Create free survey",
      exploreBtn: "Explore public surveys",
      guestStart: "Get started free with Google",
      loggedCreate: "Create survey",
      loggedProfile: "My profile",
      embedGuideBtn: "Integrate into web or apps ↗",
      statTypes: "17 question types",
      statQuiz: "Quiz & Profile Tests",
      statRealtime: "Real-time metrics",
      statPrivacy: "Configurable privacy",
      statEmbeds: "Embeds & Widgets",
      statExport: "Excel Export",
      statCreatedOne: "{count} survey created",
      statCreatedMany: "{count} surveys created",
      loadingSurvey: "Loading survey..."
    },
    embedBanner: {
      helpTitle: "Want to embed a survey on your website?",
      helpDesc: "Add it as an inline section, popup window, or corner widget with a single line of code.",
      viewTutorial: "View examples & code ↗"
    },
    features: {
      sectionTitle: "Everything you can do with OPPROS",
      sectionSubtitle: "Clear, reliable tools to design, distribute, and analyze feedback without headaches.",
      f1Title: "17 Question Types & Quizzes",
      f1Desc: "Image choices, star ratings, NPS scales, matrices, rankings, and automated grading.",
      f2Title: "Web Embeds & Floating Widgets",
      f2Desc: "Seamlessly insert surveys into your own website with automatic height adjustments.",
      f3Title: "Live Statistics & Excel Export",
      f3Desc: "Instant charts, completion times, and full data export to Excel (.xlsx) or CSV.",
      f4Title: "Privacy & Duplicate Protection",
      f4Desc: "Publish to the public feed, share by private link, or restrict access with 1 response per account.",
      f5Title: "Adaptive Questions with Logic",
      f5Desc: "Show or hide questions dynamically based on the participant's prior answers.",
      f6Title: "AI Import & Plain Text Formats",
      f6Desc: "Paste plain text questions or generate them with ChatGPT/Gemini to import them in seconds.",
      seeEmbedTutorial: "Learn how to embed surveys in your website ↗",
      seeLogicTutorial: "See conditional logic guide ↗",
      seeImportGuide: "View ESDL import format ↗"
    },
    feed: {
      searchPlaceholder: "Search public surveys...",
      popularSurveys: "Popular surveys",
      latestSurveys: "Latest public surveys",
      surveysCount: "{count} survey{s}",
      loading: "Loading surveys...",
      emptyTitle: "No public surveys yet",
      emptyDesc: "Be the first to publish one.",
      takeSurvey: "Take survey",
      takeQuiz: "Take quiz",
      share: "Share",
      questionsCount: "{count} questions",
      responsesCount: "{count} responses",
      ownerBy: "By {name}",
      closesOn: "Closes {date}",
      faqTitle: "Frequently Asked Questions",
      useCasesLabel: "Guides by use case",
      useCaseTeachers: "For Teachers",
      useCaseStudents: "For Students",
      useCaseFeedback: "For Feedback",
      useCaseSurveys: "For Surveys",
      useCaseTests: "For Quizzes",
      useCaseAutoGrade: "Auto-Grading",
      useCaseEmbeds: "Web Embeds"
    },
    howItWorks: {
      title: "How it works?",
      step1Title: "1. Create your account",
      step1Desc: "Sign in with Google to manage surveys, view your responses and customize your profile.",
      step2Title: "2. Create a survey or quiz",
      step2Desc: "Choose from 17 question types: multiple choice, text, matrix, ranking, or timed quizzes with correct answers.",
      step3Title: "3. Share it",
      step3Desc: "Publish it for everyone, share it via link, or restrict access to specific email addresses.",
      step4Title: "4. Analyze results",
      step4Desc: "View real-time statistics, NPS, completion rates, download Excel or CSV results, and review individual responses."
    },
    privacy: {
      title: "Complete control over your privacy",
      publicTitle: "Public",
      publicDesc: "Appears in the public feed. Anyone can find and respond without needing an account.",
      linkTitle: "Private via link",
      linkDesc: "Does not appear in the feed. Only people with the direct link you share can answer.",
      accessTitle: "Restricted access",
      accessDesc: "Only authorized email addresses can respond. Requires user login."
    },
    categories: {
      all: "All categories",
      educacion: "Education & Academic",
      education: "Education & Academic",
      tecnologia: "Technology & Software",
      negocios: "Business & Corporate",
      business: "Business & Corporate",
      entretenimiento: "Entertainment & Gaming",
      salud: "Health & Wellness",
      opinion: "Public Opinion & Society",
      ciencia: "Science & Research",
      otros: "Others"
    },
    status: {
      active: "Active",
      draft: "Draft",
      closed: "Closed",
      closedLimit: "Closed (limit)"
    },
    meta: {
      noDesc: "No description",
      requireLogin: "Requires account",
      questions: "{count} questions",
      responses: "{count} responses"
    },
    actions: {
      respond: "Answer",
      takeQuiz: "Take test",
      edit: "Edit",
      analysis: "Analytics",
      export: "Export",
      delete: "Delete",
      share: "Share",
      close: "Close",
      save: "Save",
      cancel: "Cancel",
      back: "Back",
      apply: "Apply"
    },
    search: {
      title: "Survey Explorer",
      inputPlaceholder: "Search by title, topics, questions or creator...",
      searchBtn: "Search",
      filtersTitle: "Search filters",
      clearFilters: "Clear",
      categories: "Categories",
      availability: "Availability",
      onlyActive: "🟢 Active Only",
      allSurveys: "🌐 All (Includes closed)",
      type: "Type",
      allTypes: "📄 All surveys",
      onlyQuizzes: "🏆 Tests / Quizzes Only",
      sortBy: "Sort by:",
      recent: "Most recent",
      oldest: "Oldest",
      popular: "Most popular (responses)",
      alpha: "Title (A-Z)",
      resultsFound: "<strong>{count}</strong> survey{s} found",
      noResultsTitle: "No surveys found matching these filters",
      noResultsDesc: "Try searching with different keywords or adjusting side filters."
    },
    survey: {
      loginRequiredTitle: "Login required",
      sharedInfoTitle: "What information will be shared with the creator?",
      sharedInfo1: "Your Google name",
      sharedInfo2: "Your email address",
      sharedInfo3: "Your profile picture (optional)",
      sharedInfo4: "Your responses to this survey",
      sharedNotice: "This information will only be visible to the survey administrator.",
      loginGoogleBtn: "Sign in with Google & continue",
      cancelBtn: "Cancel",
      helloUser: "Hello, {name}",
      consentTitle: "Information to be shared",
      consentNotice: "Only the survey administrator will see this information. You can only respond once.",
      consentBtn: "Got it, continue",
      timeRemaining: "Time remaining:",
      submit: "Submit answers",
      submitAnswers: "Submit answers",
      required: "Required",
      saveChanges: "Save changes",
      testCompleted: "Quiz completed!",
      pointsRatio: "{score} / {total} pts",
      thankYou: "Thank you for your response!",
      anonymousFeedbackTitle: "Would you like to leave anonymous feedback for the creator?",
      anonymousFeedbackDesc: "Your feedback will be sent <strong>100% anonymously</strong>.",
      anonymousFeedbackPlaceholder: "Write your anonymous comment or suggestion here...",
      sendFeedbackBtn: "Send anonymous comment",
      feedbackSent: "Anonymous comment sent successfully!",
      backHome: "Back to Home",
      backPanel: "Back to Dashboard",
      closedTitle: "Survey closed",
      noResponse: "No response",
      correct: "Correct",
      incorrect: "Incorrect",
      notExist: "The survey does not exist or is no longer available.",
      restrictedAccess: "Restricted access: The account ({email}) is not authorized to take this survey.",
      alreadyResponded: "You have already submitted a response to this survey. Only one response per account is allowed.",
      notAvailable: "Survey unavailable",
      respondingAs: "Responding as",
      editModeNotice: "Edit mode: You are modifying an existing response.",
      yourAnswer: "Your answer...",
      writeAnswer: "Type your answer...",
      enterNumber: "Enter a number",
      yes: "Yes",
      no: "No",
      veryUnlikely: "Very unlikely",
      veryLikely: "Very likely",
      savingResponses: "Saving responses...",
      responseUpdated: "Response updated!",
      changesSaved: "Changes have been saved successfully.",
      answersSaved: "Your answers have been saved successfully.",
      cooldownNotice: "Please wait a few seconds before submitting another response.",
      requiredQuestionWarning: "The question \"{text}\" is required.",
      fastSubmitWarning: "Completed too fast. Please take a moment to review your answers before submitting."
    },
    questionTypes: {
      text: "Short text",
      textarea: "Long text",
      single: "Single choice",
      multi: "Multiple choice",
      slider: "Slider",
      rating: "Rating",
      nps: "NPS",
      number: "Number",
      date: "Date",
      time: "Time",
      email: "Email",
      image_choice: "Image",
      matrix: "Matrix",
      ranking: "Ranking",
      dropdown: "Dropdown",
      yes_no: "Yes / No",
      likert: "Likert Scale",
      probabilidad: "Probability Scale",
      quiz: "Test / Quiz"
    },
    builder: {
      title: "Survey Builder",
      surveyTitlePlaceholder: "Survey title...",
      surveyDescPlaceholder: "Add a brief description or objective...",
      addQuestion: "Add question",
      saveSurvey: "Save survey",
      publishSurvey: "Publish survey",
      publish: "Publish",
      previewSurvey: "Preview",
      statusDraft: "Draft",
      statusActive: "Active",
      statusClosed: "Closed",
      visPublic: "Public",
      visLink: "Private via link",
      visAccess: "Restricted access",
      saved: "Saved ✓",
      unsaved: "Unsaved",
      question: "Question",
      questionNum: "Question {num}",
      required: "Required",
      conditionalLogic: "Conditional logic",
      ifQuestion: "If Q{num} {op}{val}",
      questionPlaceholder: "Type your question here...",
      mySurvey: "My survey",
      clearSurvey: "Clear survey",
      confirmReset: "Are you sure you want to clear the entire survey and start from scratch? Unsaved questions will be lost.",
      resetSuccess: "✓ Survey cleared. Starting from scratch.",
      markCorrectOpts: "Mark correct option(s):",
      enableCorrect: "Enable correct answer",
      correctNotice: "When enabled, the survey cannot be published until correct answer(s) are selected for each question.",
      enableCondition: "Enable condition",
      showIf: "Show this question if…",
      sourceQuestion: "— Source question —",
      condition: "Condition",
      value: "Value",
      wasAnswered: "was answered",
      equals: "is equal to",
      notEquals: "is not equal to",
      contains: "contains",
      gte: "is greater than or equal to",
      lte: "is less than or equal to",
      removeCondition: "Remove condition",
      resultTitlePlaceholder: "Result title (e.g. Expert)",
      fromPts: "From (pts)",
      toPts: "To (pts)",
      resultDescPlaceholder: "Result description...",
      resultImgPlaceholder: "Result image URL (optional)",
      draftRestored: "✓ Draft successfully restored.",
      publishedSuccess: "Survey published successfully!\n\nYour survey is now active and available to users."
    },
    analysis: {
      title: "Analytics Panel",
      stats: "Stats",
      tabStats: "Stats",
      correctOption: "Correct Option",
      correctAccuracy: "Correct answer accuracy",
      tabResponses: "Individual responses",
      tabFeedback: "Anonymous feedback",
      totalResponses: "Total responses",
      completionRate: "Completion rate",
      exportCSV: "Export CSV",
      exportOptions: "Export Data",
      exportData: "Export Data",
      exportExcel: "Download Full Excel (.xlsx)",
      exportExcelDesc: "Multi-sheet spreadsheet: Metrics Summary/Analysis, Individual Responses, and Feedback.",
      exportCSVResponses: "Individual Responses CSV (.csv)",
      exportCSVResponsesDesc: "Complete respondent-by-respondent response matrix for Excel or SPSS.",
      exportCSVAnalytics: "Analytics & Stats CSV (.csv)",
      exportCSVAnalyticsDesc: "Totals, option counts, percentages, and averages for each question.",
      exportCSVUnified: "Unified Complete CSV (.csv)",
      exportCSVUnifiedDesc: "Single CSV file uniting summary, question analysis, and responses.",
      exportPDFReport: "Export Report to PDF / Print",
      exportPDFReportDesc: "Formal printable document with cover, metrics, question breakdown, and response matrix.",
      printPDF: "Print / PDF",
      deleteResponse: "Delete response",
      noResponses: "No responses recorded yet.",
      loading: "Loading analytics and statistics...",
      notFoundTitle: "Survey not found",
      notFoundDesc: "We could not find the requested survey.",
      privateAccessTitle: "Private Access",
      privateAccessDesc: "The responses and analytics for this survey are private. Only the creator has permission to view this page.",
      avgTime: "Average Time",
      dropOff: "Drop-off Rate",
      anonymousFeedback: "Anonymous Feedback",
      avgQuizScore: "Average Quiz Score",
      peakHoursTitle: "Activity Distribution by Time of Day",
      morning: "Morning (06 - 12h)",
      afternoon: "Tarde (12 - 18h)",
      night: "Evening (18 - 24h)",
      earlyMorning: "Night (00 - 06h)",
      respsAbbr: "resp.",
      loyaltyMetric: "Loyalty Metric",
      npsScore: "Net Promoter Score (NPS)",
      promoters: "Promoters (9-10)",
      passives: "Passives (7-8)",
      detractors: "Detractors (0-6)",
      votes: "votes",
      noAnswersYet: "No responses yet",
      noAnswersForQ: "No responses recorded for this question.",
      matrixTableTitle: "Full Response Matrix Table",
      row: "Row",
      option: "Option",
      responses: "Responses",
      percentage: "Percentage",
      date: "Date",
      duration: "Duration",
      user: "User",
      score: "Score",
      anonymousComment: "Anonymous Comment",
      randomOrder: "Random anonymous order",
      anonymousNotice: "Comments are 100% anonymous and shown in random order to protect participants' identity.",
      deleteConfirm: "Are you sure you want to delete this response? This action cannot be undone.",
      deletedSuccess: "Response deleted successfully."
    },
    profile: {
      mySurveys: "My surveys",
      notifications: "Notifications",
      myResponses: "My responses",
      settings: "Settings",
      themeCustomizer: "Customize App Theme",
      superadmin: "Superadmin Panel",
      editProfile: "Edit profile",
      deleteAccount: "Delete my account",
      saveProfile: "Save",
      profileSaved: "Saved ✓",
      noSurveysYet: "No surveys yet",
      noSurveysDesc: "Create your first survey and start gathering responses.",
      createFirst: "Create first survey",
      filterAll: "All",
      filterActive: "Active",
      filterDraft: "Drafts",
      filterClosed: "Closed",
      publicSurveys: "Public surveys",
      import: "Import",
      noPublicSurveys: "This user has no public surveys",
      notificationsBox: "Notification Box",
      clearAll: "Clear all",
      noNotifications: "No pending notifications",
      notificationsDesc: "Here you will receive updates about your surveys and admin notices.",
      surveysIResponded: "Surveys I answered",
      photoTitle: "Profile picture",
      importTitle: "Import survey",
      supportTitle: "Support OPPROS"
    },
    admin: {
      title: "Admin Panel",
      totalSurveys: "Total surveys",
      activeSurveys: "Active surveys",
      totalQuestions: "Total questions",
      closedSurveys: "Closed surveys",
      privateNotice: "Responses are private to each survey creator. Superadmin does not have access to them."
    },
    cookie: {
      text: "We use essential cookies for site functionality (sign-in) and store your theme (light/dark) and language preference in your browser. We do not use advertising tracking cookies or share data with third parties for that purpose.",
      moreInfo: "Learn more",
      accept: "Got it"
    },
    footer: {
      brand: "OPPROS Surveys",
      tagline: "Online survey, quiz and form creation platform. Simple, clear and with no hidden costs.",
      legalTitle: "Legal",
      terms: "Terms of use",
      privacy: "Privacy policy",
      cookies: "Cookie policy",
      supportTitle: "Support",
      dataHandling: "Data handling",
      contact: "Contact",
      supportAppTitle: "Support OPPROS",
      coffee: "Buy me a Coffee",
      copyright: "OPPROS Surveys. All rights reserved.",
      cloudNotice: "Secure storage powered by Firebase / Google Cloud",
      close: "Close"
    },
    seo: {
      title: "OPPROS — Free Online Surveys, Quizzes & Exam Platform",
      description: "Create professional surveys, timed quizzes with auto-submit, auto-graded exams, and 1-click embedded widgets. 100% free with no limits."
    }
  }
};

/** Get currently active language */
export function getLanguage() {
  try {
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      const urlLang = new URLSearchParams(window.location.search).get('lang');
      if (urlLang && dictionaries[urlLang.toLowerCase()]) {
        const normalized = urlLang.toLowerCase();
        localStorage.setItem(STORAGE_KEY, normalized);
        return normalized;
      }
    }
  } catch (e) {}
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved && dictionaries[saved]) return saved;
  const browserLang = navigator.language ? navigator.language.slice(0, 2).toLowerCase() : 'es';
  return dictionaries[browserLang] ? browserLang : 'es';
}

currentLang = getLanguage();

/** Change language & trigger re-render */
export function setLanguage(lang) {
  if (!dictionaries[lang]) return;
  currentLang = lang;
  localStorage.setItem(STORAGE_KEY, lang);
  updateDOMTranslations();

  // Notify active screens to update dynamic text
  if (window.renderHomeScreen && document.getElementById('home-screen')?.classList.contains('active')) {
    window.renderHomeScreen();
  }
  if (window.updateHeroSurveyCount) {
    window.updateHeroSurveyCount();
  }
  if (window.renderSearchScreen && document.getElementById('search-screen')?.classList.contains('active')) {
    window.renderSearchScreen();
  }
  if (window._renderSurveyList && document.getElementById('surveys-grid')) {
    window._renderSurveyList();
  }
  const u = window.currentUser ? window.currentUser() : null;
  if (u && window.renderProfileScreen && document.getElementById('profile-screen')?.classList.contains('active')) {
    window.renderProfileScreen(u.uid);
  }
  if (window._renderBuilder && document.getElementById('builder-screen')?.classList.contains('active')) {
    window._renderBuilder();
  }
  if (window._renderTakeSurvey && document.getElementById('take-screen')?.classList.contains('active')) {
    window._renderTakeSurvey();
  }
  if (window._renderAnalysisScreen && document.getElementById('analysis-screen')?.classList.contains('active') && window._currentAnalysisSurveyId) {
    window._renderAnalysisScreen(window._currentAnalysisSurveyId);
  }
  if (u && typeof window.renderNavUser === 'function') {
    window.renderNavUser(u);
  } else if (typeof window.renderNavUser === 'function') {
    window.renderNavUser(null);
  }
}

/** Toggle between es and en */
export function toggleLanguage() {
  setLanguage(currentLang === 'es' ? 'en' : 'es');
}

/** Translate key with optional params `{ count: 5 }` */
export function t(keyPath, params = {}) {
  const keys = keyPath.split('.');
  let val = dictionaries[currentLang];
  for (const k of keys) {
    if (val && val[k] !== undefined) {
      val = val[k];
    } else {
      // Fallback to Spanish if key missing in target language
      let fallback = dictionaries.es;
      for (const fk of keys) {
        if (fallback && fallback[fk] !== undefined) fallback = fallback[fk];
        else { fallback = keyPath; break; }
      }
      val = fallback;
      break;
    }
  }

  if (typeof val !== 'string') return keyPath;

  return val.replace(/\{(\w+)\}/g, (_, p) => (params[p] !== undefined ? params[p] : `{${p}}`));
}

/** Update elements with data-i18n attribute */
export function updateDOMTranslations() {
  if (typeof document === 'undefined') return;
  if (document.documentElement) document.documentElement.lang = currentLang;

  // Update page title & meta description on main app page when seo keys are present
  if (typeof document.getElementById === 'function' && document.getElementById('home-screen')) {
    const seoTitle = t('seo.title');
    if (seoTitle && seoTitle !== 'seo.title') document.title = seoTitle;
    if (typeof document.querySelector === 'function') {
      const metaDesc = document.querySelector('meta[name="description"]');
      const seoDesc = t('seo.description');
      if (metaDesc && seoDesc && seoDesc !== 'seo.description') {
        metaDesc.setAttribute('content', seoDesc);
      }
    }
  }

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key) el.innerHTML = t(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.placeholder = t(key);
  });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.title = t(key);
  });
  const langSelect = document.getElementById('lang-selector');
  if (langSelect) langSelect.value = currentLang;
  document.querySelectorAll('.lang-toggle-label').forEach(el => {
    el.textContent = currentLang.toUpperCase();
  });
}

window.getLanguage = getLanguage;
window.setLanguage = setLanguage;
window.toggleLanguage = toggleLanguage;
window.t = t;
window.updateDOMTranslations = updateDOMTranslations;
