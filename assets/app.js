/* Interface do simulador de estudo AZ-104 (vanilla JS, sem dependências). */
(function () {
  'use strict';
  var Engine = window.Az104Engine;
  var QUESTIONS = window.Az104Questions;
  var HISTORY_KEY = 'az104-simulado-historico';
  var PROGRESS_KEY = 'az104-simulado-progresso';
  var LETTERS = ['A', 'B', 'C', 'D', 'E'];

  function $(id) { return document.getElementById(id); }
  function domainLabel(id) {
    var found = Engine.DOMAINS.filter(function (d) { return d.id === id; })[0];
    return found ? found.label : id;
  }
  function readJson(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJson(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* sem storage: segue sem persistir */ }
  }

  document.documentElement.setAttribute('data-theme', 'light');

  /* ---------- Tela inicial ---------- */
  var domainSelect = $('campo-dominio');
  Engine.DOMAINS.forEach(function (d) {
    var option = document.createElement('option');
    option.value = d.id;
    option.textContent = d.label;
    domainSelect.appendChild(option);
  });
  $('resumo-banco').textContent =
    QUESTIONS.length + ' questões originais de estudo, distribuídas pelos domínios do exame:';
  var domainList = $('lista-dominios');
  Engine.DOMAINS.forEach(function (d) {
    var count = QUESTIONS.filter(function (q) { return q.domain === d.id; }).length;
    var li = document.createElement('li');
    li.textContent = d.label + ': ' + count + ' questões';
    domainList.appendChild(li);
  });

  function renderHistory() {
    var history = readJson(HISTORY_KEY, []);
    var table = $('tabela-historico');
    var empty = $('historico-vazio');
    var body = $('historico-corpo');
    body.textContent = '';
    if (!history.length) {
      table.hidden = true;
      empty.hidden = false;
      return;
    }
    table.hidden = false;
    empty.hidden = true;
    history.slice().reverse().forEach(function (entry) {
      var tr = document.createElement('tr');
      [new Date(entry.at).toLocaleString('pt-BR'), entry.modeLabel,
       entry.correct + '/' + entry.total, entry.percent + '%'].forEach(function (text) {
        var td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }
  $('btn-limpar-historico').addEventListener('click', function () {
    writeJson(HISTORY_KEY, []);
    writeJson(PROGRESS_KEY, null);
    renderHistory();
  });
  renderHistory();

  /* ---------- Sessão ---------- */
  var session = null; // { mode, modeLabel, questions, answers, checked, current, timer, intervalId }

  function show(screenId) {
    ['tela-inicio', 'tela-sessao', 'tela-resultado'].forEach(function (id) {
      $(id).hidden = id !== screenId;
    });
  }

  function saveProgress() {
    if (!session) return;
    writeJson(PROGRESS_KEY, {
      mode: session.mode,
      answeredIds: session.questions.map(function (q) { return q.id; }),
      answers: session.answers,
      wrongIds: Engine.buildReview(session.questions, session.answers)
        .map(function (r) { return r.id; }),
      updatedAt: new Date().toISOString()
    });
  }

  function stopTimer() {
    if (session && session.intervalId) {
      window.clearInterval(session.intervalId);
      session.intervalId = null;
    }
  }

  function startSession(config) {
    var questions = Engine.prepareQuestions(QUESTIONS, config);
    if (!questions.length) {
      var aviso = $('aviso-config');
      aviso.textContent = config.mode === 'revisao'
        ? 'Não há erros registrados para revisar. Conclua um simulado ou estudo primeiro.'
        : 'Nenhuma questão encontrada para essa configuração.';
      aviso.hidden = false;
      return;
    }
    $('aviso-config').hidden = true;
    session = {
      mode: config.mode,
      modeLabel: config.modeLabel,
      questions: questions,
      answers: questions.map(function () { return null; }),
      marked: questions.map(function () { return false; }),
      checked: questions.map(function () { return false; }),
      current: 0,
      timer: config.mode === 'simulado'
        ? Engine.createTimer(config.minutes * 60 * 1000, Date.now())
        : null,
      intervalId: null
    };
    $('titulo-sessao').textContent = config.modeLabel;
    $('btn-conferir').hidden = config.mode === 'simulado';
    var clock = $('cronometro');
    clock.hidden = !session.timer;
    clock.classList.remove('urgente');
    show('tela-sessao');
    renderQuestion();
    if (session.timer) {
      tickTimer();
      session.intervalId = window.setInterval(tickTimer, 250);
    }
    $('texto-questao').focus();
  }

  function tickTimer() {
    if (!session || !session.timer) return;
    var remaining = Engine.remainingMs(session.timer, Date.now());
    var clock = $('cronometro');
    clock.textContent = Engine.formatTime(remaining);
    clock.classList.toggle('urgente', remaining <= 60 * 1000);
    if (Engine.isExpired(session.timer, Date.now())) {
      finishSession(true);
    }
  }

  /* Lista "por que cada alternativa está certa ou errada", na ordem exibida. */
  function appendAlternativeExplanations(container, item, selectedIndex) {
    var explanations = item.alternativeExplanations || [];
    if (!explanations.length) return;
    var heading = document.createElement('p');
    heading.className = 'explicacoes-titulo';
    heading.textContent = 'Por que cada alternativa está certa ou errada:';
    container.appendChild(heading);
    var list = document.createElement('ul');
    list.className = 'explicacoes-alternativas';
    item.alternatives.forEach(function (text, index) {
      var li = document.createElement('li');
      var isCorrect = index === item.correctIndex;
      li.className = isCorrect ? 'explicacao-certa' : 'explicacao-errada';
      var tag = isCorrect ? 'certa' : 'errada';
      if (index === selectedIndex) tag += ', sua resposta';
      var strong = document.createElement('strong');
      strong.textContent = LETTERS[index] + ') ' + text + ' — ' + tag + '. ';
      li.appendChild(strong);
      li.appendChild(document.createTextNode(explanations[index] || ''));
      list.appendChild(li);
    });
    container.appendChild(list);
  }

  function renderQuestion() {
    var q = session.questions[session.current];
    var answeredCount = session.answers.filter(function (a) { return a !== null; }).length;
    $('status-questao').textContent =
      'Questão ' + (session.current + 1) + ' de ' + session.questions.length +
      ' · ' + answeredCount + ' respondida(s)';
    var percent = Math.round((answeredCount / session.questions.length) * 100);
    $('barra-progresso').setAttribute('aria-valuenow', String(percent));
    $('barra-progresso-preenchimento').style.width = percent + '%';
    var grid = $('grade-questoes');
    grid.textContent = '';
    session.questions.forEach(function (item, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'numero-questao';
      button.textContent = String(index + 1);
      button.setAttribute('aria-label', 'Ir para questão ' + (index + 1) +
        (session.answers[index] !== null ? ', respondida' : ', em branco') +
        (session.marked[index] ? ', marcada para revisão' : ''));
      if (index === session.current) button.classList.add('atual');
      if (session.answers[index] !== null) button.classList.add('respondida');
      if (session.marked[index]) button.classList.add('revisao');
      button.addEventListener('click', function () { session.current = index; renderQuestion(); });
      grid.appendChild(button);
    });
    var reviewButton = $('btn-revisao');
    reviewButton.textContent = session.marked[session.current] ? 'Desmarcar revisão' : 'Marcar para revisão';
    reviewButton.setAttribute('aria-pressed', session.marked[session.current] ? 'true' : 'false');
    $('dominio-questao').textContent = domainLabel(q.domain);
    $('tema-questao').textContent = q.topic;
    $('texto-questao').textContent = q.question;

    var box = $('alternativas');
    box.textContent = '';
    var showFeedback = session.mode !== 'simulado' && session.checked[session.current];
    q.alternatives.forEach(function (text, index) {
      var label = document.createElement('label');
      label.className = 'alternativa';
      if (showFeedback && index === q.correctIndex) label.classList.add('certa');
      if (showFeedback && index === session.answers[session.current] && index !== q.correctIndex) {
        label.classList.add('errada');
      }
      var input = document.createElement('input');
      input.type = 'radio';
      input.name = 'alternativa';
      input.value = String(index);
      input.checked = session.answers[session.current] === index;
      input.disabled = showFeedback;
      input.setAttribute('aria-label', 'Alternativa ' + LETTERS[index] + ': ' + text);
      input.addEventListener('change', function () {
        session.answers[session.current] = index;
        saveProgress();
        renderQuestion();
      });
      var span = document.createElement('span');
      span.textContent = LETTERS[index] + ') ' + text;
      label.appendChild(input);
      label.appendChild(span);
      box.appendChild(label);
    });

    var feedback = $('feedback');
    if (showFeedback) {
      var correct = Engine.gradeAnswer(q, session.answers[session.current]);
      feedback.hidden = false;
      feedback.className = 'feedback ' + (correct ? 'certo' : 'errado');
      feedback.textContent = '';
      var summary = document.createElement('p');
      summary.className = 'feedback-resumo';
      summary.textContent = (correct ? 'Correto. ' : 'Incorreto. A resposta certa é ' +
        LETTERS[q.correctIndex] + '. ') + q.explanation;
      feedback.appendChild(summary);
      appendAlternativeExplanations(feedback, q, session.answers[session.current]);
    } else {
      feedback.hidden = true;
      feedback.textContent = '';
    }

    $('btn-anterior').disabled = session.current === 0;
    $('btn-proxima').disabled = session.current === session.questions.length - 1;
    $('btn-conferir').disabled =
      session.answers[session.current] === null || session.checked[session.current];
  }

  $('btn-revisao').addEventListener('click', function () {
    if (!session) return;
    session.marked[session.current] = !session.marked[session.current];
    renderQuestion();
  });
  $('btn-anterior').addEventListener('click', function () {
    if (session && session.current > 0) { session.current -= 1; renderQuestion(); }
  });
  $('btn-proxima').addEventListener('click', function () {
    if (session && session.current < session.questions.length - 1) {
      session.current += 1;
      renderQuestion();
    }
  });
  $('btn-conferir').addEventListener('click', function () {
    if (!session) return;
    session.checked[session.current] = true;
    saveProgress();
    renderQuestion();
  });
  $('btn-abandonar').addEventListener('click', function () {
    stopTimer();
    session = null;
    show('tela-inicio');
    renderHistory();
  });
  $('btn-encerrar').addEventListener('click', function () { finishSession(false); });

  document.addEventListener('keydown', function (event) {
    if (!session || $('tela-sessao').hidden) return;
    var tag = (event.target && event.target.tagName) || '';
    if (tag === 'INPUT' && event.target.type === 'text') return;
    if (event.key === 'ArrowRight') { $('btn-proxima').click(); return; }
    if (event.key === 'ArrowLeft') { $('btn-anterior').click(); return; }
    var q = session.questions[session.current];
    var index = -1;
    if (/^[1-9]$/.test(event.key)) index = Number(event.key) - 1;
    else if (/^[a-eA-E]$/.test(event.key)) index = event.key.toUpperCase().charCodeAt(0) - 65;
    if (index >= 0 && index < q.alternatives.length &&
        !(session.mode !== 'simulado' && session.checked[session.current])) {
      session.answers[session.current] = index;
      saveProgress();
      renderQuestion();
    }
  });

  /* ---------- Resultado ---------- */
  function finishSession(expired) {
    if (!session) return;
    stopTimer();
    var result = Engine.gradeExam(session.questions, session.answers);
    var byDomain = Engine.scoreByDomain(session.questions, session.answers);
    var review = Engine.buildReview(session.questions, session.answers);

    var history = readJson(HISTORY_KEY, []);
    history.push({
      at: new Date().toISOString(),
      mode: session.mode,
      modeLabel: session.modeLabel,
      total: result.total,
      correct: result.correct,
      percent: result.percent
    });
    writeJson(HISTORY_KEY, history.slice(-50));
    saveProgress();

    $('resumo-resultado').textContent =
      (expired ? 'Tempo esgotado. ' : '') +
      'Você acertou ' + result.correct + ' de ' + result.total +
      ' questões (' + result.percent + '%).' +
      (result.answered < result.total
        ? ' ' + (result.total - result.answered) + ' ficaram em branco.'
        : '');

    var chart = $('grafico-dominios');
    chart.textContent = '';
    byDomain.forEach(function (bucket) {
      var row = document.createElement('div');
      row.className = 'grafico-linha';
      var label = document.createElement('div');
      label.className = 'grafico-rotulo';
      var name = document.createElement('span');
      name.textContent = bucket.label;
      var value = document.createElement('span');
      value.textContent = bucket.correct + '/' + bucket.total + ' · ' + bucket.percent + '%';
      label.appendChild(name);
      label.appendChild(value);
      var track = document.createElement('div');
      track.className = 'grafico-trilha';
      track.setAttribute('role', 'img');
      track.setAttribute('aria-label', bucket.label + ': ' + bucket.percent + '% de acertos');
      var fill = document.createElement('div');
      fill.className = 'grafico-preenchimento';
      fill.style.width = bucket.percent + '%';
      track.appendChild(fill);
      row.appendChild(label);
      row.appendChild(track);
      chart.appendChild(row);
    });

    var list = $('lista-revisao');
    list.textContent = '';
    $('revisao-vazia').hidden = review.length > 0;
    review.forEach(function (item) {
      var li = document.createElement('li');
      var title = document.createElement('p');
      title.textContent = '[' + domainLabel(item.domain) + '] ' + item.question;
      var yours = document.createElement('p');
      yours.className = 'revisao-errada';
      yours.textContent = item.selectedIndex === null
        ? 'Sua resposta: em branco'
        : 'Sua resposta: ' + LETTERS[item.selectedIndex] + ') ' + item.alternatives[item.selectedIndex];
      var right = document.createElement('p');
      right.className = 'revisao-certa';
      right.textContent = 'Resposta certa: ' + LETTERS[item.correctIndex] + ') ' +
        item.alternatives[item.correctIndex];
      var why = document.createElement('p');
      why.textContent = item.explanation;
      li.appendChild(title);
      li.appendChild(yours);
      li.appendChild(right);
      li.appendChild(why);
      appendAlternativeExplanations(li, item, item.selectedIndex);
      list.appendChild(li);
    });

    var wrongIds = review.map(function (r) { return r.id; });
    $('btn-revisar-erros').disabled = wrongIds.length === 0;
    $('btn-revisar-erros').onclick = function () {
      startSession({
        mode: 'revisao', modeLabel: 'Revisão de erros',
        ids: wrongIds, seed: '', shuffleQuestions: true, shuffleAlternatives: true
      });
    };

    session = null;
    show('tela-resultado');
    $('titulo-resultado').focus();
  }

  $('btn-voltar-inicio').addEventListener('click', function () {
    show('tela-inicio');
    renderHistory();
  });

  /* ---------- Configuração ---------- */
  $('form-config').addEventListener('submit', function (event) {
    event.preventDefault();
    var mode = $('campo-modo').value;
    var domain = $('campo-dominio').value;
    var count = Math.max(1, Math.min(QUESTIONS.length, Number($('campo-quantidade').value) || 40));
    var minutes = Math.max(1, Math.min(240, Number($('campo-minutos').value) || 60));
    var seed = $('campo-seed').value.trim();
    var labels = {
      simulado: 'Simulado cronometrado',
      estudo: 'Estudo por domínio',
      revisao: 'Revisão de erros'
    };
    if (mode === 'revisao') {
      var progress = readJson(PROGRESS_KEY, null);
      startSession({
        mode: mode, modeLabel: labels[mode],
        ids: progress && progress.wrongIds ? progress.wrongIds : [],
        seed: seed, shuffleQuestions: true, shuffleAlternatives: true
      });
      return;
    }
    startSession({
      mode: mode, modeLabel: labels[mode],
      domain: domain, count: count, minutes: minutes, seed: seed,
      shuffleQuestions: true, shuffleAlternatives: true
    });
  });
})();
