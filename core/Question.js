// ============================================================
// core/Question.js — OPPROS Question Model & Validation
// Robust domain entity supporting all 17 OPPROS question types.
// ============================================================

export const SUPPORTED_QUESTION_TYPES = Object.freeze([
  'text', 'paragraph', 'radio', 'checkbox', 'select', 'scale',
  'rating', 'date', 'time', 'email', 'number', 'tel',
  'matrix', 'ranking', 'slider', 'signature', 'file',
  // Standard aliases
  'single', 'multi', 'dropdown', 'yes_no', 'nps', 'quiz', 'image_choice',
  'likert', 'probabilidad'
]);

export class Question {
  constructor(data = {}) {
    const d = data && typeof data === 'object' ? data : {};

    this.id = String(d.id || `q_${Date.now()}_${Math.floor(Math.random() * 10000)}`);
    this.type = Question.normalizeType(d.type);
    this.text = String(d.text || '');
    this.description = String(d.description || '');
    this.required = Boolean(d.required);
    
    // Lists and options
    this.options = Array.isArray(d.options) ? [...d.options] : [];
    this.optionProfiles = Array.isArray(d.optionProfiles) ? [...d.optionProfiles] : [];
    this.matrixRows = Array.isArray(d.matrixRows) ? [...d.matrixRows] : [];
    this.matrixCols = Array.isArray(d.matrixCols) ? [...d.matrixCols] : [];
    this.rankingItems = Array.isArray(d.rankingItems) ? [...d.rankingItems] : [];
    this.quizOpts = Array.isArray(d.quizOpts) ? JSON.parse(JSON.stringify(d.quizOpts)) : [];
    this.imageOpts = Array.isArray(d.imageOpts) ? JSON.parse(JSON.stringify(d.imageOpts)) : [];
    this.likertOpts = Array.isArray(d.likertOpts) ? [...d.likertOpts] : [];
    this.probOpts = Array.isArray(d.probOpts) ? [...d.probOpts] : [];

    // Numerical and Range properties
    this.min = d.min !== undefined && d.min !== null && !isNaN(Number(d.min)) ? Number(d.min) : null;
    this.max = d.max !== undefined && d.max !== null && !isNaN(Number(d.max)) ? Number(d.max) : null;
    this.step = d.step !== undefined && d.step !== null && !isNaN(Number(d.step)) ? Number(d.step) : null;

    // Scoring & Answers
    this.hasCorrectAnswer = Boolean(d.hasCorrectAnswer || d.correctAnswer !== undefined);
    this.points = !isNaN(Number(d.points)) ? Number(d.points) : (this.hasCorrectAnswer ? 1 : 0);
    this.correctAnswers = d.correctAnswers !== undefined ? d.correctAnswers : null;
    this.correctAnswer = d.correctAnswer !== undefined ? d.correctAnswer : null;

    // Conditions
    this.condition = d.condition && typeof d.condition === 'object' ? { ...d.condition } : null;
    this.rules = d.rules && typeof d.rules === 'object' ? JSON.parse(JSON.stringify(d.rules)) : null;

    // Extra meta
    this.placeholder = String(d.placeholder || '');
    this.validationRegex = d.validationRegex ? String(d.validationRegex) : null;
    this.mediaUrl = d.mediaUrl ? String(d.mediaUrl) : null;
  }

  /**
   * Normalizes standard and aliased question types.
   */
  static normalizeType(rawType) {
    if (!rawType) return 'text';
    const t = String(rawType).trim().toLowerCase();
    switch (t) {
      case 'textarea': return 'paragraph';
      case 'single_choice': case 'multiple_choice': return 'radio';
      case 'multiple_selection': case 'multi_choice': return 'checkbox';
      case 'dropdown': return 'select';
      case 'nps': return 'scale';
      case 'phone': return 'tel';
      default: return t;
    }
  }

  /**
   * Returns option labels list according to question type.
   */
  getOptionLabels() {
    if (['radio', 'checkbox', 'select', 'single', 'multi', 'dropdown'].includes(this.type)) {
      return this.options.map(o => typeof o === 'object' && o !== null ? (o.label || o.text || String(o)) : String(o));
    }
    if (this.type === 'scale' || this.type === 'nps') {
      const min = this.min !== null ? this.min : 1;
      const max = this.max !== null ? this.max : (this.type === 'nps' ? 10 : 5);
      const labels = [];
      for (let i = min; i <= max; i++) labels.push(String(i));
      return labels;
    }
    if (this.type === 'rating') {
      const max = this.max !== null ? this.max : 5;
      const labels = [];
      for (let i = 1; i <= max; i++) labels.push(String(i));
      return labels;
    }
    if (this.type === 'quiz' && Array.isArray(this.quizOpts)) {
      return this.quizOpts.map(o => o.label || '');
    }
    if (this.type === 'matrix') {
      return this.matrixCols || [];
    }
    if (this.type === 'ranking') {
      return this.rankingItems || [];
    }
    if (this.type === 'likert') {
      return this.likertOpts.length ? [...this.likertOpts] : ['Muy de acuerdo', 'De acuerdo', 'Neutral', 'En desacuerdo', 'Muy en desacuerdo'];
    }
    if (this.type === 'probabilidad') {
      return this.probOpts.length ? [...this.probOpts] : ['Sí', 'Probablemente sí', 'Probablemente no', 'No'];
    }
    return [];
  }

  /**
   * Returns a Set with normalized correct answer strings.
   */
  getCorrectAnswersSet() {
    const correctSet = new Set();
    const addStr = (str) => {
      if (str === undefined || str === null || str === '') return;
      const s = String(str);
      if (s.includes('|')) {
        s.split('|').forEach(sub => {
          const t = sub.trim().toLowerCase();
          if (t) correctSet.add(t);
        });
      } else {
        correctSet.add(s.trim().toLowerCase());
      }
    };

    if (this.hasCorrectAnswer) {
      if (Array.isArray(this.correctAnswers)) {
        this.correctAnswers.forEach(addStr);
      } else if (this.correctAnswers && typeof this.correctAnswers === 'object') {
        Object.entries(this.correctAnswers).forEach(([r, c]) => {
          if (c) correctSet.add(`${String(r).trim().toLowerCase()}:::${String(c).trim().toLowerCase()}`);
        });
      } else if (this.correctAnswers !== undefined && this.correctAnswers !== null) {
        addStr(this.correctAnswers);
      }
    }

    if (this.type === 'quiz' && Array.isArray(this.quizOpts)) {
      this.quizOpts.forEach((opt, idx) => {
        if (opt.isCorrect || (opt.points && opt.points > 0)) {
          if (opt.label) correctSet.add(String(opt.label).trim().toLowerCase());
          correctSet.add(String(idx));
        }
      });
    }

    if (this.correctAnswer) {
      addStr(this.correctAnswer);
    }

    return correctSet;
  }

  /**
   * Evaluates if a submitted answer is correct.
   */
  isAnswerCorrect(answer) {
    if (answer === undefined || answer === null || answer === '') return false;
    if (!this.hasCorrectAnswer && this.type !== 'quiz' && !this.correctAnswer) return false;

    const norm = s => String(s ?? '').trim().toLowerCase();
    const correctSet = this.getCorrectAnswersSet();

    // Quiz options
    if (this.type === 'quiz' && typeof answer === 'object') {
      if (answer.selectedIdx !== undefined) {
        const opt = this.quizOpts?.[answer.selectedIdx];
        return Boolean(opt?.isCorrect || (opt?.points && opt.points > 0));
      }
      if (Array.isArray(answer.selectedIdxs)) {
        return answer.selectedIdxs.length > 0 && answer.selectedIdxs.some(idx => {
          const opt = this.quizOpts?.[idx];
          return Boolean(opt?.isCorrect || (opt?.points && opt.points > 0));
        });
      }
    }

    // Ranking
    if (this.type === 'ranking') {
      if (!Array.isArray(answer) || !Array.isArray(this.correctAnswers) || !this.correctAnswers.length) return false;
      if (answer.length !== this.correctAnswers.length) return false;
      return answer.every((item, idx) => norm(item) === norm(this.correctAnswers[idx]));
    }

    // Matrix
    if (this.type === 'matrix') {
      const target = this.correctAnswers;
      if (!target || typeof target !== 'object' || Array.isArray(target)) return false;
      const rows = this.matrixRows || [];
      if (!rows.length) return false;
      return rows.every(r => {
        const expectedCol = target[r];
        if (!expectedCol) return false;
        const actualCol = typeof answer === 'object' ? (answer[r] ?? (answer.row === r ? answer.col : undefined)) : undefined;
        return norm(actualCol) === norm(expectedCol);
      });
    }

    // Number & Slider
    if (['number', 'slider'].includes(this.type)) {
      const numAns = parseFloat(answer);
      if (isNaN(numAns)) return false;
      if (Array.isArray(this.correctAnswers) && this.correctAnswers.length) {
        return this.correctAnswers.some(c => parseFloat(c) === numAns);
      }
      if (this.correctAnswer !== undefined && this.correctAnswer !== null) {
        return parseFloat(this.correctAnswer) === numAns;
      }
      return false;
    }

    // Array (e.g. checkbox)
    if (Array.isArray(answer)) {
      if (!answer.length) return false;
      return answer.every(v => correctSet.has(norm(v)));
    }

    // Single value string / number
    return correctSet.has(norm(answer));
  }

  /**
   * Validates if an answer satisfies question rules (required, min, max, regex).
   */
  validateAnswer(answer) {
    const isEmpty = answer === undefined || answer === null || answer === '' || (Array.isArray(answer) && answer.length === 0);
    if (this.required && isEmpty) {
      return { valid: false, error: 'Esta pregunta es obligatoria' };
    }
    if (isEmpty) {
      return { valid: true };
    }

    if (this.type === 'email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(String(answer).trim())) {
        return { valid: false, error: 'Formato de correo electrónico inválido' };
      }
    }

    if (['number', 'slider', 'scale', 'rating'].includes(this.type)) {
      const num = Number(answer);
      if (isNaN(num)) {
        return { valid: false, error: 'Debe ingresar un valor numérico válido' };
      }
      if (this.min !== null && num < this.min) {
        return { valid: false, error: `El valor no puede ser menor a ${this.min}` };
      }
      if (this.max !== null && num > this.max) {
        return { valid: false, error: `El valor no puede ser mayor a ${this.max}` };
      }
    }

    if (this.validationRegex) {
      try {
        const rx = new RegExp(this.validationRegex);
        if (!rx.test(String(answer))) {
          return { valid: false, error: 'El valor no cumple con el formato requerido' };
        }
      } catch {
        // Fallback on invalid regex
      }
    }

    return { valid: true };
  }

  /**
   * Formats answer value for display or export.
   */
  formatAnswer(answer) {
    if (answer === null || answer === undefined) return '';
    if (Array.isArray(answer)) {
      return answer.map(v => (v !== null && typeof v === 'object') ? (v.label || v.text || JSON.stringify(v)) : String(v ?? '')).join('; ');
    }
    if (typeof answer === 'object') {
      if (answer.selectedIdx !== undefined) {
        return this.quizOpts?.[answer.selectedIdx]?.label || String(answer.selectedIdx);
      }
      if (Array.isArray(answer.selectedIdxs)) {
        return answer.selectedIdxs.map(i => this.quizOpts?.[i]?.label || String(i)).join('; ');
      }
      if (answer.row !== undefined && answer.col !== undefined) {
        return `${answer.row}: ${answer.col}`;
      }
      return Object.entries(answer).map(([k, v]) => `${k}: ${v}`).join('; ');
    }
    return String(answer);
  }

  toJSON() {
    return {
      id: this.id,
      type: this.type,
      text: this.text,
      description: this.description,
      required: this.required,
      options: [...this.options],
      optionProfiles: [...(this.optionProfiles || [])],
      matrixRows: [...this.matrixRows],
      matrixCols: [...this.matrixCols],
      rankingItems: [...this.rankingItems],
      quizOpts: JSON.parse(JSON.stringify(this.quizOpts)),
      imageOpts: JSON.parse(JSON.stringify(this.imageOpts || [])),
      likertOpts: [...this.likertOpts],
      probOpts: [...this.probOpts],
      min: this.min,
      max: this.max,
      step: this.step,
      hasCorrectAnswer: this.hasCorrectAnswer,
      points: this.points,
      correctAnswers: this.correctAnswers,
      correctAnswer: this.correctAnswer,
      condition: this.condition ? { ...this.condition } : null,
      rules: this.rules ? JSON.parse(JSON.stringify(this.rules)) : null,
      placeholder: this.placeholder,
      validationRegex: this.validationRegex,
      mediaUrl: this.mediaUrl
    };
  }

  clone() {
    return new Question(this.toJSON());
  }
}
