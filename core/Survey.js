// ============================================================
// core/Survey.js — OPPROS Survey Aggregate Model
// Central Domain Entity for survey lifecycles, scoring, and questions.
// ============================================================

import { Question } from './Question.js';

export class Survey {
  constructor(data = {}) {
    const d = data && typeof data === 'object' ? data : {};

    this.id = String(d.id || `s_${Date.now()}_${Math.floor(Math.random() * 10000)}`);
    this.title = String(d.title || 'Nueva Encuesta');
    this.description = String(d.description || '');
    this.ownerUid = d.ownerUid ? String(d.ownerUid) : null;
    this.status = d.status ? String(d.status).toLowerCase() : (d.active === false ? 'closed' : 'active');
    
    // Limits and schedules
    this.closeDate = d.closeDate ? String(d.closeDate) : null;
    this.responseLimit = !isNaN(Number(d.responseLimit)) && Number(d.responseLimit) > 0 ? Number(d.responseLimit) : null;
    this.timeLimit = !isNaN(Number(d.timeLimit)) ? Number(d.timeLimit) : null;

    // Quiz & Examination
    this.isQuiz = Boolean(d.isQuiz);
    this.passingScore = !isNaN(Number(d.passingScore)) ? Number(d.passingScore) : 60;
    this.showScoreOnFinish = d.showScoreOnFinish !== undefined ? Boolean(d.showScoreOnFinish) : true;
    this.allowReview = d.allowReview !== undefined ? Boolean(d.allowReview) : false;

    // Profiles & Archetypes Test (Leadership, Personality, Characters)
    this.isProfileTest = Boolean(d.isProfileTest);
    this.profileResults = Array.isArray(d.profileResults) ? JSON.parse(JSON.stringify(d.profileResults)) : [];

    // Appearance & Settings
    this.theme = typeof d.theme === 'object' ? { ...d.theme } : String(d.theme || 'default');
    this.tags = Array.isArray(d.tags) ? [...d.tags] : [];
    this.views = !isNaN(Number(d.views)) ? Math.max(0, Number(d.views)) : 0;
    this.createdAt = d.createdAt ? new Date(d.createdAt).toISOString() : new Date().toISOString();
    this.updatedAt = d.updatedAt ? new Date(d.updatedAt).toISOString() : new Date().toISOString();

    // Initialize Question instances
    this.questions = [];
    if (Array.isArray(d.questions)) {
      this.questions = d.questions.filter(Boolean).map(q => (q instanceof Question ? q : new Question(q)));
    }
  }

  /**
   * Adds a question to the survey.
   */
  addQuestion(questionData) {
    const q = questionData instanceof Question ? questionData : new Question(questionData);
    this.questions.push(q);
    this.touch();
    return q;
  }

  /**
   * Removes a question by its unique identifier.
   */
  removeQuestion(questionId) {
    const idx = this.questions.findIndex(q => q.id === questionId);
    if (idx !== -1) {
      const removed = this.questions.splice(idx, 1)[0];
      this.touch();
      return removed;
    }
    return null;
  }

  /**
   * Retrieves a question by ID.
   */
  getQuestion(questionId) {
    return this.questions.find(q => q.id === questionId) || null;
  }

  /**
   * Reorders questions according to an ordered list of IDs.
   */
  reorderQuestions(orderedIds = []) {
    if (!Array.isArray(orderedIds)) return;
    const map = new Map(this.questions.map(q => [q.id, q]));
    const reordered = [];

    for (const id of orderedIds) {
      if (map.has(id)) {
        reordered.push(map.get(id));
        map.delete(id);
      }
    }
    // Append any questions not specified in orderedIds
    for (const remaining of map.values()) {
      reordered.push(remaining);
    }
    this.questions = reordered;
    this.touch();
  }

  /**
   * Checks whether the survey is open for receiving responses.
   */
  isOpen(responseCount = 0) {
    if (this.status !== 'active') return false;
    if (this.closeDate) {
      const close = new Date(this.closeDate);
      close.setHours(23, 59, 59, 999);
      if (Date.now() > close.getTime()) return false;
    }
    if (this.responseLimit && this.responseLimit > 0) {
      if ((responseCount || 0) >= this.responseLimit) return false;
    }
    return true;
  }

  /**
   * Returns human-readable reason why survey is closed, or null if open.
   */
  getClosedReason(responseCount = 0) {
    if (this.status === 'draft') return 'Esta encuesta es un borrador y no está disponible.';
    if (this.status === 'closed') return 'Esta encuesta ha sido cerrada por el administrador.';
    if (this.closeDate) {
      const close = new Date(this.closeDate);
      close.setHours(23, 59, 59, 999);
      if (Date.now() > close.getTime()) {
        return `Esta encuesta cerró el ${new Date(this.closeDate).toLocaleDateString('es')}.`;
      }
    }
    if (this.responseLimit && this.responseLimit > 0) {
      if ((responseCount || 0) >= this.responseLimit) {
        return `Esta encuesta alcanzó su límite de ${this.responseLimit} respuestas.`;
      }
    }
    return null;
  }

  /**
   * Calculates maximum possible points if configured as a quiz.
   */
  calculateMaxScore() {
    return this.questions.reduce((total, q) => {
      const isQuizQ = q.hasCorrectAnswer || q.type === 'quiz' || Boolean(q.correctAnswer);
      if (!isQuizQ) return total;
      const pts = !isNaN(Number(q.points)) && Number(q.points) > 0 ? Number(q.points) : 1;
      return total + pts;
    }, 0);
  }

  /**
   * Validates survey structure.
   */
  validate() {
    const errors = [];
    if (!this.title.trim()) {
      errors.push('El título de la encuesta no puede estar vacío.');
    }
    if (!Array.isArray(this.questions) || this.questions.length === 0) {
      errors.push('La encuesta debe tener al menos una pregunta.');
    }
    const seenIds = new Set();
    for (const q of this.questions) {
      if (seenIds.has(q.id)) {
        errors.push(`Identificador duplicado en preguntas: "${q.id}".`);
      }
      seenIds.add(q.id);
      if (!q.text.trim()) {
        errors.push(`La pregunta "${q.id}" no tiene texto definido.`);
      }
    }
    return {
      valid: errors.length === 0,
      errors
    };
  }

  touch() {
    this.updatedAt = new Date().toISOString();
  }

  toJSON() {
    return {
      id: this.id,
      title: this.title,
      description: this.description,
      ownerUid: this.ownerUid,
      status: this.status,
      closeDate: this.closeDate,
      responseLimit: this.responseLimit,
      timeLimit: this.timeLimit,
      isQuiz: this.isQuiz,
      passingScore: this.passingScore,
      showScoreOnFinish: this.showScoreOnFinish,
      allowReview: this.allowReview,
      isProfileTest: this.isProfileTest,
      profileResults: JSON.parse(JSON.stringify(this.profileResults || [])),
      theme: this.theme,
      tags: [...this.tags],
      views: this.views,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      questions: this.questions.map(q => (typeof q.toJSON === 'function' ? q.toJSON() : q))
    };
  }

  clone() {
    return new Survey(this.toJSON());
  }
}
