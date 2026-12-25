import { stage1Clean } from './stage1_cleaning.js';
import { stage2FuzzyMenu, stage2FuzzyAllergy, mentionsNoFood } from './stage2_fuzzy.js';
import { stage3LLMMenu, stage3LLMAllergy } from './stage3_llm.js';
import { stage4MenuDecision, stage4AllergyDecision } from './stage4_threshold.js';
import { createTrace, logStage, saveTrace } from './trace.js';

/**
 * Pipeline Normalisasi Lengkap — Domain Request Menu
 * 
 * Alur: Stage1 (Cleaning) → Stage2 (Fuzzy) → Stage3 (LLM jika perlu) → Stage4 (Threshold)
 * 
 * @param {string} rawInput - input mentah dari siswa
 * @returns {Promise<{
 *   accepted: boolean,
 *   normalized: string|null,
 *   menuId: number|null,
 *   kategori: string|null,
 *   confidence: number,
 *   source: string,
 *   stage: number,
 *   reason: string,
 *   cleanedInput: string
 * }>}
 */
const normalizeMenuRequest = async (rawInput) => {
    const trace = createTrace('menu', rawInput);

    const finalizeTrace = (result, status) => {
        saveTrace(trace, status, result.normalized ?? result.reason);
        return result;
    };

    // STAGE 1: Rule-Based Cleaning
    const stage1StartedAt = Date.now();
    const stage1Result = stage1Clean(rawInput);
    logStage(trace, 1, 'stage1_cleaning', {
        input: rawInput,
        output: stage1Result,
        decision: stage1Result.isRejected ? 'REJECTED' : 'CONTINUE',
        startedAt: stage1StartedAt
    });

    // Jika Stage 1 reject (profanity atau terlalu pendek)
    if (stage1Result.isRejected) {
        logStage(trace, 2, 'stage2_fuzzy_menu', { skipped: true, reason: 'stage1_rejected' });
        logStage(trace, 3, 'stage3_llm_menu', { skipped: true, reason: 'stage1_rejected' });
        logStage(trace, 4, 'stage4_menu_decision', { skipped: true, reason: 'stage1_rejected' });

        return finalizeTrace({
            accepted: false,
            normalized: null,
            menuId: null,
            kategori: null,
            confidence: 0,
            source: 'stage1',
            stage: 1,
            reason: stage1Result.isProfanity ? 'REJECTED_PROFANITY' : 'REJECTED_TOO_SHORT',
            cleanedInput: stage1Result.cleaned
        }, 'REJECTED');
    }

    // STAGE 2: Fuzzy Matching
    const stage2StartedAt = Date.now();
    const stage2Result = stage2FuzzyMenu(stage1Result.cleaned);
    logStage(trace, 2, 'stage2_fuzzy_menu', {
        input: stage1Result.cleaned,
        output: stage2Result,
        startedAt: stage2StartedAt
    });

    const stage2DecisionStartedAt = Date.now();
    const stage2Decision = stage4MenuDecision(stage2Result, 'fuzzy');
    logStage(trace, 4, 'stage4_menu_decision', {
        input: stage2Result,
        output: stage2Decision,
        source: 'fuzzy',
        startedAt: stage2DecisionStartedAt
    });

    // Jika Stage 2 berhasil melewati threshold
    if (stage2Decision.accepted) {
        logStage(trace, 3, 'stage3_llm_menu', { skipped: true, reason: 'stage2_accepted' });

        return finalizeTrace({
            accepted: true,
            normalized: stage2Decision.result.nama,
            menuId: stage2Decision.result.id,
            kategori: stage2Decision.result.kategori,
            confidence: stage2Decision.confidence,
            source: 'fuzzy',
            stage: 2,
            reason: 'ACCEPTED',
            cleanedInput: stage1Result.cleaned
        }, 'ACCEPTED');
    }

    // STAGE 3: LLM Classification (hanya jika Stage 2 tidak cukup)
    const stage3StartedAt = Date.now();
    const stage3Result = await stage3LLMMenu(stage1Result.cleaned);
    logStage(trace, 3, 'stage3_llm_menu', {
        input: stage1Result.cleaned,
        output: stage3Result,
        startedAt: stage3StartedAt
    });

    const stage3DecisionStartedAt = Date.now();
    const stage3Decision = stage4MenuDecision(stage3Result, 'llm');
    logStage(trace, 4, 'stage4_menu_decision', {
        input: stage3Result,
        output: stage3Decision,
        source: 'llm',
        startedAt: stage3DecisionStartedAt
    });

    // Jika Stage 3 berhasil melewati threshold
    if (stage3Decision.accepted) {
        return finalizeTrace({
            accepted: true,
            normalized: stage3Decision.result.nama,
            menuId: stage3Decision.result.id,
            kategori: stage3Decision.result.kategori,
            confidence: stage3Decision.confidence,
            source: 'llm',
            stage: 3,
            reason: 'ACCEPTED',
            cleanedInput: stage1Result.cleaned
        }, 'ACCEPTED');
    }

    // STAGE 4: Semua stage gagal — REJECTED
    return finalizeTrace({
        accepted: false,
        normalized: null,
        menuId: null,
        kategori: null,
        confidence: stage3Decision.confidence,
        source: 'llm',
        stage: 4,
        reason: stage3Result.apiError ? 'API_ERROR' : 'REJECTED_UNRECOGNIZED',
        cleanedInput: stage1Result.cleaned
    }, 'REJECTED');
};

/**
 * Pipeline Normalisasi Lengkap — Domain Alergi
 * 
 * @param {string} rawInput - input mentah dari siswa
 * @returns {Promise<{
 *   accepted: boolean,
 *   normalized: string|null,
 *   categories: string[],
 *   confidence: number,
 *   source: string,
 *   stage: number,
 *   reason: string,
 *   cleanedInput: string
 * }>}
 */
const normalizeAllergy = async (rawInput) => {
    const trace = createTrace('allergy', rawInput);

    const finalizeTrace = (result, status) => {
        saveTrace(trace, status, result.normalized ?? result.reason);
        return result;
    };

    // STAGE 1: Rule-Based Cleaning
    const stage1StartedAt = Date.now();
    const stage1Result = stage1Clean(rawInput, { allowedWords: ['babi'] });
    logStage(trace, 1, 'stage1_cleaning', {
        input: rawInput,
        output: stage1Result,
        decision: stage1Result.isRejected ? 'REJECTED' : 'CONTINUE',
        startedAt: stage1StartedAt
    });

    // Jika Stage 1 reject
    if (stage1Result.isRejected) {
        logStage(trace, 2, 'stage2_fuzzy_allergy', { skipped: true, reason: 'stage1_rejected' });
        logStage(trace, 3, 'stage3_llm_allergy', { skipped: true, reason: 'stage1_rejected' });
        logStage(trace, 4, 'stage4_allergy_decision', { skipped: true, reason: 'stage1_rejected' });

        return finalizeTrace({
            accepted: false,
            normalized: null,
            categories: [],
            confidence: 0,
            source: 'stage1',
            stage: 1,
            reason: stage1Result.isProfanity ? 'REJECTED_PROFANITY' : 'REJECTED_TOO_SHORT',
            cleanedInput: stage1Result.cleaned
        }, 'REJECTED');
    }

    // Tidak menyebut makanan apa pun ("ga tahu", "tidak ada"), tidak perlu diteruskan ke LLM
    if (mentionsNoFood(stage1Result.cleaned)) {
        return finalizeTrace({
            accepted: false,
            normalized: null,
            categories: [],
            confidence: 0,
            source: 'stage1',
            stage: 1,
            reason: 'REJECTED_NO_FOOD',
            cleanedInput: stage1Result.cleaned
        }, 'REJECTED');
    }

    // STAGE 2: Fuzzy Matching
    const stage2StartedAt = Date.now();
    const stage2Result = stage2FuzzyAllergy(stage1Result.cleaned);
    logStage(trace, 2, 'stage2_fuzzy_allergy', {
        input: stage1Result.cleaned,
        output: stage2Result,
        startedAt: stage2StartedAt
    });

    const stage2DecisionStartedAt = Date.now();
    const stage2Decision = stage4AllergyDecision(stage2Result, 'fuzzy');
    logStage(trace, 4, 'stage4_allergy_decision', {
        input: stage2Result,
        output: stage2Decision,
        source: 'fuzzy',
        startedAt: stage2DecisionStartedAt
    });

    // Jika Stage 2 berhasil
    if (stage2Decision.accepted) {
        logStage(trace, 3, 'stage3_llm_allergy', { skipped: true, reason: 'stage2_accepted' });

        return finalizeTrace({
            accepted: true,
            normalized: stage2Decision.result,
            categories: stage2Result.categories,
            confidence: stage2Decision.confidence,
            source: 'fuzzy',
            stage: 2,
            reason: 'ACCEPTED',
            cleanedInput: stage1Result.cleaned
        }, 'ACCEPTED');
    }

    // STAGE 3: LLM Classification
    const stage3StartedAt = Date.now();
    const stage3Result = await stage3LLMAllergy(stage1Result.cleaned);
    logStage(trace, 3, 'stage3_llm_allergy', {
        input: stage1Result.cleaned,
        output: stage3Result,
        startedAt: stage3StartedAt
    });

    const stage3DecisionStartedAt = Date.now();
    const stage3Decision = stage4AllergyDecision(stage3Result, 'llm');
    logStage(trace, 4, 'stage4_allergy_decision', {
        input: stage3Result,
        output: stage3Decision,
        source: 'llm',
        startedAt: stage3DecisionStartedAt
    });

    // Jika Stage 3 berhasil
    if (stage3Decision.accepted) {
        return finalizeTrace({
            accepted: true,
            normalized: stage3Decision.result,
            categories: [stage3Decision.result],
            confidence: stage3Decision.confidence,
            source: 'llm',
            stage: 3,
            reason: 'ACCEPTED',
            cleanedInput: stage1Result.cleaned
        }, 'ACCEPTED');
    }

    // Semua stage gagal
    return finalizeTrace({
        accepted: false,
        normalized: null,
        categories: [],
        confidence: stage3Decision.confidence,
        source: 'llm',
        stage: 4,
        reason: stage3Result.apiError ? 'API_ERROR' : 'REJECTED_UNRECOGNIZED',
        cleanedInput: stage1Result.cleaned
    }, 'REJECTED');
};

export { normalizeMenuRequest, normalizeAllergy };
