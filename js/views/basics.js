(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // F25 Basics screen: the list of Primers, and one Primer as lesson -> practice -> quiz -> recap.
  // The saved position lives in State; only the terminal transcript and miss count live here.
  var PHASES = [
    { id: 'lesson', label: 'Read' },
    { id: 'practice', label: 'Practice' },
    { id: 'quiz', label: 'Quick check' },
    { id: 'recap', label: 'Recap' }
  ];
  var CMD_INPUT_ID = 'basics-cmd';
  var WHOLE_PICTURE = 'The whole idea in one picture. You build it step by step in the practice.';

  var ui = { primerId: null, misses: 0, log: [] };

  function esc(s) { return AIPE.esc(s); }
  function primers() { return AIPE.PRIMERS || []; }
  function progressOf(primer) { return AIPE.State.getPrimerProgress(primer.id); }
  function activePrimer() { return ui.primerId ? AIPE.PrimerEngine.getPrimer(ui.primerId) : null; }
  function careerStarted() { return !!(AIPE.State.get().world || {}).started; }

  function session(primer, progress) {
    return Object.assign(AIPE.PrimerEngine.createSession(primer.id, progress), { misses: ui.misses });
  }

  function practiceDone(primer, progress) { return progress.taskIdx >= primer.tasks.length; }

  function quizDone(primer, progress) {
    return primer.quiz.every(function (_, i) { return typeof progress.quiz[i] === 'number'; });
  }

  function isUnlocked(phase, primer, progress) {
    if (phase === 'quiz') return practiceDone(primer, progress);
    if (phase === 'recap') return practiceDone(primer, progress) && quizDone(primer, progress);
    return true;
  }

  function button(action, label, cls, data) {
    var attrs = Object.keys(data || {}).map(function (k) { return ' data-' + k + '="' + esc(data[k]) + '"'; }).join('');
    return '<button type="button" class="btn ' + cls + '" data-action="' + action + '"' + attrs + '>' + label + '</button>';
  }

  // `caption` replaces the picture's own words where it is not shown as a step of the practice.
  function figure(primer, done, caption) {
    var pic = AIPE.PrimerPictures.picture(primer.id, done);
    return '<figure class="basics-figure"><div class="basics-figure-scroll">' + pic.svg + '</div>' +
      '<figcaption>' + esc(caption || pic.caption) + '</figcaption></figure>';
  }

  // ---- List of Primers ----

  function cardStatus(primer, progress) {
    var started = progress.phase !== 'lesson' || progress.page > 0;
    if (started && progress.phase !== 'recap') {
      var where = progress.phase === 'lesson' ? 'page ' + (progress.page + 1)
        : progress.phase === 'practice' ? 'task ' + Math.min(progress.taskIdx + 1, primer.tasks.length) : 'quick check';
      return { label: 'Continue: ' + where, cls: 'btn-primary' };
    }
    return progress.done ? { label: 'Do it again', cls: 'btn-secondary' } : { label: 'Start', cls: 'btn-primary' };
  }

  function renderCard(primer) {
    var progress = progressOf(primer);
    var status = cardStatus(primer, progress);
    return '<article class="basics-card' + (progress.done ? ' is-done' : '') + '">' +
      '<div class="summary-top"><strong>' + primer.num + '. ' + esc(primer.title) + '</strong>' +
      (progress.done ? '<span class="pill pill-ok">' + AIPE.Icons.svg('check', 14) + ' Done</span>' : '<span class="muted">' + primer.minutes + ' min</span>') +
      '</div><p class="muted">' + esc(primer.summary) + '</p>' +
      button('basics-open-primer', status.label, status.cls + ' btn-sm', { primer: primer.id }) + '</article>';
  }

  function startEra0Button(label) {
    return careerStarted() ? '' : button('basics-start-era0', label, 'btn-secondary', {});
  }

  function renderList(container) {
    var doneCount = primers().filter(function (p) { return progressOf(p).done; }).length;
    container.innerHTML =
      '<div class="view-header"><div><h1 tabindex="-1" id="basics-heading">Learn the Basics</h1>' +
      '<p class="lead">New to all this? These six short lessons explain the words and tools the game uses, from zero. ' +
      'Nothing you type here can break anything.</p></div>' +
      '<div class="stat-chip">' + doneCount + ' of ' + primers().length + ' done</div></div>' +
      '<div class="basics-grid">' + primers().map(renderCard).join('') + '</div>' +
      '<div class="pane-actions mt-16">' + startEra0Button(doneCount === primers().length ? 'Start Era 0' : 'Skip to Era 0') + '</div>';
  }

  // ---- Phases of one Primer ----

  function renderLesson(primer, progress) {
    var page = primer.pages[progress.page];
    var isLast = progress.page === primer.pages.length - 1;
    var seen = {};
    return '<div class="basics-cols"><section class="panel basics-reading">' +
      '<div class="muted">Page ' + (progress.page + 1) + ' of ' + primer.pages.length + '</div>' +
      '<h2>' + esc(page.title) + '</h2>' +
      page.body.map(function (para) { return '<p>' + AIPE.BeginnerTerms.linkify(esc(para), seen) + '</p>'; }).join('') +
      '<div class="pane-actions mt-16">' +
      (progress.page > 0 ? button('basics-open-page', 'Back', 'btn-secondary', { page: progress.page - 1 }) : '') +
      (isLast ? button('basics-tab', 'Practice in the terminal', 'btn-primary', { phase: 'practice' })
        : button('basics-open-page', 'Next page', 'btn-primary', { page: progress.page + 1 })) +
      '</div></section>' +
      figure(primer, primer.tasks.length, WHOLE_PICTURE) + '</div>';
  }

  function renderLogEntry(entry) {
    return '<div class="basics-log-entry is-' + entry.kind + '">' +
      '<div class="mono"><span class="basics-sigil">$</span> ' + esc(entry.line) + '</div>' +
      (entry.output.length ? '<pre class="mono">' + esc(entry.output.join('\n')) + '</pre>' : '') +
      '<p>' + (entry.simulated ? '<span class="pill">Simulated: only exists in this game</span> ' : '') + esc(entry.message) + '</p></div>';
  }

  function renderPractice(primer, progress) {
    var s = session(primer, progress);
    var task = AIPE.PrimerEngine.currentTask(s);
    var steps = primer.tasks.map(function (t, i) {
      var state = i < progress.taskIdx ? 'is-done' : i === progress.taskIdx ? 'is-now' : '';
      return '<li class="' + state + '">' + esc(t.goal) + (state === 'is-done' ? ' <span class="basics-ok">Done</span>' : '') + '</li>';
    }).join('');
    var footer = task
      ? '<div class="basics-input"><label for="' + CMD_INPUT_ID + '" class="basics-sigil mono">$</label>' +
        '<input id="' + CMD_INPUT_ID + '" class="mono" type="text" aria-label="Type a command" placeholder="Type a command, then press Enter" ' +
        'autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" /></div>' +
        '<div class="pane-actions">' + button('basics-run', 'Run', 'btn-primary btn-sm') +
        button('basics-hint', 'Hint', 'btn-secondary btn-sm' + (AIPE.PrimerEngine.hintGlows(s) ? ' is-glowing' : '')) + '</div>'
      : '<div class="pane-actions">' + button('basics-tab', 'Go to the quick check', 'btn-primary', { phase: 'quiz' }) +
        button('basics-open-practice-again', 'Practice again', 'btn-secondary') + '</div>';
    return '<div class="basics-cols"><section class="basics-terminal">' +
      '<div class="basics-goal">' + (task
        ? '<span>Task ' + (progress.taskIdx + 1) + ' of ' + primer.tasks.length + '</span><strong>' + esc(task.goal) + '</strong>'
        : '<strong>All tasks done. Well done!</strong>') + '</div>' +
      '<div class="basics-log" id="basics-log" aria-live="polite">' +
      (ui.log.length ? ui.log.map(renderLogEntry).join('')
        : '<p>This is a pretend terminal. Type a command below and press Enter. Stuck? Press Hint and it is typed for you.</p>') +
      '</div>' + footer + '</section>' +
      '<div>' + figure(primer, progress.taskIdx) + '<ol class="basics-steps">' + steps + '</ol></div></div>';
  }

  function renderQuestion(primer, progress, q, qIdx) {
    var chosen = progress.quiz[qIdx];
    var answered = typeof chosen === 'number';
    var right = chosen === q.answer;
    var choices = q.choices.map(function (choice, i) {
      var mark = answered && i === chosen ? (right ? ' is-right' : ' is-wrong') : '';
      return '<button type="button" class="basics-choice' + mark + '" data-action="basics-answer" data-q="' + qIdx + '" data-choice="' + i + '"' +
        ' aria-pressed="' + (i === chosen) + '"' + (right ? ' disabled' : '') + '>' + esc(choice) + '</button>';
    }).join('');
    var feedback = !answered ? '' : '<div class="basics-feedback" role="status"><p><strong>' + (right ? 'Right.' : 'Not quite.') + '</strong> ' + esc(q.why) + '</p>' +
      (right ? '' : button('basics-open-page', 'Read page ' + (q.page + 1) + ' again', 'btn-secondary btn-sm', { page: q.page })) + '</div>';
    return '<section class="panel basics-question"><h3>' + (qIdx + 1) + '. ' + esc(q.q) + '</h3>' + choices + feedback + '</section>';
  }

  function renderQuiz(primer, progress) {
    return '<p class="lead">A few questions to check what stuck. A wrong answer costs nothing: you can try again or go on.</p>' +
      primer.quiz.map(function (q, i) { return renderQuestion(primer, progress, q, i); }).join('') +
      (quizDone(primer, progress) ? '<div class="pane-actions mt-16">' + button('basics-open-recap', 'Finish this lesson', 'btn-primary') + '</div>' : '');
  }

  function renderRecap(primer) {
    var next = primers()[primers().indexOf(primer) + 1];
    return '<div class="basics-cols"><section class="panel basics-reading"><h2>What you learned</h2>' +
      '<p><strong>' + esc(primer.recap.oneLine) + '</strong></p><ul>' +
      primer.recap.points.map(function (pt) { return '<li>' + esc(pt) + '</li>'; }).join('') + '</ul>' +
      '<p class="muted">Saved in your Career Codex, so you can look it up later.</p>' +
      '<div class="pane-actions mt-16">' +
      (next ? button('basics-open-primer', 'Next: ' + esc(next.title), 'btn-primary', { primer: next.id }) : '') +
      button('basics-list', 'All lessons', 'btn-secondary') + startEra0Button('Start Era 0') + '</div></section>' +
      figure(primer, primer.tasks.length, WHOLE_PICTURE) + '</div>';
  }

  function renderPrimer(container, primer) {
    var progress = progressOf(primer);
    var tabs = PHASES.map(function (ph) {
      var locked = !isUnlocked(ph.id, primer, progress);
      return '<button type="button" class="tab-btn' + (ph.id === progress.phase ? ' is-active' : '') + '" data-action="basics-tab" data-phase="' + ph.id + '"' +
        (ph.id === progress.phase ? ' aria-current="step"' : '') + (locked ? ' disabled' : '') + '>' + ph.label + '</button>';
    }).join('');
    var body = { lesson: renderLesson, practice: renderPractice, quiz: renderQuiz, recap: renderRecap }[progress.phase](primer, progress);
    container.innerHTML =
      '<div class="basics-head">' + button('basics-list', AIPE.Icons.svg('arrowLeft', 15) + ' All lessons', 'btn-ghost btn-sm') +
      '<h1 tabindex="-1" id="basics-heading">' + primer.num + '. ' + esc(primer.title) + '</h1></div>' +
      '<div class="tab-bar">' + tabs + '</div>' + body;
    var log = document.getElementById('basics-log');
    if (log) log.scrollTop = log.scrollHeight;
  }

  function render() {
    var container = document.getElementById('view-basics');
    if (!container) return;
    var primer = activePrimer();
    if (primer) renderPrimer(container, primer);
    else renderList(container);
  }

  function focusEl(id) {
    var el = document.getElementById(id);
    if (el && el.focus) el.focus({ preventScroll: true });
  }

  // Show a new page or phase from its top; the terminal gets the cursor right away.
  function renderFromTop() {
    render();
    var scroller = document.querySelector('#tool-drawer .tool-drawer-body');
    if (scroller) scroller.scrollTop = 0;
    var primer = activePrimer();
    var typing = primer && progressOf(primer).phase === 'practice' && !practiceDone(primer, progressOf(primer));
    focusEl(typing ? CMD_INPUT_ID : 'basics-heading');
  }

  function forgetTranscript() {
    ui.misses = 0;
    ui.log = [];
  }

  function showList() {
    ui.primerId = null;
    forgetTranscript();
    renderFromTop();
  }

  // Resume a Primer where the player stopped. A finished one starts over (its checkmark stays).
  function openPrimer(id) {
    var primer = AIPE.PrimerEngine.getPrimer(id);
    if (!primer) { showList(); return; }
    ui.primerId = id;
    forgetTranscript();
    if (progressOf(primer).phase === 'recap') {
      AIPE.State.savePrimerProgress(id, { phase: 'lesson', page: 0, taskIdx: 0, quiz: [] });
    }
    renderFromTop();
  }

  function goTo(patch) {
    AIPE.State.savePrimerProgress(ui.primerId, patch);
    renderFromTop();
  }

  function runCommand() {
    var primer = activePrimer();
    var input = document.getElementById(CMD_INPUT_ID);
    if (!primer || !input) return;
    var line = input.value;
    var result = AIPE.PrimerEngine.submit(session(primer, progressOf(primer)), line);
    if (result.kind === 'empty' || result.kind === 'finished') return;
    ui.misses = result.session.misses;
    if (result.kind === 'clear') {
      ui.log = [];
    } else {
      ui.log.push({ kind: result.kind, line: line, output: result.output, message: result.message, simulated: result.simulated });
    }
    if (result.kind === 'correct') {
      AIPE.State.savePrimerProgress(primer.id, { taskIdx: result.session.taskIdx });
      AIPE.Sound && AIPE.Sound.pass();
    }
    input.value = '';
    render();
    focusEl(CMD_INPUT_ID);
  }

  function typeHint() {
    var primer = activePrimer();
    var input = document.getElementById(CMD_INPUT_ID);
    if (!primer || !input) return;
    input.value = AIPE.PrimerEngine.hint(session(primer, progressOf(primer)));
    focusEl(CMD_INPUT_ID);
  }

  function answerQuestion(primer, qIdx, choice) {
    var quiz = progressOf(primer).quiz;
    for (var i = 0; i < primer.quiz.length; i++) if (quiz[i] === undefined) quiz[i] = null;
    quiz[qIdx] = choice;
    AIPE.State.savePrimerProgress(primer.id, { quiz: quiz });
    render();
  }

  function finishPrimer(primer) {
    if (!isUnlocked('recap', primer, progressOf(primer))) return;
    var result = AIPE.State.completePrimer(primer.id);
    if (result.xpGain && AIPE.toast) AIPE.toast('Lesson finished: +' + result.xpGain + ' XP', 'success');
    AIPE.Sound && AIPE.Sound.pass();
    goTo({ phase: 'recap' });
  }

  function handleAction(action, el) {
    var primer = activePrimer();
    if (action === 'basics-list') { showList(); return true; }
    if (action === 'basics-open-primer') { openPrimer(el.getAttribute('data-primer')); return true; }
    if (action === 'basics-start-era0') {
      AIPE.App.closeTool();
      AIPE.WorldView.handleAction('world-start-beginner');
      return true;
    }
    if (!primer || action.indexOf('basics-') !== 0) return false;
    if (action === 'basics-open-page') goTo({ phase: 'lesson', page: Number(el.getAttribute('data-page')) });
    else if (action === 'basics-open-recap') finishPrimer(primer);
    else if (action === 'basics-run') runCommand();
    else if (action === 'basics-hint') typeHint();
    else if (action === 'basics-answer') answerQuestion(primer, Number(el.getAttribute('data-q')), Number(el.getAttribute('data-choice')));
    else if (action === 'basics-open-practice-again') {
      forgetTranscript();
      goTo({ phase: 'practice', taskIdx: 0 });
    } else if (action === 'basics-tab') {
      var phase = el.getAttribute('data-phase');
      if (phase === 'recap') finishPrimer(primer);
      else if (isUnlocked(phase, primer, progressOf(primer))) goTo({ phase: phase });
    }
    return true;
  }

  function handleKey(e) {
    if (e.key !== 'Enter' || e.isComposing || !e.target || e.target.id !== CMD_INPUT_ID) return false;
    e.preventDefault();
    runCommand();
    return true;
  }

  AIPE.BasicsView = { render: showList, openPrimer: openPrimer, handleAction: handleAction, handleKey: handleKey };
})(typeof globalThis !== 'undefined' ? globalThis : window);
