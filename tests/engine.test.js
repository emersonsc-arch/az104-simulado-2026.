'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../assets/engine.js');
const QUESTIONS = require('../assets/questions.js');

test('banco tem pelo menos 60 questões válidas, cobrindo os 5 domínios', () => {
  assert.ok(QUESTIONS.length >= 60, `esperado >= 60, veio ${QUESTIONS.length}`);
  const ids = new Set();
  for (const q of QUESTIONS) {
    assert.equal(Engine.isValidQuestion(q), true, `questão inválida: ${q && q.id}`);
    assert.equal(ids.has(q.id), false, `id duplicado: ${q.id}`);
    ids.add(q.id);
  }
  for (const domain of Engine.DOMAINS) {
    const count = QUESTIONS.filter((q) => q.domain === domain.id).length;
    assert.ok(count >= 10, `domínio ${domain.id} com apenas ${count} questões`);
  }
});

test('shuffle com seed é determinístico e não altera o original', () => {
  const original = [1, 2, 3, 4, 5, 6, 7, 8];
  const a = Engine.shuffle(original, 'turma-01');
  const b = Engine.shuffle(original, 'turma-01');
  assert.deepEqual(a, b);
  assert.deepEqual(original, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...a].sort((x, y) => x - y), original);
});

test('shuffle com seeds diferentes tende a gerar ordens diferentes', () => {
  const base = Array.from({ length: 20 }, (_, i) => i);
  const a = Engine.shuffle(base, 'seed-a');
  const b = Engine.shuffle(base, 'seed-b');
  assert.notDeepEqual(a, b);
});

test('prepareQuestions embaralha alternativas e remapeia a resposta certa', () => {
  const prepared = Engine.prepareQuestions(QUESTIONS, { count: 20, seed: 'abc' });
  assert.equal(prepared.length, 20);
  for (const q of prepared) {
    const source = QUESTIONS.find((item) => item.id === q.id);
    assert.equal(
      q.alternatives[q.correctIndex],
      source.alternatives[source.correctIndex],
      `resposta certa mudou de texto em ${q.id}`
    );
    assert.deepEqual([...q.alternatives].sort(), [...source.alternatives].sort());
  }
});

test('prepareQuestions respeita domínio, quantidade e ids (revisão)', () => {
  const storage = Engine.prepareQuestions(QUESTIONS, { domain: 'storage', count: 5, seed: 1 });
  assert.equal(storage.length, 5);
  assert.ok(storage.every((q) => q.domain === 'storage'));

  const ids = [QUESTIONS[0].id, QUESTIONS[30].id];
  const review = Engine.prepareQuestions(QUESTIONS, { ids, seed: 1 });
  assert.deepEqual(review.map((q) => q.id).sort(), [...ids].sort());

  const capped = Engine.prepareQuestions(QUESTIONS, { count: 9999, seed: 1 });
  assert.equal(capped.length, QUESTIONS.length);
});

test('gradeExam corrige acertos, brancos e percentual', () => {
  const prepared = Engine.prepareQuestions(QUESTIONS, { count: 10, seed: 'nota' });
  const answers = prepared.map((q, i) => {
    if (i < 7) return q.correctIndex; // 7 certas
    if (i < 9) return (q.correctIndex + 1) % q.alternatives.length; // 2 erradas
    return null; // 1 em branco
  });
  const result = Engine.gradeExam(prepared, answers);
  assert.equal(result.total, 10);
  assert.equal(result.correct, 7);
  assert.equal(result.answered, 9);
  assert.equal(result.percent, 70);
});

test('scoreByDomain agrupa acertos por domínio', () => {
  const prepared = Engine.prepareQuestions(QUESTIONS, { count: QUESTIONS.length, seed: 'dom' });
  const answers = prepared.map((q) =>
    q.domain === 'storage' ? q.correctIndex : (q.correctIndex + 1) % q.alternatives.length
  );
  const byDomain = Engine.scoreByDomain(prepared, answers);
  assert.equal(byDomain.length, 5);
  const storage = byDomain.find((b) => b.domain === 'storage');
  assert.equal(storage.percent, 100);
  assert.equal(storage.correct, storage.total);
  for (const bucket of byDomain.filter((b) => b.domain !== 'storage')) {
    assert.equal(bucket.percent, 0, `domínio ${bucket.domain} deveria estar zerado`);
  }
  const totalQuestions = byDomain.reduce((sum, b) => sum + b.total, 0);
  assert.equal(totalQuestions, QUESTIONS.length);
});

test('timer: restante, expiração e formatação', () => {
  const start = 1_000_000;
  const timer = Engine.createTimer(60 * 1000, start);
  assert.equal(Engine.remainingMs(timer, start), 60 * 1000);
  assert.equal(Engine.remainingMs(timer, start + 30 * 1000), 30 * 1000);
  assert.equal(Engine.isExpired(timer, start + 59 * 1000), false);
  assert.equal(Engine.isExpired(timer, start + 60 * 1000), true);
  assert.equal(Engine.remainingMs(timer, start + 999 * 1000), 0);
  assert.equal(Engine.formatTime(60 * 1000), '01:00');
  assert.equal(Engine.formatTime(9 * 1000), '00:09');
  assert.equal(Engine.formatTime(0), '00:00');
  assert.equal(Engine.formatTime(61 * 60 * 1000), '61:00');
});

test('buildReview lista só erros e brancos, com explicação', () => {
  const prepared = Engine.prepareQuestions(QUESTIONS, { count: 6, seed: 'rev' });
  const answers = prepared.map((q, i) => {
    if (i < 4) return q.correctIndex;
    if (i === 4) return (q.correctIndex + 1) % q.alternatives.length;
    return null;
  });
  const review = Engine.buildReview(prepared, answers);
  assert.equal(review.length, 2);
  assert.equal(review[0].id, prepared[4].id);
  assert.equal(review[1].selectedIndex, null);
  for (const item of review) {
    assert.ok(item.explanation.length > 0);
    assert.equal(item.alternatives[item.correctIndex], prepared.find((q) => q.id === item.id).alternatives[item.correctIndex]);
  }
});

test('toda questão explica por que cada alternativa está certa ou errada', () => {
  for (const q of QUESTIONS) {
    assert.equal(q.alternativeExplanations.length, q.alternatives.length, q.id);
    for (const text of q.alternativeExplanations) {
      assert.ok(typeof text === 'string' && text.trim().length >= 30, `${q.id}: explicação curta`);
    }
    assert.equal(new Set(q.alternativeExplanations).size, q.alternatives.length, `${q.id}: duplicada`);
  }
});

test('embaralhar alternativas mantém cada explicação junto da sua alternativa', () => {
  const prepared = Engine.prepareQuestions(QUESTIONS, { count: QUESTIONS.length, seed: 'expl' });
  for (const q of prepared) {
    const source = QUESTIONS.find((item) => item.id === q.id);
    q.alternatives.forEach((text, index) => {
      const originalIndex = source.alternatives.indexOf(text);
      assert.equal(q.alternativeExplanations[index], source.alternativeExplanations[originalIndex],
        `${q.id}: explicação trocou de alternativa`);
    });
    assert.equal(q.alternativeExplanations[q.correctIndex],
      source.alternativeExplanations[source.correctIndex]);
  }
  const review = Engine.buildReview(prepared, prepared.map(() => null));
  assert.equal(review.length, prepared.length);
  assert.ok(review.every((item) => item.alternativeExplanations.length === item.alternatives.length));
});

test('isValidQuestion rejeita questão sem explicação ou correta fora do intervalo', () => {
  const base = { ...QUESTIONS[0] };
  assert.equal(Engine.isValidQuestion({ ...base, explanation: '  ' }), false);
  assert.equal(Engine.isValidQuestion({ ...base, alternativeExplanations: ['só uma'] }), false);
  assert.equal(Engine.isValidQuestion({
    ...base, alternativeExplanations: base.alternativeExplanations.map(() => '')
  }), false);
  assert.equal(Engine.isValidQuestion({ ...base, correctIndex: 99 }), false);
  assert.equal(Engine.isValidQuestion({ ...base, alternatives: ['só uma'] }), false);
  assert.equal(Engine.isValidQuestion(null), false);
});
