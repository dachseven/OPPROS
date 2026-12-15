// ============================================================
// core/ConditionEngine.js — OPPROS Logic & Branching Engine
// Resilient, immutable evaluation for branching and skip logic.
// ============================================================

export class ConditionEngine {
  /**
   * Normalizes a string removing accents, trim, and to lower case.
   * Defensively handles null, undefined, numbers, etc.
   */
  static normalize(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }

  /**
   * Evaluates if a given raw answer matches an operator and target value.
   * Fully robust against corrupted data, type mismatches, and nested structures.
   */
  static checkRuleMatch(rawAnswer, operator, targetValue, sourceQ = null) {
    let isAnswered = false;
    let values = [];

    try {
      if (rawAnswer !== undefined && rawAnswer !== null && rawAnswer !== '') {
        if (Array.isArray(rawAnswer)) {
          if (rawAnswer.length > 0) {
            isAnswered = true;
            values = rawAnswer.map(v => {
              if (v === null || v === undefined) return '';
              return typeof v === 'object' ? (v.label || v.text || JSON.stringify(v)) : String(v);
            });
          }
        } else if (typeof rawAnswer === 'object') {
          // Quiz single choice
          if (rawAnswer.selectedIdx !== undefined) {
            isAnswered = true;
            const optLabel = sourceQ?.quizOpts?.[rawAnswer.selectedIdx]?.label;
            if (optLabel !== undefined) values.push(String(optLabel));
            values.push(String(rawAnswer.selectedIdx));
          }
          // Quiz multi choice
          else if (Array.isArray(rawAnswer.selectedIdxs)) {
            if (rawAnswer.selectedIdxs.length > 0) {
              isAnswered = true;
              rawAnswer.selectedIdxs.forEach(idx => {
                const optLabel = sourceQ?.quizOpts?.[idx]?.label;
                if (optLabel !== undefined) values.push(String(optLabel));
                values.push(String(idx));
              });
            }
          }
          // Matrix choice
          else if (rawAnswer.col !== undefined) {
            isAnswered = true;
            values.push(String(rawAnswer.col));
            if (rawAnswer.row !== undefined) values.push(`${rawAnswer.row}: ${rawAnswer.col}`);
          }
          // Multi-row map or generic object
          else {
            const entries = Object.entries(rawAnswer);
            if (entries.length > 0) {
              isAnswered = true;
              for (const [k, v] of entries) {
                if (v !== undefined && v !== null && v !== '') {
                  values.push(String(v));
                  values.push(`${k}: ${v}`);
                }
              }
            }
            const valStr = rawAnswer.label || rawAnswer.text || rawAnswer.value;
            if (valStr !== undefined && !values.includes(String(valStr))) {
              isAnswered = true;
              values.push(String(valStr));
            }
          }
        } else {
          isAnswered = true;
          values.push(String(rawAnswer));
        }
      }

      if (operator === 'answered') return isAnswered;
      if (operator === 'not_answered') return !isAnswered;

      if (!isAnswered) return false;

      const normTarget = this.normalize(targetValue);

      switch (operator) {
        case 'equals':
        case 'is':
          return values.some(v => this.normalize(v) === normTarget);

        case 'not_equals':
        case 'is_not':
          return values.every(v => this.normalize(v) !== normTarget);

        case 'contains':
        case 'includes':
          return values.some(v => this.normalize(v).includes(normTarget));

        case 'not_contains':
          return !values.some(v => this.normalize(v).includes(normTarget));

        case 'gt': {
          const numTarget = Number(targetValue);
          if (isNaN(numTarget)) return false;
          return values.some(v => !isNaN(Number(v)) && Number(v) > numTarget);
        }
        case 'gte': {
          const numTarget = Number(targetValue);
          if (isNaN(numTarget)) return false;
          return values.some(v => !isNaN(Number(v)) && Number(v) >= numTarget);
        }
        case 'lt': {
          const numTarget = Number(targetValue);
          if (isNaN(numTarget)) return false;
          return values.some(v => !isNaN(Number(v)) && Number(v) < numTarget);
        }
        case 'lte': {
          const numTarget = Number(targetValue);
          if (isNaN(numTarget)) return false;
          return values.some(v => !isNaN(Number(v)) && Number(v) <= numTarget);
        }
        default:
          return true;
      }
    } catch {
      // Defensive fallback: never crash execution on abnormal conditions
      return false;
    }
  }

  /**
   * Computes the Set of visible question IDs based on answers map.
   * Handles single conditions, multi-rule conjunctions (AND/OR), and dependency cascades.
   */
  static getVisibleQuestions(questions = [], answers = {}) {
    if (!Array.isArray(questions)) return new Set();
    const safeAnswers = answers && typeof answers === 'object' ? answers : {};
    const visible = new Set();

    const evalRule = (rule) => {
      if (!rule || typeof rule !== 'object') return true;
      const targetQId = rule.questionId;
      if (!targetQId) return true;

      // Dependency must be visible itself to activate dependents
      if (!visible.has(targetQId)) return false;

      const sourceQ = questions.find(q => q && q.id === targetQId);
      const answerVal = safeAnswers[targetQId];
      return this.checkRuleMatch(answerVal, rule.operator, rule.value, sourceQ);
    };

    for (const q of questions) {
      if (!q || typeof q !== 'object' || !q.id) continue;

      let isVisible = true;

      // 1. Single condition check
      if (q.condition && typeof q.condition === 'object' && q.condition.questionId) {
        isVisible = evalRule(q.condition);
      }

      // 2. Multi-rule conditions (AND / OR)
      if (isVisible && q.rules && typeof q.rules === 'object' && Array.isArray(q.rules.list) && q.rules.list.length > 0) {
        const conjunction = (q.rules.conjunction || 'AND').toUpperCase();
        if (conjunction === 'OR') {
          isVisible = q.rules.list.some(evalRule);
        } else {
          isVisible = q.rules.list.every(evalRule);
        }
      }

      if (isVisible) {
        visible.add(q.id);
      }
    }

    return visible;
  }
}
