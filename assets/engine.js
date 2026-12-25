/*
 * Engine pura do simulador de estudo AZ-104.
 * Sem DOM, sem rede, sem dependências: roda no navegador (global Az104Engine)
 * e no Node (module.exports), para ser testada com `node --test`.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Az104Engine = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DOMAINS = [
    { id: 'identidade-governanca', label: 'Identidades e governança' },
    { id: 'storage', label: 'Armazenamento (Storage)' },
    { id: 'compute', label: 'Computação (Compute)' },
    { id: 'rede-virtual', label: 'Rede virtual' },
    { id: 'monitoracao-backup', label: 'Monitoração e backup' }
  ];

  /** Converte uma seed (número ou texto) em inteiro de 32 bits. */
  function hashSeed(seed) {
    if (typeof seed === 'number' && Number.isFinite(seed)) {
      return Math.floor(Math.abs(seed)) >>> 0 || 1;
    }
    var text = String(seed == null ? '' : seed);
    var hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) || 1;
  }

  /** Gerador pseudoaleatório determinístico (mulberry32). */
  function createRng(seed) {
    var state = hashSeed(seed);
    return function next() {
      state = (state + 0x6d2b79f5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Embaralha uma cópia do array (Fisher-Yates). Não altera o original.
   * Aceita uma função rng ou uma seed; sem seed usa Math.random.
   */
  function shuffle(items, rngOrSeed) {
    var rng =
      typeof rngOrSeed === 'function'
        ? rngOrSeed
        : rngOrSeed === undefined || rngOrSeed === null || rngOrSeed === ''
          ? Math.random
          : createRng(rngOrSeed);
    var copy = items.slice();
    for (var i = copy.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function isValidQuestion(q) {
    return Boolean(
      q &&
        typeof q.id === 'string' && q.id.length > 0 &&
        typeof q.domain === 'string' && q.domain.length > 0 &&
        typeof q.question === 'string' && q.question.trim().length > 0 &&
        Array.isArray(q.alternatives) && q.alternatives.length >= 2 &&
        q.alternatives.every(function (a) { return typeof a === 'string' && a.trim().length > 0; }) &&
        Number.isInteger(q.correctIndex) &&
        q.correctIndex >= 0 && q.correctIndex < q.alternatives.length &&
        typeof q.explanation === 'string' && q.explanation.trim().length > 0 &&
        Array.isArray(q.alternativeExplanations) &&
        q.alternativeExplanations.length === q.alternatives.length &&
        q.alternativeExplanations.every(function (e) {
          return typeof e === 'string' && e.trim().length > 0;
        })
    );
  }

  /**
   * Seleciona e prepara questões para uma sessão.
   * options: { count, domain, ids, seed, shuffleQuestions=true, shuffleAlternatives=true }
   * Retorna cópias com alternativas (opcionalmente) embaralhadas e
   * correctIndex remapeado para a nova posição da alternativa correta.
   */
  function prepareQuestions(questions, options) {
    var opts = options || {};
    var pool = questions.filter(isValidQuestion);
    if (opts.domain && opts.domain !== 'todas') {
      pool = pool.filter(function (q) { return q.domain === opts.domain; });
    }
    if (Array.isArray(opts.ids) && opts.ids.length > 0) {
      var wanted = {};
      opts.ids.forEach(function (id) { wanted[id] = true; });
      pool = pool.filter(function (q) { return wanted[q.id]; });
    }
    var hasSeed = opts.seed !== undefined && opts.seed !== null && opts.seed !== '';
    var rng = hasSeed ? createRng(opts.seed) : Math.random;

    var selected = opts.shuffleQuestions === false ? pool.slice() : shuffle(pool, rng);
    if (Number.isInteger(opts.count) && opts.count > 0) {
      selected = selected.slice(0, Math.min(opts.count, selected.length));
    }

    return selected.map(function (q) {
      var order = q.alternatives.map(function (_, index) { return index; });
      if (opts.shuffleAlternatives !== false) {
        order = shuffle(order, rng);
      }
      return {
        id: q.id,
        domain: q.domain,
        topic: q.topic || '',
        question: q.question,
        alternatives: order.map(function (index) { return q.alternatives[index]; }),
        correctIndex: order.indexOf(q.correctIndex),
        explanation: q.explanation,
        alternativeExplanations: order.map(function (index) {
          return q.alternativeExplanations[index];
        })
      };
    });
  }

  /** answers: array alinhado às questões preparadas (índice escolhido ou null). */
  function gradeAnswer(question, selectedIndex) {
    return selectedIndex !== null && selectedIndex !== undefined &&
      selectedIndex === question.correctIndex;
  }

  function gradeExam(prepared, answers) {
    var total = prepared.length;
    var correct = 0;
    var answered = 0;
    prepared.forEach(function (q, i) {
      var selected = answers ? answers[i] : null;
      if (selected !== null && selected !== undefined) {
        answered += 1;
        if (gradeAnswer(q, selected)) correct += 1;
      }
    });
    return {
      total: total,
      answered: answered,
      correct: correct,
      wrong: total - correct,
      percent: total === 0 ? 0 : Math.round((correct / total) * 1000) / 10
    };
  }

  /** Pontuação agrupada por domínio, na ordem oficial de DOMAINS. */
  function scoreByDomain(prepared, answers) {
    var buckets = {};
    DOMAINS.forEach(function (d) {
      buckets[d.id] = { domain: d.id, label: d.label, total: 0, correct: 0, percent: 0 };
    });
    prepared.forEach(function (q, i) {
      if (!buckets[q.domain]) {
        buckets[q.domain] = { domain: q.domain, label: q.domain, total: 0, correct: 0, percent: 0 };
      }
      buckets[q.domain].total += 1;
      if (gradeAnswer(q, answers ? answers[i] : null)) {
        buckets[q.domain].correct += 1;
      }
    });
    return Object.keys(buckets)
      .map(function (key) { return buckets[key]; })
      .filter(function (b) { return b.total > 0; })
      .map(function (b) {
        b.percent = b.total === 0 ? 0 : Math.round((b.correct / b.total) * 1000) / 10;
        return b;
      });
  }

  /** Lista de revisão: apenas questões erradas ou em branco, com explicação. */
  function buildReview(prepared, answers) {
    var review = [];
    prepared.forEach(function (q, i) {
      var selected = answers ? answers[i] : null;
      if (!gradeAnswer(q, selected)) {
        review.push({
          id: q.id,
          domain: q.domain,
          topic: q.topic,
          question: q.question,
          alternatives: q.alternatives.slice(),
          selectedIndex: selected === undefined ? null : selected,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          alternativeExplanations: (q.alternativeExplanations || []).slice()
        });
      }
    });
    return review;
  }

  /* ---------------- Timer (lógica pura, relógio injetável) ---------------- */

  function createTimer(durationMs, startedAtMs) {
    var duration = Math.max(0, Number(durationMs) || 0);
    var startedAt = typeof startedAtMs === 'number' ? startedAtMs : Date.now();
    return { durationMs: duration, startedAt: startedAt, endsAt: startedAt + duration };
  }

  function remainingMs(timer, nowMs) {
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    return Math.max(0, timer.endsAt - now);
  }

  function isExpired(timer, nowMs) {
    return remainingMs(timer, nowMs) <= 0;
  }

  function formatTime(ms) {
    var totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
    var minutes = Math.floor(totalSeconds / 60);
    var seconds = totalSeconds % 60;
    var mm = minutes < 10 ? '0' + minutes : String(minutes);
    var ss = seconds < 10 ? '0' + seconds : String(seconds);
    return mm + ':' + ss;
  }

  return {
    DOMAINS: DOMAINS,
    hashSeed: hashSeed,
    createRng: createRng,
    shuffle: shuffle,
    isValidQuestion: isValidQuestion,
    prepareQuestions: prepareQuestions,
    gradeAnswer: gradeAnswer,
    gradeExam: gradeExam,
    scoreByDomain: scoreByDomain,
    buildReview: buildReview,
    createTimer: createTimer,
    remainingMs: remainingMs,
    isExpired: isExpired,
    formatTime: formatTime
  };
});
