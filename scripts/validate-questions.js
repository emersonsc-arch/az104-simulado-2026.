'use strict';
/*
 * Valida o banco de questões. Falha (exit 1) se encontrar:
 * - menos de 60 questões ou domínio sem questões;
 * - id duplicado, domínio desconhecido;
 * - questão sem enunciado, sem explicação ou com alternativas repetidas/vazias;
 * - alternativa correta fora do intervalo ou duplicada no texto;
 * - sem explicação específica de cada alternativa (certa e erradas).
 */
const Engine = require('../assets/engine.js');
const QUESTIONS = require('../assets/questions.js');

const errors = [];
const knownDomains = new Set(Engine.DOMAINS.map((d) => d.id));
const seenIds = new Set();

if (!Array.isArray(QUESTIONS) || QUESTIONS.length < 60) {
  errors.push(`banco com ${QUESTIONS && QUESTIONS.length} questões; mínimo é 60`);
}

for (const q of QUESTIONS) {
  const where = q && q.id ? q.id : '(sem id)';
  if (!q || typeof q.id !== 'string' || !q.id) {
    errors.push(`${where}: id ausente`);
    continue;
  }
  if (seenIds.has(q.id)) errors.push(`${where}: id duplicado`);
  seenIds.add(q.id);
  if (!knownDomains.has(q.domain)) errors.push(`${where}: domínio desconhecido "${q.domain}"`);
  if (!q.question || !q.question.trim()) errors.push(`${where}: enunciado vazio`);
  if (!q.explanation || !q.explanation.trim()) errors.push(`${where}: sem explicação`);
  if (!Array.isArray(q.alternatives) || q.alternatives.length !== 4) {
    errors.push(`${where}: esperado exatamente 4 alternativas`);
    continue;
  }
  const normalized = q.alternatives.map((a) => String(a).trim().toLowerCase());
  if (normalized.some((a) => !a)) errors.push(`${where}: alternativa vazia`);
  if (new Set(normalized).size !== normalized.length) {
    errors.push(`${where}: alternativas duplicadas (inclui possível correta duplicada)`);
  }
  if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= q.alternatives.length) {
    errors.push(`${where}: correctIndex fora do intervalo`);
  }
  const altExpl = q.alternativeExplanations;
  if (!Array.isArray(altExpl) || altExpl.length !== q.alternatives.length) {
    errors.push(`${where}: alternativeExplanations deve ter uma explicação por alternativa`);
  } else {
    altExpl.forEach((text, index) => {
      if (typeof text !== 'string' || text.trim().length < 30) {
        errors.push(`${where}: explicação da alternativa ${index} ausente ou curta demais`);
      }
    });
    const normalizedExpl = altExpl.map((t) => String(t).trim().toLowerCase());
    if (new Set(normalizedExpl).size !== normalizedExpl.length) {
      errors.push(`${where}: explicações de alternativas duplicadas`);
    }
  }
}

for (const domain of Engine.DOMAINS) {
  const count = QUESTIONS.filter((q) => q.domain === domain.id).length;
  if (count === 0) errors.push(`domínio ${domain.id} sem questões`);
  console.log(`${domain.label}: ${count} questões`);
}
console.log(`Total: ${QUESTIONS.length} questões`);

if (errors.length) {
  console.error('\nBanco inválido:');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log('Banco de questões válido.');
