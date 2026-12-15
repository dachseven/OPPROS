// ============================================================
// core/ESDLParserEngine.js — OPPROS ESDL DSL Compiler & Serializer
// Object-oriented interface for compiling and serializing surveys in ESDL format.
// ============================================================

import { parseSurveyText, serializeSurvey } from '../js/parser.js';
import { Survey } from './Survey.js';

export class ESDLParserEngine {
  /**
   * Parses ESDL text into a strongly typed Survey domain entity.
   * Tolerant against invalid syntax, missing blocks, and malformed inputs.
   */
  static parse(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return {
        survey: new Survey({ title: 'Encuesta Vacía', questions: [] }),
        errors: [{ line: 0, msg: 'Texto ESDL vacío o no provisto.' }]
      };
    }

    try {
      const parsedResult = parseSurveyText(rawText);
      const surveyData = parsedResult?.survey || parsedResult || {};
      const surveyEntity = new Survey(surveyData);
      return {
        survey: surveyEntity,
        rawObj: surveyData,
        errors: parsedResult?.errors || []
      };
    } catch (err) {
      return {
        survey: new Survey({ title: 'Error de Parseo', questions: [] }),
        errors: [{ line: 0, msg: `Error de compilación ESDL: ${err.message}` }]
      };
    }
  }

  /**
   * Serializes a Survey instance or plain object into clean ESDL syntax.
   */
  static serialize(survey) {
    if (!survey || typeof survey !== 'object') {
      return '# Encuesta sin contenido\n';
    }
    const plainObj = typeof survey.toJSON === 'function' ? survey.toJSON() : survey;
    try {
      return serializeSurvey(plainObj);
    } catch {
      return `# ${plainObj.title || 'Encuesta'}\n\n`;
    }
  }

  /**
   * String sanitization helper against script tags and oversized strings.
   */
  static sanitizeStr(raw, maxLen = 500) {
    if (!raw) return '';
    return String(raw)
      .slice(0, maxLen)
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<[^>]+>/g, '')
      .trim();
  }

  /**
   * Validates and normalizes safe web URLs.
   */
  static sanitizeUrl(raw) {
    if (!raw) return '';
    const trimmed = String(raw).trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return '';
  }

  /**
   * Validates hex colors.
   */
  static sanitizeColor(raw) {
    if (!raw) return '';
    const trimmed = String(raw).trim();
    if (/^#(?:[0-9a-fA-F]{3}){1,2}$/.test(trimmed)) return trimmed;
    return '';
  }
}
