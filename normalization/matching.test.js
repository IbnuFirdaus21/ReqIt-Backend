import test from 'node:test';
import assert from 'node:assert/strict';
import { stage1Clean } from './stage1_cleaning.js';
import { stage2FuzzyMenu, stage2FuzzyAllergy, mentionsNoFood } from './stage2_fuzzy.js';

const allergy = (input) => stage2FuzzyAllergy(stage1Clean(input).cleaned).categories;
const menu = (input) => stage2FuzzyMenu(stage1Clean(input).cleaned).result?.nama ?? null;

test('gabungan kata alergi tidak tertukar dengan kata tunggalnya', () => {
    assert.deepEqual(allergy('kacang mete'), ['TREENUT']);
    assert.deepEqual(allergy('susu kedelai'), ['SOY']);
    assert.deepEqual(allergy('kacang kedelai'), ['SOY']);
    assert.deepEqual(allergy('kacang tanah'), ['PEANUT']);
});

test('beberapa alergi dalam satu kalimat tercatat semua', () => {
    assert.deepEqual(allergy('susu telur'), ['DAIRY', 'EGGS']);
    assert.deepEqual(allergy('udang & ikan'), ['SEAFOOD', 'FISH']);
});

test('"ga tahu" bukan alergi tahu, tapi "ga bisa makan tahu" iya', () => {
    assert.deepEqual(allergy('ga tahu'), []);
    assert.equal(mentionsNoFood('ga tahu'), true);
    assert.equal(mentionsNoFood('tidak ada'), true);
    assert.equal(mentionsNoFood('durian'), false);
    assert.deepEqual(allergy('ga bisa makan tahu'), ['SOY']);
});

test('salah ketik ringan dan akhiran -nya tetap dikenali', () => {
    assert.deepEqual(allergy('telor'), ['EGGS']);
    assert.deepEqual(allergy('susunya'), ['DAIRY']);
    assert.deepEqual(allergy('eggplant'), []);
});

test('menu dengan awalan sama tidak tertukar', () => {
    assert.equal(menu('nasi rendang'), null);
    assert.equal(menu('nasi ayam'), null);
    assert.equal(menu('nasi'), null);
    assert.equal(menu('rendang'), 'Rendang Sapi');
});

test('singkatan, salah ketik, dan kata tambahan pada menu tetap dikenali', () => {
    assert.equal(menu('nasi gor'), 'Nasi Goreng');
    assert.equal(menu('nasigoreng'), 'Nasi Goreng');
    assert.equal(menu('ayam grpek'), 'Ayam Geprek');
    assert.equal(menu('ceker ayam goreng'), 'Ayam Goreng');
    assert.equal(menu('gado gado'), 'Gado-gado');
});

test('makanan bernama pendek tidak ditolak sebagai terlalu pendek', () => {
    for (const input of ['mie', 'ubi', 'kue']) assert.equal(stage1Clean(input).isRejected, false, input);
    for (const input of ['12345', 'asdfgh', 'a']) {
        const { isRejected, cleaned } = stage1Clean(input);
        assert.ok(isRejected || menu(cleaned) === null, input);
    }
});
