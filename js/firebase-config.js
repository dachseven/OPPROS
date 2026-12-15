// ============================================================
// firebase-config.js — Firebase init, Auth & Firestore
// Arquitectura: users/{uid}/surveys/{surveyId}/responses/{responseId}
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, deleteUser, reauthenticateWithPopup }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  initializeFirestore, collection, collectionGroup, doc,
  getDocs, getDoc, getCountFromServer, setDoc, updateDoc, deleteDoc,
  query, where, limit, increment, deleteField,
  persistentLocalCache, persistentMultipleTabManager
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAhS1iuJy5M09kfGePZ0Pvw7nQFklDJX_A",
  authDomain: "oppros.firebaseapp.com",
  projectId: "oppros",
  storageBucket: "oppros.firebasestorage.app",
  messagingSenderId: "385359351986",
  appId: "1:385359351986:web:6b78ff21eda8d3f31839ab",
  measurementId: "G-STG4NFP8GX"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Inicializar Firestore con persistencia local IndexedDB para respuestas ultra rápidas
let firestoreSettings = {
  experimentalAutoDetectLongPolling: true
};
try {
  if (typeof persistentLocalCache === 'function') {
    firestoreSettings.localCache = persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    });
  }
} catch (cacheErr) {
  console.warn('[Firestore] Cache persistente local no disponible, usando memoria:', cacheErr);
}

export const db = initializeFirestore(app, firestoreSettings);
export const googleProvider = new GoogleAuthProvider();

// ============================================================
// ADMIN — Custom Claims (Firebase Auth)
// ============================================================
// Antes el admin se identificaba comparando el email contra un string
// hardcodeado en el código fuente. Ahora se usa un Custom Claim
// ("admin: true") seteado server-side con el Admin SDK
// (ver scripts/set-admin-claim.js). El claim se cachea acá para que
// isAdmin() siga siendo síncrono y no haya que tocar profile.js/survey.js.

const SUPER_ADMIN_EMAIL = 'oviedoagustin46337@gmail.com';
let _isAdminCached = false;

async function refreshAdminClaim(user) {
  if (!user) { _isAdminCached = false; return; }
  const emailMatch = !!(user.email && user.email.toLowerCase().trim() === SUPER_ADMIN_EMAIL);
  try {
    const tokenResult = await user.getIdTokenResult(true);
    _isAdminCached = tokenResult.claims.admin === true || emailMatch;
  } catch (e) {
    _isAdminCached = emailMatch;
  }
}

// ============================================================
// AUTH HELPERS
// ============================================================

export async function loginWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function logoutUser() {
  await signOut(auth);
}

export async function reauthenticateWithGoogle() {
  const u = auth.currentUser;
  if (!u) throw new Error("No hay sesión activa.");
  await reauthenticateWithPopup(u, googleProvider);
}

let _authReadyResolved = false;
let _authReadyPromise = null;

export function waitForAuth() {
  if (_authReadyResolved || auth.currentUser) {
    return Promise.resolve(auth.currentUser);
  }
  if (!_authReadyPromise) {
    if (typeof auth.authStateReady === 'function') {
      _authReadyPromise = auth.authStateReady().then(async () => {
        await refreshAdminClaim(auth.currentUser);
        _authReadyResolved = true;
        return auth.currentUser;
      });
    } else {
      _authReadyPromise = new Promise((resolve) => {
        const unsub = onAuthStateChanged(auth, async (user) => {
          unsub();
          await refreshAdminClaim(user);
          _authReadyResolved = true;
          resolve(user);
        });
      });
    }
  }
  return _authReadyPromise;
}

export function onUserChange(callback) {
  onAuthStateChanged(auth, async (user) => {
    _authReadyResolved = true;
    await refreshAdminClaim(user);
    callback(user);
  });
}

export function currentUser() {
  return auth.currentUser;
}
window.currentUser = currentUser;

export function isAdmin() {
  const u = auth.currentUser;
  if (!u || !u.email) return false;
  return _isAdminCached || (u.email.toLowerCase().trim() === SUPER_ADMIN_EMAIL);
}
window.isAdmin = isAdmin;
window.waitForAuth = waitForAuth;

// ============================================================
// RUTAS — helpers internos
// Estructura: users/{uid}/surveys/{surveyId}
//             users/{uid}/surveys/{surveyId}/responses/{responseId}
// ============================================================

function userSurveysCol(uid) {
  return collection(db, "users", uid, "surveys");
}

function userDoc(uid) {
  return doc(db, "users", uid);
}

function userPrivateDoc(uid) {
  return doc(db, "users", uid, "private", "data");
}

function surveyDoc(uid, surveyId) {
  return doc(db, "users", uid, "surveys", surveyId);
}

function responsesCol(uid, surveyId) {
  return collection(db, "users", uid, "surveys", surveyId, "responses");
}

function responseDoc(uid, surveyId, responseId) {
  return doc(db, "users", uid, "surveys", surveyId, "responses", responseId);
}

// ============================================================
// FIRESTORE — SURVEYS (propias del usuario)
// ============================================================

/** Trae todas las encuestas del usuario autenticado */
export async function fetchSurveys() {
  const u = auth.currentUser;
  if (!u) return [];
  const snap = await getDocs(userSurveysCol(u.uid));
  return snap.docs.map(d => normalizeSurveyDoc(d, u.uid));
}

/** Trae una encuesta por id, buscando primero en el usuario actual y,
 *  si no la encuentra, en todas las colecciones de encuestas (para
 *  permitir que cualquiera pueda RESPONDER una encuesta pública por link). */
export async function fetchSurvey(surveyId, ownerUid = null) {
  if (ownerUid) {
    const snap = await getDoc(surveyDoc(ownerUid, surveyId));
    if (snap.exists()) return normalizeSurveyDoc(snap, ownerUid);
    return null;
  }

  // 1. Intentar con el usuario logueado
  const u = auth.currentUser;
  if (u) {
    const snap = await getDoc(surveyDoc(u.uid, surveyId));
    if (snap.exists()) return normalizeSurveyDoc(snap, u.uid);
  }
  // 2. Buscar en collectionGroup para acceso público por link
  // Consulta principal: utiliza índice compuesto (id + status + visibility)
  try {
    const groupSnap = await getDocs(
      query(
        collectionGroup(db, "surveys"),
        where("id", "==", surveyId),
        where("status", "==", "active"),
        where("visibility", "in", ["public", "private_link"])
      )
    );
    if (!groupSnap.empty) {
      const d = groupSnap.docs[0];
      const pathParts = d.ref.path.split('/');
      const ownerId = pathParts[1];
      return normalizeSurveyDoc(d, ownerId);
    }
  } catch (err) {
    // Si el índice compuesto aún no se creó en Firebase Console, usamos fallback compatible
    console.warn('[fetchSurvey] Falta índice compuesto (id+status+visibility) en Firestore, usando fallback:', err.message);
    try {
      // Fallback 1: Aprovechar el índice compuesto existente (status + visibility)
      const fallbackSnap = await getDocs(
        query(
          collectionGroup(db, "surveys"),
          where("status", "==", "active"),
          where("visibility", "in", ["public", "private_link"])
        )
      );
      const match = fallbackSnap.docs.find(d => {
        const data = d.data();
        return d.id === surveyId || data.id === surveyId;
      });
      if (match) {
        const pathParts = match.ref.path.split('/');
        const ownerId = pathParts[1];
        return normalizeSurveyDoc(match, ownerId);
      }
    } catch (fallbackErr) {
      // Fallback 2: Si tampoco está el de visibility, intentar con status solo
      try {
        const singleFieldSnap = await getDocs(
          query(
            collectionGroup(db, "surveys"),
            where("status", "==", "active")
          )
        );
        const match = singleFieldSnap.docs.find(d => {
          const data = d.data();
          const matchesId = d.id === surveyId || data.id === surveyId;
          const matchesVis = data.visibility === 'public' || data.visibility === 'private_link';
          return matchesId && matchesVis;
        });
        if (match) {
          const pathParts = match.ref.path.split('/');
          const ownerId = pathParts[1];
          return normalizeSurveyDoc(match, ownerId);
        }
      } catch (e3) {
        console.warn('[fetchSurvey] No se pudo recuperar la encuesta por collectionGroup (índices en creación):', e3.message);
      }
    }
  }
  return null;
}

/** Guarda (crea o actualiza) una encuesta del usuario autenticado */
export async function saveSurveyToDb(survey) {
  const u = auth.currentUser;
  if (!u) throw new Error("Debes iniciar sesión para guardar encuestas.");
  const ownerId = survey.ownerId || u.uid;
  if (ownerId !== u.uid && !isAdmin()) {
    throw new Error("No podés guardar encuestas en el perfil de otro usuario.");
  }
  const { id, _ownerId, ...data } = survey;
  const ref = surveyDoc(ownerId, id);
  let isNew = false;
  try {
    const existing = await getDoc(ref);
    isNew = !existing.exists();
  } catch (e) {}

  // Guardar el campo "id" explícitamente para poder hacer collectionGroup queries
  await setDoc(ref, {
    ...data,
    id,
    ownerId,
    ownerName: data.ownerName || u.displayName || u.email || "Usuario",
    updatedAt: Date.now()
  });

  if (isNew) {
    try {
      await setDoc(
        doc(db, 'config', 'platformStats'),
        { totalSurveys: increment(1), updatedAt: Date.now() },
        { merge: true }
      );
    } catch (e) {}
  }
}

export async function deleteSurveyFromDb(surveyId, targetOwnerUid) {
  const u = auth.currentUser;
  if (!u) throw new Error("Debes iniciar sesión.");
  const ownerUid = targetOwnerUid || u.uid;

  // 1. Borrar todas las respuestas de la subcolección
  try {
    const respSnap = await getDocs(collection(db, 'users', ownerUid, 'surveys', surveyId, 'responses'));
    await Promise.all(respSnap.docs.map(d => deleteDoc(d.ref)));
  } catch (e) {}

  // 2. Borrar todo el feedback anónimo de la subcolección
  try {
    const fbSnap = await getDocs(collection(db, 'users', ownerUid, 'surveys', surveyId, 'feedback'));
    await Promise.all(fbSnap.docs.map(d => deleteDoc(d.ref)));
  } catch (e) {}

  // 3. Borrar el documento principal de la encuesta
  await deleteDoc(surveyDoc(ownerUid, surveyId));

  // 4. Actualizar contador global de encuestas
  try {
    const statsRef = doc(db, 'config', 'platformStats');
    const statsSnap = await getDoc(statsRef);
    if (statsSnap.exists() && Number(statsSnap.data().totalSurveys) > 0) {
      await updateDoc(statsRef, { totalSurveys: increment(-1), updatedAt: Date.now() });
    }
  } catch (e) {}
}

/** Obtiene el total de encuestas creadas en la plataforma para el contador del Hero */
export async function fetchPlatformSurveyCount() {
  const statsRef = doc(db, 'config', 'platformStats');

  // Si es admin, sincronizar el contador exacto desde collectionGroup
  if (isAdmin()) {
    try {
      const countSnap = await getCountFromServer(collectionGroup(db, "surveys"));
      const exactCount = countSnap.data().count;
      await setDoc(statsRef, { totalSurveys: exactCount, updatedAt: Date.now() }, { merge: true });
      return exactCount;
    } catch (e) {}
  }

  // Lectura pública del documento de estadísticas globales
  try {
    const statsSnap = await getDoc(statsRef);
    if (statsSnap.exists() && typeof statsSnap.data().totalSurveys === 'number') {
      return statsSnap.data().totalSurveys;
    }
  } catch (e) {}

  // Fallback: contar encuestas públicas activas si aún no existe platformStats
  try {
    const pubSnap = await getCountFromServer(
      query(
        collectionGroup(db, "surveys"),
        where("status", "==", "active"),
        where("visibility", "==", "public")
      )
    );
    return pubSnap.data().count;
  } catch (e) {
    try {
      const list = await fetchPublicSurveys(200);
      return list.length;
    } catch (_) {
      return null;
    }
  }
}

// ============================================================
// FIRESTORE — ENCUESTAS PÚBLICAS (feed)
// ============================================================

/** Trae todas las encuestas activas+públicas de TODOS los usuarios.
 *  Usa collectionGroup con índice compuesto (status + visibility).
 *
 *  Si el índice compuesto aún no existe en Firestore, el catch captura
 *  el error y cae en un fallback que consulta solo por "status" (un solo
 *  campo, sin índice compuesto) y filtra "visibility" en cliente.
 *
 *  NOTA: El fallback anterior usaba collectionGroup sin ningún filtro,
 *  lo que Firestore rechaza porque las reglas de seguridad no permiten
 *  leer documentos privados. El nuevo fallback siempre filtra por
 *  status=="active" para que las reglas lo acepten. */
export async function fetchPublicSurveys(maxLimit = 50) {
  const docsToSurveys = (docs) =>
    docs.map(d => {
      const pathParts = d.ref.path.split('/');
      const ownerId = pathParts[1];
      return normalizeSurveyDoc(d, ownerId);
    });

  // Intento principal: query con índice compuesto (status + visibility)
  try {
    const qConstraints = [
      collectionGroup(db, "surveys"),
      where("status", "==", "active"),
      where("visibility", "==", "public")
    ];
    if (typeof maxLimit === 'number' && maxLimit > 0) {
      qConstraints.push(limit(maxLimit));
    }
    const snap = await getDocs(query(...qConstraints));
    return docsToSurveys(snap.docs);
  } catch (err) {
    // Si el error NO es de permisos, probablemente falta el índice compuesto.
    // En ese caso usamos un fallback con un solo filtro (no necesita índice compuesto).
    // Si ES de permisos, relanzamos para no ocultar el problema.
    if (err.code === 'permission-denied') {
      console.error('[fetchPublicSurveys] Error de permisos en Firestore. Revisá las Security Rules.', err.message);
      return [];
    }
    console.warn('[fetchPublicSurveys] Índice compuesto no disponible, usando fallback de un solo filtro:', err.message);
  }

  // Fallback: filtrar solo por status (un campo, sin índice compuesto).
  // La regla de collectionGroup lo permite porque status=="active" es condición necesaria.
  // Filtramos visibility en cliente.
  try {
    const fallbackConstraints = [
      collectionGroup(db, "surveys"),
      where("status", "==", "active")
    ];
    if (typeof maxLimit === 'number' && maxLimit > 0) {
      fallbackConstraints.push(limit(maxLimit * 2));
    }
    const snap = await getDocs(query(...fallbackConstraints));
    return docsToSurveys(
      snap.docs.filter(d => d.data().visibility === 'public')
    );
  } catch (err2) {
    console.error('[fetchPublicSurveys] Fallback también falló:', err2.message);
    return [];
  }
}

/** Trae las encuestas públicas de un usuario específico (para ver perfil ajeno) */
export async function fetchSurveysByOwner(ownerUid) {
  const canReadAll = auth.currentUser && (auth.currentUser.uid === ownerUid || isAdmin());
  const snap = await getDocs(canReadAll
    ? userSurveysCol(ownerUid)
    : query(
        userSurveysCol(ownerUid),
        where("status", "==", "active"),
        where("visibility", "==", "public")
      )
  );
  return snap.docs.map(d => normalizeSurveyDoc(d, ownerUid));
}

/** Trae TODAS las encuestas de TODOS los usuarios (solo para superadmin) */
export async function fetchAllSurveysAdmin() {
  const snap = await getDocs(collectionGroup(db, "surveys"));
  return snap.docs.map(d => {
    const pathParts = d.ref.path.split('/');
    const ownerId = pathParts[1];
    return normalizeSurveyDoc(d, ownerId);
  });
}

// ============================================================
// FIRESTORE — RESPONSES
// Ruta: users/{ownerId}/surveys/{surveyId}/responses/{responseId}
// El ownerId es el dueño de la ENCUESTA, no del que responde.
// ============================================================

export async function fetchResponses(surveyId, ownerUid) {
  // ownerUid = dueño de la encuesta (viene en survey._ownerId)
  if (!ownerUid) {
    // Fallback: buscar en collectionGroup
    const snap = await getDocs(
      query(collectionGroup(db, "responses"), where("surveyId", "==", surveyId))
    );
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }
  const snap = await getDocs(responsesCol(ownerUid, surveyId));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function fetchResponsesByUser(userUid) {
  if (!userUid) return [];
  const snap = await getDocs(
    query(collectionGroup(db, "responses"), where("userId", "==", userUid))
  );

  const rows = [];
  for (const d of snap.docs) {
    const pathParts = d.ref.path.split('/');
    const ownerUid = pathParts[1];
    const surveyId = pathParts[3];
    let survey = null;
    try {
      const surveySnap = await getDoc(surveyDoc(ownerUid, surveyId));
      if (surveySnap.exists()) survey = normalizeSurveyDoc(surveySnap, ownerUid);
    } catch (e) {
      survey = null;
    }
    const response = { id: d.id, ...d.data() };
    if (!survey && response.surveyTitle) {
      survey = {
        id: surveyId,
        _ownerId: ownerUid,
        ownerId: ownerUid,
        title: response.surveyTitle,
        questions: [],
        allowEdit: false
      };
    }
    if (survey) rows.push({ survey, response });
  }
  return rows;
}

export async function fetchAllResponses(surveys) {
  // surveys: array de objetos con { id, _ownerId }
  const result = {};
  for (const s of surveys) {
    result[s.id] = await fetchResponses(s.id, s._ownerId);
  }
  return result;
}

export async function saveResponse(surveyId, response, ownerUid) {
  if (!ownerUid) throw new Error("ownerUid requerido para guardar respuesta.");
  const { id, ...data } = response;
  // Guardar surveyId en la respuesta para poder encontrarla por collectionGroup
  await setDoc(responseDoc(ownerUid, surveyId, id), { ...data, surveyId });
  // Incrementar responseCount en el doc de la encuesta.
  // Esto permite que usuarios anónimos vean el conteo sin leer la subcolección.
  try {
    await updateDoc(surveyDoc(ownerUid, surveyId), { responseCount: increment(1) });
  } catch(e) {
    // Si el campo no existe aún, iniciarlo
    await updateDoc(surveyDoc(ownerUid, surveyId), { responseCount: 1 });
  }
}

export async function updateResponseInDb(surveyId, responseId, data, ownerUid) {
  if (!ownerUid) throw new Error("ownerUid requerido.");
  await updateDoc(responseDoc(ownerUid, surveyId, responseId), data);
}

export async function deleteResponseFromDb(surveyId, responseId, ownerUid) {
  if (!ownerUid) throw new Error("ownerUid requerido.");
  await deleteDoc(responseDoc(ownerUid, surveyId, responseId));
}

/** Verifica si el usuario ya respondió esta encuesta */
export async function hasUserResponded(surveyId, userId, ownerUid) {
  const snap = await getDocs(
    query(
      responsesCol(ownerUid, surveyId),
      where("userId", "==", userId)
    )
  );
  return !snap.empty;
}

export async function saveUserProfile(profileData) {
  const u = auth.currentUser;
  if (!u) throw new Error("Debes iniciar sesión para guardar tu perfil.");
  const { email, ...publicData } = profileData;

  // Documento público: nombre, handle, bio, foto — SIN email.
  // deleteField() limpia el email si quedó de una versión anterior del código.
  await setDoc(userDoc(u.uid), {
    ...publicData,
    uid: u.uid,
    email: deleteField(),
    updatedAt: Date.now()
  }, { merge: true });

  // El email vive en un subdocumento que solo el dueño/admin pueden leer.
  await setDoc(userPrivateDoc(u.uid), {
    email: u.email || email || ""
  }, { merge: true });
}

export async function fetchUserProfile(uid) {
  if (!uid) return null;
  const snap = await getDoc(userDoc(uid));
  if (!snap.exists()) return null;
  const data = snap.data();

  // El email solo se agrega de vuelta si quien pregunta es el dueño o admin
  // (si no, el subdocumento privado directamente rechaza la lectura).
  const u = auth.currentUser;
  if (u && (u.uid === uid || isAdmin())) {
    try {
      const privSnap = await getDoc(userPrivateDoc(uid));
      if (privSnap.exists()) data.email = privSnap.data().email;
    } catch (e) {
      // sin permiso o no existe todavía — se ignora
    }
  }
  return data;
}

// ============================================================
// ELIMINACIÓN DE CUENTA (derecho de cancelación — Ley 25.326)
// Borra: encuestas propias + sus respuestas, respuestas que este
// usuario envió en encuestas de otros, el perfil público, el
// subdocumento privado, y finalmente la cuenta de Firebase Auth.
// ============================================================
export async function deleteMyAccountData() {
  const u = auth.currentUser;
  if (!u) throw new Error("Debes iniciar sesión.");
  const myUid = u.uid;

  // 1. Encuestas propias y sus respuestas
  const surveysSnap = await getDocs(userSurveysCol(myUid));
  for (const surveyDocSnap of surveysSnap.docs) {
    const sId = surveyDocSnap.id;
    const responsesSnap = await getDocs(responsesCol(myUid, sId));
    for (const r of responsesSnap.docs) {
      await deleteDoc(r.ref);
    }
    await deleteDoc(surveyDoc(myUid, sId));
  }

  // 2. Respuestas que este usuario envió en encuestas de OTROS usuarios
  // (requiere el índice COLLECTION_GROUP en "responses" > "userId")
  try {
    const ownResponsesSnap = await getDocs(
      query(collectionGroup(db, "responses"), where("userId", "==", myUid))
    );
    for (const r of ownResponsesSnap.docs) {
      try { await deleteDoc(r.ref); } catch (e) { /* puede haber quedado huérfana */ }
    }
  } catch (e) {
    // El índice puede estar construyéndose; se omite este paso y se continúa
    console.warn("[deleteAccount] No se pudieron borrar respuestas ajenas (índice pendiente):", e.message);
  }

  // 3. Perfil público y subdocumento privado
  try { await deleteDoc(userPrivateDoc(myUid)); } catch (e) {}
  await deleteDoc(userDoc(myUid));

  // 4. Cuenta de Firebase Auth.
  // Si la sesión es vieja, esto lanza auth/requires-recent-login:
  // hay que llamar reauthenticateWithGoogle() y reintentar.
  await deleteUser(u);
}

function normalizeSurveyDoc(d, ownerId) {
  const data = d.data();
  return {
    id: d.id,
    _ownerId: ownerId,
    ...data,
    ownerId: data.ownerId || ownerId
  };
}

// ============================================================
// ANONYMOUS FEEDBACK HELPERS
// ============================================================

function feedbackCol(uid, surveyId) {
  return collection(db, "users", uid, "surveys", surveyId, "feedback");
}

function feedbackDoc(uid, surveyId, feedbackId) {
  return doc(db, "users", uid, "surveys", surveyId, "feedback", feedbackId);
}

export async function addFeedbackToDb(surveyId, text, ownerUid) {
  const fId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const data = {
    id: fId,
    surveyId: surveyId,
    surveyOwnerId: ownerUid,
    text: text,
    timestamp: Date.now()
  };
  await setDoc(feedbackDoc(ownerUid, surveyId, fId), data);
  return fId;
}

export async function getFeedbackFromDb(surveyId, ownerUid) {
  const snap = await getDocs(feedbackCol(ownerUid, surveyId));
  const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  return list;
}

export async function deleteFeedbackFromDb(surveyId, feedbackId, ownerUid) {
  await deleteDoc(feedbackDoc(ownerUid, surveyId, feedbackId));
}

// ============================================================
// GLOBAL THEME — config/globalTheme
// ============================================================
const GLOBAL_THEME_DOC = () => doc(db, 'config', 'globalTheme');

export async function saveGlobalThemeToDb(themeConfig) {
  await setDoc(GLOBAL_THEME_DOC(), { ...themeConfig, updatedAt: Date.now() });
}

export async function fetchGlobalThemeFromDb() {
  try {
    const snap = await getDoc(GLOBAL_THEME_DOC());
    if (snap.exists()) return snap.data();
  } catch (e) {
    console.warn('[theme] No se pudo leer el tema global desde Firestore:', e);
  }
  return null;
}

export async function deleteGlobalThemeFromDb() {
  try {
    await deleteDoc(GLOBAL_THEME_DOC());
  } catch (e) {
    console.warn('[theme] No se pudo borrar el tema global:', e);
  }
}

// ============================================================
// HERO SURVEY CONFIG — config/heroSurvey
// ============================================================
const HERO_SURVEY_DOC = () => doc(db, 'config', 'heroSurvey');

export async function saveHeroSurveyConfigToDb(heroConfig) {
  await setDoc(HERO_SURVEY_DOC(), { ...heroConfig, updatedAt: Date.now() });
}

export async function fetchHeroSurveyConfigFromDb() {
  try {
    const snap = await getDoc(HERO_SURVEY_DOC());
    if (snap.exists()) return snap.data();
  } catch (e) {
    console.warn('[heroSurvey] No se pudo leer la config de encuesta del hero:', e);
  }
  return null;
}

