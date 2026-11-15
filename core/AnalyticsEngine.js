// ============================================================
// core/AnalyticsEngine.js — OPPROS Survey Analytics Engine
// Computes NPS, CSAT, Drop-off, Question Accuracy, and Exports safely.
// ============================================================

import { Question } from './Question.js';

export class AnalyticsEngine {
  /**
   * Computes comprehensive analytics report for a survey and responses.
   * Completely defensive against null, empty datasets, or missing survey fields.
   */
  static computeSurveyAnalytics(survey = {}, responses = [], feedbackList = []) {
    const s = survey && typeof survey === 'object' ? survey : {};
    const qs = Array.isArray(s.questions) ? s.questions : [];
    const resps = Array.isArray(responses) ? responses : [];
    const fbs = Array.isArray(feedbackList) ? feedbackList : [];
    const total = resps.length;

    // 1. Durations
    const validDurations = resps
      .map(r => Number(r?.durationSeconds))
      .filter(d => !isNaN(d) && d > 0);

    let avgDurationSec = 0;
    let avgDurationStr = '—';
    if (validDurations.length > 0) {
      avgDurationSec = Math.round(validDurations.reduce((a, b) => a + b, 0) / validDurations.length);
      if (avgDurationSec < 60) {
        avgDurationStr = `${avgDurationSec}s`;
      } else {
        const mins = Math.floor(avgDurationSec / 60);
        const secs = avgDurationSec % 60;
        avgDurationStr = secs > 0 ? `${mins}m ${secs}s` : `${mins} min`;
      }
    }

    // 2. Drop-off calculation
    let dropOffRateStr = '0%';
    if (s.views && Number(s.views) > total) {
      const rate = Math.round(((Number(s.views) - total) / Number(s.views)) * 100);
      dropOffRateStr = `${rate}%`;
    } else if (total > 0 && qs.length > 0) {
      const totalExpected = total * qs.length;
      let answered = 0;
      resps.forEach(r => {
        const ansObj = r?.answers || {};
        qs.forEach(q => {
          if (!q) return;
          const a = ansObj[q.id];
          if (a !== undefined && a !== null && a !== '' && (!Array.isArray(a) || a.length > 0)) {
            answered++;
          }
        });
      });
      if (totalExpected > 0) {
        const dropRate = Math.max(0, Math.round(((totalExpected - answered) / totalExpected) * 100));
        dropOffRateStr = `${dropRate}%`;
      }
    }

    // 3. Quiz Score Average
    let avgQuizScore = null;
    if (s.isQuiz) {
      const scores = resps.map(r => r?.quizScore ?? r?.score).filter(val => typeof val === 'number' && !isNaN(val));
      if (scores.length) {
        const sum = scores.reduce((a, b) => a + b, 0);
        avgQuizScore = (sum / scores.length).toFixed(1);
      } else {
        avgQuizScore = '0';
      }
    }

    // 3b. Profiles Analytics Breakdown (Leadership, Personality, Characters)
    let profileAnalytics = null;
    if (s.isProfileTest && Array.isArray(s.profileResults) && s.profileResults.length > 0) {
      const counts = {};
      const scoreSums = {};
      s.profileResults.forEach(p => {
        if (p?.id) {
          counts[p.id] = 0;
          scoreSums[p.id] = 0;
        }
      });

      let totalAssigned = 0;
      resps.forEach(r => {
        const profId = r?.resultProfile?.id;
        if (profId && counts[profId] !== undefined) {
          counts[profId]++;
          totalAssigned++;
        }
        if (r?.profileScores) {
          for (const [pid, pts] of Object.entries(r.profileScores)) {
            if (scoreSums[pid] !== undefined && typeof pts === 'number') {
              scoreSums[pid] += pts;
            }
          }
        }
      });

      const breakdown = s.profileResults.map(p => {
        const count = counts[p.id] || 0;
        const pct = totalAssigned > 0 ? Math.round((count / totalAssigned) * 100) : 0;
        const avgScore = total > 0 ? Number(((scoreSums[p.id] || 0) / total).toFixed(1)) : 0;
        return {
          id: p.id,
          title: p.title || p.id,
          description: p.description || '',
          color: p.color || '#4F46E5',
          imageUrl: p.imageUrl || '',
          count,
          percentage: pct,
          avgScore
        };
      });

      let predominant = null;
      if (breakdown.length) {
        predominant = [...breakdown].sort((a, b) => b.count - a.count)[0];
      }

      profileAnalytics = {
        totalEvaluated: totalAssigned,
        predominantProfile: predominant,
        breakdown
      };
    }

    // 4. Peak Hours
    const peakHours = this.calculatePeakHours(resps);

    // 5. Acquisition
    const acquisition = this.calculateAcquisition(resps);

    // 6. NPS (Net Promoter Score)
    const npsData = this.calculateNPS(s, resps);

    // 7. Questions Analytics Breakdown
    const questionsAnalytics = qs.map((q, idx) => {
      if (!q) return { id: `q_${idx}`, index: idx + 1, text: '', totalAnswers: 0, responseRate: 0 };
      const answers = resps
        .map(r => r?.answers?.[q.id])
        .filter(a => a !== undefined && a !== null && a !== '');
      const totalAns = answers.length;
      const responseRate = total > 0 ? Math.round((totalAns / total) * 100) : 0;

      const qEntity = q instanceof Question ? q : new Question(q);
      const correctSet = qEntity.getCorrectAnswersSet();
      const hasCorrect = correctSet.size > 0 || (qEntity.type === 'matrix' && qEntity.hasCorrectAnswer) || (qEntity.type === 'ranking' && qEntity.hasCorrectAnswer);
      let correctCount = 0;
      if (hasCorrect && totalAns > 0) {
        correctCount = answers.filter(ans => qEntity.isAnswerCorrect(ans)).length;
      }
      const accuracyPct = totalAns > 0 ? Math.round((correctCount / totalAns) * 100) : 0;

      return {
        id: q.id,
        index: idx + 1,
        text: q.text || `Pregunta ${idx + 1}`,
        type: q.type || 'text',
        totalAnswers: totalAns,
        responseRate,
        hasCorrectAnswer: hasCorrect,
        correctCount,
        accuracyPct,
        answers
      };
    });

    return {
      surveyId: s.id || '',
      surveyTitle: s.title || '',
      totalResponses: total,
      totalViews: s.views || total,
      avgDurationSec,
      avgDurationStr,
      dropOffRateStr,
      avgQuizScore,
      profileAnalytics,
      peakHours,
      acquisition,
      npsData,
      questionsAnalytics,
      feedbackCount: fbs.length
    };
  }

  /**
   * Calculates peak hours distribution.
   */
  static calculatePeakHours(responses = []) {
    const total = responses.length;
    const totalSafe = total || 1;
    let manana = 0, tarde = 0, noche = 0, madrugada = 0;

    responses.forEach(r => {
      const ts = r?.submittedAt || r?.timestamp;
      if (!ts) return;
      try {
        const h = new Date(ts).getHours();
        if (h >= 6 && h < 12) manana++;
        else if (h >= 12 && h < 18) tarde++;
        else if (h >= 18 && h < 24) noche++;
        else madrugada++;
      } catch {
        // Safe skip on corrupt dates
      }
    });

    return {
      manana: { count: manana, pct: Math.round((manana / totalSafe) * 100) },
      tarde: { count: tarde, pct: Math.round((tarde / totalSafe) * 100) },
      noche: { count: noche, pct: Math.round((noche / totalSafe) * 100) },
      madrugada: { count: madrugada, pct: Math.round((madrugada / totalSafe) * 100) }
    };
  }

  /**
   * Calculates acquisition sources.
   */
  static calculateAcquisition(responses = []) {
    const total = responses.length;
    const totalSafe = total || 1;
    let appCount = 0, embedCount = 0, popupCount = 0;
    const channelMap = {};

    responses.forEach(r => {
      if (!r) return;
      const platform = r.platform || (r.origin === 'popup' || r.origin === 'embed' ? r.origin : 'app');
      let channel = r.channel || r.source || (platform === 'embed' ? 'embed' : platform === 'popup' ? 'popup' : 'direct');
      if (channel === 'fb') channel = 'facebook';
      if (channel === 'twitter') channel = 'x';
      if (channel === 'link' || !channel) channel = 'direct';

      if (platform === 'embed') embedCount++;
      else if (platform === 'popup') popupCount++;
      else appCount++;

      channelMap[channel] = (channelMap[channel] || 0) + 1;
    });

    return {
      platforms: {
        app: { count: appCount, pct: Math.round((appCount / totalSafe) * 100) },
        embed: { count: embedCount, pct: Math.round((embedCount / totalSafe) * 100) },
        popup: { count: popupCount, pct: Math.round((popupCount / totalSafe) * 100) }
      },
      channels: Object.entries(channelMap).map(([ch, cnt]) => ({
        channel: ch,
        count: cnt,
        pct: Math.round((cnt / totalSafe) * 100)
      })).sort((a, b) => b.count - a.count)
    };
  }

  /**
   * Computes NPS breakdown.
   */
  static calculateNPS(survey = {}, responses = []) {
    const qs = Array.isArray(survey?.questions) ? survey.questions : [];
    const npsQ = qs.find(q => q && (q.type === 'nps' || q.type === 'scale'));
    if (!npsQ || !responses.length) return null;

    const answers = responses
      .map(r => Number(r?.answers?.[npsQ.id]))
      .filter(v => !isNaN(v));

    if (!answers.length) return null;

    let promoters = 0, passives = 0, detractors = 0;
    answers.forEach(v => {
      if (v >= 9) promoters++;
      else if (v >= 7) passives++;
      else detractors++;
    });

    const t = answers.length;
    const pctProm = Math.round((promoters / t) * 100);
    const pctPass = Math.round((passives / t) * 100);
    const pctDet = Math.round((detractors / t) * 100);

    return {
      score: pctProm - pctDet,
      total: t,
      promoters: { count: promoters, pct: pctProm },
      passives: { count: passives, pct: pctPass },
      detractors: { count: detractors, pct: pctDet }
    };
  }
}
