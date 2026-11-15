// ============================================================
// core/SurveyResponse.js — OPPROS Survey Response Model
// Manages answer maps, scoring calculations, and response integrity.
// ============================================================

export class SurveyResponse {
  constructor(data = {}) {
    const d = data && typeof data === 'object' ? data : {};

    this.id = String(d.id || `r_${Date.now()}_${Math.floor(Math.random() * 10000)}`);
    this.surveyId = String(d.surveyId || '');
    this.userUid = d.userUid ? String(d.userUid) : null;
    this.answers = d.answers && typeof d.answers === 'object' ? { ...d.answers } : {};
    this.durationSeconds = !isNaN(Number(d.durationSeconds)) ? Math.max(0, Number(d.durationSeconds)) : 0;
    this.submittedAt = d.submittedAt ? new Date(d.submittedAt).toISOString() : new Date().toISOString();
    
    // Metadata (origin, device, scoring cache)
    this.meta = d.meta && typeof d.meta === 'object' ? { ...d.meta } : {};
    this.score = d.score !== undefined && !isNaN(Number(d.score)) ? Number(d.score) : null;
    this.maxScore = d.maxScore !== undefined && !isNaN(Number(d.maxScore)) ? Number(d.maxScore) : null;

    // Profiles Test evaluation results
    this.profileScores = d.profileScores && typeof d.profileScores === 'object' ? { ...d.profileScores } : null;
    this.resultProfile = d.resultProfile && typeof d.resultProfile === 'object' ? { ...d.resultProfile } : null;
  }

  getAnswer(questionId) {
    if (!questionId) return undefined;
    return this.answers[questionId];
  }

  setAnswer(questionId, value) {
    if (!questionId) return;
    this.answers[questionId] = value;
  }

  /**
   * Calculates score and accuracy against a Survey or questions array.
   */
  calculateScore(survey) {
    const questions = Array.isArray(survey?.questions) ? survey.questions : [];
    let totalScore = 0;
    let maxPossibleScore = 0;
    const details = {};

    for (const q of questions) {
      if (!q) continue;
      const isQuiz = q.hasCorrectAnswer || q.type === 'quiz' || Boolean(q.correctAnswer);
      if (!isQuiz) continue;

      const qPoints = !isNaN(Number(q.points)) && Number(q.points) > 0 ? Number(q.points) : 1;
      maxPossibleScore += qPoints;

      const ans = this.getAnswer(q.id);
      let isCorrect = false;

      if (typeof q.isAnswerCorrect === 'function') {
        isCorrect = q.isAnswerCorrect(ans);
      } else {
        // Fallback check
        const qObj = q;
        const norm = s => String(s ?? '').trim().toLowerCase();
        if (Array.isArray(qObj.correctAnswers)) {
          isCorrect = qObj.correctAnswers.some(c => norm(c) === norm(ans));
        } else if (qObj.correctAnswer) {
          isCorrect = norm(qObj.correctAnswer) === norm(ans);
        }
      }

      const earned = isCorrect ? qPoints : 0;
      totalScore += earned;

      details[q.id] = {
        questionId: q.id,
        isCorrect,
        pointsEarned: earned,
        maxPoints: qPoints,
        answer: ans
      };
    }

    const percentage = maxPossibleScore > 0 ? Math.round((totalScore / maxPossibleScore) * 100) : 100;
    this.score = totalScore;
    this.maxScore = maxPossibleScore;

    return {
      score: totalScore,
      maxScore: maxPossibleScore,
      percentage,
      isPassed: percentage >= (survey?.passingScore || 60),
      details
    };
  }

  /**
   * Checks whether all required and visible questions have been answered.
   */
  validateAgainstSurvey(survey) {
    const questions = Array.isArray(survey?.questions) ? survey.questions : [];
    const errors = [];

    // Evaluate visibility if ConditionEngine is available
    for (const q of questions) {
      if (!q) continue;
      if (q.required) {
        const val = this.getAnswer(q.id);
        const isEmpty = val === undefined || val === null || val === '' || (Array.isArray(val) && val.length === 0);
        if (isEmpty) {
          errors.push(`La pregunta "${q.text || q.id}" es obligatoria.`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Calculates outcome profiles and affinity breakdown for multi-profile tests (leadership, personality, characters).
   */
  calculateProfileResult(survey) {
    const questions = Array.isArray(survey?.questions) ? survey.questions : [];
    const profiles = Array.isArray(survey?.profileResults) ? survey.profileResults : [];
    const profileScores = {};
    profiles.forEach(p => {
      if (p && p.id) profileScores[p.id] = 0;
    });

    for (const q of questions) {
      if (!q) continue;
      const ans = this.getAnswer(q.id);
      if (ans === undefined || ans === null || ans === '') continue;

      if (q.type === 'quiz' && Array.isArray(q.quizOpts)) {
        const indices = Array.isArray(ans?.selectedIdxs)
          ? ans.selectedIdxs
          : (typeof ans?.selectedIdx === 'number' ? [ans.selectedIdx] : (typeof ans === 'number' ? [ans] : []));
        for (const idx of indices) {
          const opt = q.quizOpts[idx];
          if (opt && opt.profileId) {
            profileScores[opt.profileId] = (profileScores[opt.profileId] || 0) + (Number(opt.points) || 1);
          }
        }
      } else if (q.type === 'image_choice' && Array.isArray(q.imageOpts)) {
        const selectedArr = Array.isArray(ans) ? ans : [ans];
        selectedArr.forEach(item => {
          const opt = q.imageOpts.find((o, idx) => o.url === item || o.label === item || idx === item || String(idx) === String(item));
          if (opt && opt.profileId) {
            profileScores[opt.profileId] = (profileScores[opt.profileId] || 0) + (Number(opt.points) || 1);
          }
        });
      } else if (Array.isArray(q.options) && Array.isArray(q.optionProfiles)) {
        const selectedArr = Array.isArray(ans) ? ans : [ans];
        selectedArr.forEach(item => {
          const optIdx = q.options.findIndex((optStr, idx) => optStr === item || idx === item || String(idx) === String(item));
          if (optIdx !== -1) {
            const profId = q.optionProfiles[optIdx];
            if (profId) {
              profileScores[profId] = (profileScores[profId] || 0) + (Number(q.points) || 1);
            }
          }
        });
      }
    }

    let winnerId = null;
    let maxPts = -Infinity;
    let totalPts = 0;

    for (const [profId, pts] of Object.entries(profileScores)) {
      totalPts += pts;
      if (pts > maxPts) {
        maxPts = pts;
        winnerId = profId;
      }
    }

    const matchedProfile = profiles.find(p => p.id === winnerId) || profiles[0] || null;

    const affinities = {};
    for (const p of profiles) {
      if (!p || !p.id) continue;
      const pts = profileScores[p.id] || 0;
      affinities[p.id] = totalPts > 0 ? Math.round((pts / totalPts) * 100) : (profiles.length > 0 ? Math.round(100 / profiles.length) : 0);
    }

    this.profileScores = profileScores;
    this.resultProfile = matchedProfile;

    return {
      profileScores,
      resultProfile: matchedProfile,
      affinities,
      totalPoints: totalPts
    };
  }

  toJSON() {
    return {
      id: this.id,
      surveyId: this.surveyId,
      userUid: this.userUid,
      answers: { ...this.answers },
      durationSeconds: this.durationSeconds,
      submittedAt: this.submittedAt,
      meta: { ...this.meta },
      score: this.score,
      maxScore: this.maxScore,
      profileScores: this.profileScores ? { ...this.profileScores } : null,
      resultProfile: this.resultProfile ? { ...this.resultProfile } : null
    };
  }

  clone() {
    return new SurveyResponse(this.toJSON());
  }
}
