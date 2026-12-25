import JaroWinklerDistance from 'natural/lib/natural/distance/jaro-winkler_distance.js';
import { STANDARD_MENU_CATEGORIES } from './constants.js';

// Threshold minimum similarity untuk diterima di Stage 2
const FUZZY_THRESHOLD_MENU = 0.85;
const FUZZY_THRESHOLD_ALLERGY = 0.85;

const round = (score) => parseFloat(score.toFixed(4));

const MENU_WORDS = STANDARD_MENU_CATEGORIES.map(menu => ({
    menu,
    name: menu.nama.toLowerCase(),
    words: menu.nama.toLowerCase().split(/[\s-]+/)
}));

// Skor kemiripan satu kata. Potongan awal kata ("gor" untuk "goreng") dianggap cocok.
const wordScore = (inputWord, menuWord) => {
    const score = JaroWinklerDistance(inputWord, menuWord);
    if (inputWord.length >= 3 && menuWord.startsWith(inputWord)) {
        return Math.max(score, 0.9);
    }
    return score;
};

const bestWordScore = (word, others, scoreFn) =>
    Math.max(...others.map(other => scoreFn(word, other)));

/**
 * Tahap 2: Fuzzy String Matching berbasis Jaro-Winkler
 * Domain: Request Menu
 *
 * Skor Jaro-Winkler seluruh kalimat memberi bobot besar pada awalan, sehingga
 * "nasi rendang" tampak mirip "Nasi Goreng". Karena itu kandidat juga harus
 * lolos pencocokan per kata:
 * - semua kata menu ada di input ("ceker ayam goreng" -> Ayam Goreng), atau
 * - semua kata input ada di tepat satu menu ("geprek" -> Ayam Geprek).
 * Selain itu hasilnya ambigu dan diserahkan ke Stage 3.
 *
 * @param {string} cleanedInput - output dari Stage 1
 * @returns {{ matched: boolean, result: object|null, confidence: number }}
 */
const stage2FuzzyMenu = (cleanedInput) => {
    const inputWords = cleanedInput.split(' ');
    const squashedInput = inputWords.join('');

    const candidates = MENU_WORDS.map(({ menu, name, words }) => {
        const menuScores = words.map(word =>
            bestWordScore(word, inputWords, (menuWord, inputWord) => wordScore(inputWord, menuWord)));
        const inputScores = inputWords.map(word => bestWordScore(word, words, wordScore));
        const isCovered = (scores) => scores.every(score => score >= FUZZY_THRESHOLD_MENU);

        return {
            menu,
            // Ditulis tanpa spasi atau tanda hubung: "nasigoreng", "gadogado"
            sameSpelling: JaroWinklerDistance(squashedInput, words.join('')) >= 0.95,
            coversMenu: isCovered(menuScores),
            coversInput: isCovered(inputScores),
            wordCount: words.length,
            sentenceScore: JaroWinklerDistance(cleanedInput, name),
            wordScore: inputScores.reduce((sum, score) => sum + score, 0) / inputScores.length
        };
    });

    const isOnlyMenuWithInput = candidates.filter(c => c.coversInput).length === 1;
    const [best] = candidates
        .filter(c => c.sameSpelling || c.coversMenu || (c.coversInput && isOnlyMenuWithInput))
        .sort((a, b) =>
            Number(b.sameSpelling) - Number(a.sameSpelling)
            || Number(b.coversMenu) * b.wordCount - Number(a.coversMenu) * a.wordCount
            || b.sentenceScore - a.sentenceScore);

    if (!best) {
        const closest = Math.max(...candidates.map(c => c.sentenceScore));
        return { matched: false, result: null, confidence: round(closest) };
    }

    return {
        matched: true,
        result: { id: best.menu.id, nama: best.menu.nama, kategori: best.menu.kategori },
        confidence: round(Math.max(best.sentenceScore, best.wordScore, FUZZY_THRESHOLD_MENU))
    };
};

// Gabungan kata ditulis eksplisit karena artinya beda dari kata tunggalnya:
// "kacang mete" bukan kacang tanah, "susu kedelai" bukan susu sapi.
const ALLERGY_KEYWORDS = {
    DAIRY: ['susu', 'dairy', 'laktosa', 'lactose', 'keju', 'yogurt', 'mentega'],
    EGGS: ['telur', 'egg', 'eggs'],
    PEANUT: ['kacang tanah', 'peanut', 'kacang'],
    TREENUT: [
        'almond', 'mete', 'kenari', 'pistachio', 'treenut', 'tree nut',
        'kacang mete', 'kacang almond', 'kacang kenari', 'kacang pistachio',
        'susu almond', 'susu mete'
    ],
    SOY: ['kedelai', 'soy', 'tahu', 'tempe', 'kecap', 'kacang kedelai', 'susu kedelai'],
    GLUTEN: ['gluten', 'gandum', 'terigu', 'tepung'],
    FISH: ['ikan', 'fish', 'ikan laut'],
    SEAFOOD: ['udang', 'seafood', 'kepiting', 'cumi', 'kerang', 'laut'],
    SESAME: ['wijen', 'sesame']
};

// Frasa terpanjang diperiksa lebih dulu
const ALLERGY_PHRASES = Object.entries(ALLERGY_KEYWORDS)
    .flatMap(([category, keywords]) => keywords.map(keyword => ({ category, words: keyword.split(' ') })))
    .sort((a, b) => b.words.length - a.words.length);

const allergyWordScore = (inputWord, keyword) => {
    if (inputWord === keyword || inputWord === `${keyword}nya`) return 1;
    // "kacangkacangan". Kata pendek dikecualikan: "eggplant" bukan "egg".
    if (keyword.length >= 5 && inputWord.startsWith(keyword)) return 0.95;
    // Salah ketik ringan seperti "telor", hanya untuk kata yang cukup panjang
    if (keyword.length >= 4 && Math.abs(inputWord.length - keyword.length) <= 1) {
        const score = JaroWinklerDistance(inputWord, keyword);
        if (score >= 0.9) return score;
    }
    return 0;
};

// "ga tahu" berarti tidak mengerti, bukan alergi tahu
const NO_ANSWER_PATTERN = /\b(ga|gak|nggak|ngga|enggak|engga|tidak|tdk|ndak|belum|kurang)\s+(tahu|tau|ada|punya|yakin)\b|\b(gatau|gatahu|gaada|none|nope)\b/g;
const NON_FOOD_WORDS = new Set([
    'alergi', 'allergy', 'saya', 'aku', 'gua', 'gue', 'apa', 'apaapa', 'apapun', 'yang', 'kalau', 'soal',
    'makanan', 'tidak', 'ga', 'gak', 'nggak', 'enggak', 'dan', 'atau', 'punya', 'ada'
]);

const removeNoAnswer = (cleanedInput) =>
    cleanedInput.replace(NO_ANSWER_PATTERN, ' ').replace(/\s+/g, ' ').trim();

/** Input yang tidak menyebut makanan apa pun, misalnya "ga tahu" atau "tidak ada". */
const mentionsNoFood = (cleanedInput) =>
    removeNoAnswer(cleanedInput).split(' ').every(word => !word || NON_FOOD_WORDS.has(word));

/**
 * Tahap 2: Fuzzy String Matching berbasis Jaro-Winkler
 * Domain: Alergi
 *
 * Satu input bisa menyebut beberapa alergi ("susu telur"), jadi semua kategori
 * yang ditemukan dikembalikan di `categories`, urut sesuai posisi di kalimat.
 *
 * @param {string} cleanedInput - output dari Stage 1
 * @returns {{ matched: boolean, result: string|null, categories: string[], confidence: number }}
 */
const stage2FuzzyAllergy = (cleanedInput) => {
    const words = removeNoAnswer(cleanedInput).split(' ').filter(Boolean);
    const used = words.map(() => false);
    const found = [];

    for (const phrase of ALLERGY_PHRASES) {
        for (let start = 0; start + phrase.words.length <= words.length; start++) {
            const positions = phrase.words.map((_, offset) => start + offset);
            if (positions.some(position => used[position])) continue;

            const score = Math.min(...phrase.words.map((keyword, offset) =>
                allergyWordScore(words[start + offset], keyword)));
            if (score < FUZZY_THRESHOLD_ALLERGY) continue;

            positions.forEach(position => { used[position] = true; });
            found.push({ category: phrase.category, start, score });
        }
    }

    if (found.length === 0) {
        return { matched: false, result: null, categories: [], confidence: 0 };
    }

    found.sort((a, b) => a.start - b.start);
    const categories = [...new Set(found.map(item => item.category))];
    return {
        matched: true,
        result: categories[0],
        categories,
        confidence: round(Math.min(...found.map(item => item.score)))
    };
};

export { stage2FuzzyMenu, stage2FuzzyAllergy, mentionsNoFood, FUZZY_THRESHOLD_MENU, FUZZY_THRESHOLD_ALLERGY };
