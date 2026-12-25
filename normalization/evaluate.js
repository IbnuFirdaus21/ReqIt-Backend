import { normalizeMenuRequest, normalizeAllergy } from './pipeline.js';
import { createRequire } from 'module';
import fs from 'fs';

const require = createRequire(import.meta.url);

const datasetMenu = require('./data/dataset_menu.json');
const datasetAlergi = require('./data/dataset_alergi.json');

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const evaluate = (predictions) => {
    let TP = 0, FP = 0, FN = 0, TN = 0;
    const perCategory = {};

    predictions.forEach(({ expected, predicted, kategori_uji }) => {
        const exp = expected?.toLowerCase() || null;
        const pred = predicted?.toLowerCase() || null;

        let outcome; // 'TP' | 'FP' | 'FN' | 'TN'
        if (exp === null && pred === null) { TN++; outcome = 'TN'; }
        else if (exp === null && pred !== null) { FP++; outcome = 'FP'; }
        else if (exp !== null && pred === null) { FN++; outcome = 'FN'; }
        else if (exp === pred) { TP++; outcome = 'TP'; }
        else { FP++; FN++; outcome = 'FP+FN'; }

        // Breakdown per kategori_uji (typo_ringan, singkatan, substitusi_karakter, dll)
        const cat = kategori_uji || 'UNKNOWN';
        if (!perCategory[cat]) {
            perCategory[cat] = { TP: 0, FP: 0, FN: 0, TN: 0, total: 0, correct: 0 };
        }
        perCategory[cat].total++;
        if (outcome === 'TP') { perCategory[cat].TP++; perCategory[cat].correct++; }
        else if (outcome === 'FP') { perCategory[cat].FP++; }
        else if (outcome === 'FN') { perCategory[cat].FN++; }
        else if (outcome === 'TN') { perCategory[cat].TN++; perCategory[cat].correct++; }
        else { perCategory[cat].FP++; perCategory[cat].FN++; } // salah klasifikasi (FP+FN sekaligus)
    });

    const total = TP + FP + FN + TN;
    const accuracy = ((TP + TN) / total * 100).toFixed(2);
    const precision = TP + FP > 0 ? (TP / (TP + FP) * 100).toFixed(2) : '0.00';
    const recall = TP + FN > 0 ? (TP / (TP + FN) * 100).toFixed(2) : '0.00';
    const f1 = precision > 0 && recall > 0
        ? (2 * precision * recall / (parseFloat(precision) + parseFloat(recall))).toFixed(2)
        : '0.00';

    // Hitung akurasi per kategori juga (lebih sederhana & langsung terbaca untuk Tabel 3.4/3.5)
    Object.keys(perCategory).forEach(cat => {
        const c = perCategory[cat];
        c.accuracy = c.total > 0 ? ((c.correct / c.total) * 100).toFixed(2) : '0.00';
    });

    return { accuracy, precision, recall, f1, TP, FP, FN, TN, perCategory };
};

const printCategoryTable = (metrics, label) => {
    console.log(`\n--- Breakdown Per Kategori Uji — ${label} ---`);
    console.log(
        'Kategori'.padEnd(22) +
        'Total'.padEnd(8) +
        'Benar'.padEnd(8) +
        'Akurasi'.padEnd(10) +
        'TP'.padEnd(5) +
        'FP'.padEnd(5) +
        'FN'.padEnd(5) +
        'TN'.padEnd(5)
    );
    console.log('-'.repeat(70));
    Object.entries(metrics.perCategory)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .forEach(([cat, c]) => {
            console.log(
                cat.padEnd(22) +
                String(c.total).padEnd(8) +
                String(c.correct).padEnd(8) +
                `${c.accuracy}%`.padEnd(10) +
                String(c.TP).padEnd(5) +
                String(c.FP).padEnd(5) +
                String(c.FN).padEnd(5) +
                String(c.TN).padEnd(5)
            );
        });
};

const runEvaluation = async () => {
    console.log('========================================');
    console.log('  EVALUASI PIPELINE — DOMAIN MENU');
    console.log('========================================\n');

    const menuPredictions = [];
    let menuCount = 0;
    let menuApiErrorCount = 0;

    for (const item of datasetMenu) {
        menuCount++;
        process.stdout.write(`\r  Memproses ${menuCount}/${datasetMenu.length}: "${item.input}"...`);

        const result = await normalizeMenuRequest(item.input);
        const predicted = result.accepted ? result.normalized : null;
        const expected = item.expected_nama || null;

        // Deteksi apakah hasil ini terkontaminasi kegagalan API (bukan keterbatasan genuine sistem)
        const apiFailed = result.reason === 'API_ERROR' || result.errorMessage?.includes('API key not valid');
        if (apiFailed) menuApiErrorCount++;

        menuPredictions.push({
            input: item.input,
            expected,
            predicted,
            stage: result.stage,
            source: result.source,
            confidence: result.confidence,
            reason: result.reason,
            kategori_uji: item.kategori_uji,
            apiFailed
        });

        await sleep(3000);
    }

    console.log('\n\n--- Hasil Per Test Case ---');
    menuPredictions.forEach(p => {
        const status = p.expected === p.predicted ? '✅' : '❌';
        const flag = p.apiFailed ? ' ⚠️ API_ERROR' : '';
        console.log(`${status} [${p.kategori_uji}] "${p.input}"${flag}`);
        console.log(`   Expected : ${p.expected || 'NULL'}`);
        console.log(`   Predicted: ${p.predicted || 'NULL'} (Stage ${p.stage}, conf: ${p.confidence})`);
    });

    if (menuApiErrorCount > 0) {
        console.log(`\n⚠️  PERINGATAN: ${menuApiErrorCount} test case domain Menu gagal karena error API (bukan keterbatasan sistem genuine).`);
        console.log('    Hasil evaluasi ini TIDAK merepresentasikan performa pipeline yang sebenarnya.');
        console.log('    Perbaiki GEMINI_API_KEY lalu jalankan ulang sebelum memakai angka ini di laporan.\n');
    }

    const menuMetrics = evaluate(menuPredictions);
    console.log('\n--- Metrik Evaluasi Domain Menu (Total) ---');
    console.log(`  Accuracy : ${menuMetrics.accuracy}%`);
    console.log(`  Precision: ${menuMetrics.precision}%`);
    console.log(`  Recall   : ${menuMetrics.recall}%`);
    console.log(`  F1-Score : ${menuMetrics.f1}%`);
    console.log(`  TP: ${menuMetrics.TP} | FP: ${menuMetrics.FP} | FN: ${menuMetrics.FN} | TN: ${menuMetrics.TN}`);

    printCategoryTable(menuMetrics, 'Domain Menu');

    console.log('\n\n========================================');
    console.log('  EVALUASI PIPELINE — DOMAIN ALERGI');
    console.log('========================================\n');

    const alergiPredictions = [];
    let alergiCount = 0;
    let alergiApiErrorCount = 0;

    for (const item of datasetAlergi) {
        alergiCount++;
        process.stdout.write(`\r  Memproses ${alergiCount}/${datasetAlergi.length}: "${item.input}"...`);

        const result = await normalizeAllergy(item.input);
        const predicted = result.accepted ? result.normalized : null;
        const expected = item.expected || null;

        const apiFailed = result.reason === 'API_ERROR' || result.errorMessage?.includes('API key not valid');
        if (apiFailed) alergiApiErrorCount++;

        alergiPredictions.push({
            input: item.input,
            expected,
            predicted,
            stage: result.stage,
            source: result.source,
            confidence: result.confidence,
            reason: result.reason,
            kategori_uji: item.kategori_uji,
            apiFailed
        });

        await sleep(3000);
    }

    console.log('\n\n--- Hasil Per Test Case ---');
    alergiPredictions.forEach(p => {
        const status = p.expected === p.predicted ? '✅' : '❌';
        const flag = p.apiFailed ? ' ⚠️ API_ERROR' : '';
        console.log(`${status} [${p.kategori_uji}] "${p.input}"${flag}`);
        console.log(`   Expected : ${p.expected || 'NULL'}`);
        console.log(`   Predicted: ${p.predicted || 'NULL'} (Stage ${p.stage}, conf: ${p.confidence})`);
    });

    if (alergiApiErrorCount > 0) {
        console.log(`\n⚠️  PERINGATAN: ${alergiApiErrorCount} test case domain Alergi gagal karena error API (bukan keterbatasan sistem genuine).`);
        console.log('    Hasil evaluasi ini TIDAK merepresentasikan performa pipeline yang sebenarnya.');
        console.log('    Perbaiki GEMINI_API_KEY lalu jalankan ulang sebelum memakai angka ini di laporan.\n');
    }

    const alergiMetrics = evaluate(alergiPredictions);
    console.log('\n--- Metrik Evaluasi Domain Alergi (Total) ---');
    console.log(`  Accuracy : ${alergiMetrics.accuracy}%`);
    console.log(`  Precision: ${alergiMetrics.precision}%`);
    console.log(`  Recall   : ${alergiMetrics.recall}%`);
    console.log(`  F1-Score : ${alergiMetrics.f1}%`);
    console.log(`  TP: ${alergiMetrics.TP} | FP: ${alergiMetrics.FP} | FN: ${alergiMetrics.FN} | TN: ${alergiMetrics.TN}`);

    printCategoryTable(alergiMetrics, 'Domain Alergi');

    console.log('\n========================================');
    console.log('  EVALUASI SELESAI');
    console.log('========================================');

    // Simpan hasil lengkap ke file JSON supaya mudah dipetakan ke Tabel 3.4/3.5
    // tanpa perlu copy-paste manual dari terminal.
    const output = {
        generated_at: new Date().toISOString(),
        menu: {
            metrics: menuMetrics,
            api_error_count: menuApiErrorCount,
            predictions: menuPredictions
        },
        alergi: {
            metrics: alergiMetrics,
            api_error_count: alergiApiErrorCount,
            predictions: alergiPredictions
        }
    };
    fs.writeFileSync('./evaluation_results.json', JSON.stringify(output, null, 2));
    console.log('\n📄 Hasil lengkap disimpan ke normalization/evaluation_results.json');

    if (menuApiErrorCount > 0 || alergiApiErrorCount > 0) {
        console.log('\n🚫 CATATAN PENTING: Ada test case yang gagal karena error API di run ini.');
        console.log('   Sebaiknya jalankan ulang evaluate.js setelah API key diperbaiki');
        console.log('   sebelum angka-angka ini dipakai untuk Bagian 3 Penulisan Ilmiah.');
    }
};

process.env.LLM_RATE_LIMIT_WAIT_MS ??= '30000';
runEvaluation();