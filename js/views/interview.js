(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var iState = {
    tab: 'mock', // 'mock' | 'lightning'
    filter: 'all', // 'all' | 'Concept' | 'Debugging' | 'Math' | 'Design' | 'Behavioral'
    queue: null, // array of interview objects
    idx: 0,
    revealed: false,
    checks: {},
    notes: '',
    timerSec: 120,
    timerId: null,
    // Lightning state
    ltRunning: false,
    ltFinished: false,
    ltCards: [],
    ltIdx: 0,
    ltScore: 0,
    ltCombo: 0,
    ltTimeLeft: 60,
    ltTimerId: null,
    ltLastFeedback: null
  };

  function stopMockTimer() {
    if (iState.timerId) {
      clearInterval(iState.timerId);
      iState.timerId = null;
    }
  }

  function stopLtTimer() {
    if (iState.ltTimerId) {
      clearInterval(iState.ltTimerId);
      iState.ltTimerId = null;
    }
  }

  function shuffle(arr) {
    var c = arr.slice();
    for (var i = c.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = c[i];
      c[i] = c[j];
      c[j] = t;
    }
    return c;
  }

  function startMockTimer() {
    stopMockTimer();
    iState.timerSec = 120;
    iState.timerId = setInterval(function () {
      if (iState.timerSec > 0) {
        iState.timerSec -= 1;
        var el = document.getElementById('int-mock-timer');
        if (el) {
          var m = Math.floor(iState.timerSec / 60);
          var s = iState.timerSec % 60;
          el.textContent = m + ':' + (s < 10 ? '0' : '') + s;
        }
      }
    }, 1000);
  }

  function getFilteredInterviews() {
    var all = AIPE.INTERVIEWS || [];
    if (iState.filter === 'all') return all;
    return all.filter(function (q) {
      return q.roundType === iState.filter;
    });
  }

  function ensureQueue() {
    if (!iState.queue) {
      iState.queue = getFilteredInterviews();
      iState.idx = 0;
    }
  }

  function startMockLoop() {
    var all = AIPE.INTERVIEWS || [];
    var pickByType = function (rt) {
      var pool = all.filter(function (x) {
        return x.roundType === rt;
      });
      return pool[Math.floor(Math.random() * pool.length)];
    };
    var loop = ['Design', 'Debugging', 'Math', 'Concept'].map(pickByType).filter(Boolean);
    iState.queue = loop;
    iState.idx = 0;
    iState.revealed = false;
    iState.checks = {};
    iState.notes = '';
    startMockTimer();
    render();
  }

  function startLightning() {
    stopMockTimer();
    stopLtTimer();
    iState.ltRunning = true;
    iState.ltFinished = false;
    iState.ltCards = shuffle(AIPE.LIGHTNING_CARDS || []).map(function (card) {
      var correctText = card.options[card.answer];
      var opts = shuffle(card.options);
      return {
        id: card.id,
        moduleId: card.moduleId,
        q: card.q,
        options: opts,
        answer: opts.indexOf(correctText)
      };
    });
    iState.ltIdx = 0;
    iState.ltScore = 0;
    iState.ltCombo = 0;
    iState.ltTimeLeft = 60;
    iState.ltLastFeedback = null;

    iState.ltTimerId = setInterval(function () {
      iState.ltTimeLeft -= 1;
      var tEl = document.getElementById('lt-timer-val');
      var bEl = document.getElementById('lt-timer-bar');
      if (tEl) tEl.textContent = iState.ltTimeLeft + 's';
      if (bEl) bEl.style.width = Math.max(0, Math.round((iState.ltTimeLeft / 60) * 100)) + '%';
      if (iState.ltTimeLeft <= 0) {
        finishLightning();
      }
    }, 1000);

    render();
  }

  function finishLightning() {
    stopLtTimer();
    iState.ltRunning = false;
    iState.ltFinished = true;
    var res = AIPE.State.recordLightningScore(iState.ltScore);
    if (res.rankRes && res.rankRes.rankedUp && AIPE.toast) {
      AIPE.Sound && AIPE.Sound.rankUp();
      AIPE.toast('Promoted to ' + res.rankRes.rank.title + '!', 'accent');
    }
    render();
  }

  function renderMock(container) {
    ensureQueue();
    var st = AIPE.State.get();
    var all = AIPE.INTERVIEWS || [];
    var practicedCount = all.filter(function (x) {
      return st.interviewScores[x.id] && st.interviewScores[x.id].bestPct >= 75;
    }).length;

    if (!iState.queue.length) iState.queue = all;
    if (iState.idx >= iState.queue.length) iState.idx = 0;
    var q = iState.queue[iState.idx];
    var m = Math.floor(iState.timerSec / 60);
    var s = iState.timerSec % 60;
    var timeStr = m + ':' + (s < 10 ? '0' : '') + s;

    var checkedCount = q.rubric.filter(function (_, ri) {
      return !!iState.checks[ri];
    }).length;
    var pct = Math.round((checkedCount / q.rubric.length) * 100);

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>Interview Arena &amp; Lightning Triage</h1>' +
      '<p class="lead">Practice all ' +
      all.length +
      ' official course interview questions under the 2-minute rule, or run a 60-second Lightning Triage blitz.</p>' +
      '</div>' +
      '<div class="header-actions">' +
      '<div class="stat-chip mono">' +
      AIPE.Icons.svg('mic', 15) +
      ' <span>' +
      practicedCount +
      ' / ' +
      all.length +
      ' Practiced (&gt;=75%)</span></div>' +
      '<button type="button" class="btn btn-accent" data-action="start-mock-loop">' +
      AIPE.Icons.svg('play', 15) +
      ' 4-Round Full Mock Loop</button>' +
      '</div></div>' +
      '<div class="tab-bar">' +
      '<button type="button" class="tab-btn is-active" data-action="int-tab" data-tab="mock">Mock Interviewer (' +
      all.length +
      ' Qs)</button>' +
      '<button type="button" class="tab-btn" data-action="int-tab" data-tab="lightning">Lightning Triage (60s Blitz · Best ' +
      st.lightningHighScore +
      ')</button>' +
      '</div>' +
      '<div class="toolbar">' +
      '<div class="filter-group">' +
      ['all', 'Concept', 'Debugging', 'Math', 'Design', 'Behavioral']
        .map(function (f) {
          return (
            '<button type="button" class="chip ' +
            (iState.filter === f ? 'is-active' : '') +
            '" data-action="int-filter" data-f="' +
            f +
            '">' +
            (f === 'all' ? 'All (' + all.length + ')' : f) +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      '<div class="mono muted">Prompt ' +
      (iState.idx + 1) +
      ' / ' +
      iState.queue.length +
      ' · Timer: <strong id="int-mock-timer">' +
      timeStr +
      '</strong> <button type="button" class="btn btn-ghost btn-sm" data-action="restart-timer">Reset 2:00</button></div>' +
      '</div>' +
      '<div class="panel quiz-stage">' +
      '<div class="q-type-tag mono">' +
      AIPE.esc(q.moduleId.toUpperCase() + ' · ' + q.roundType.toUpperCase() + ' ROUND') +
      '</div>' +
      '<h2 class="q-prompt">' +
      AIPE.esc(q.question) +
      '</h2>' +
      '<textarea id="int-notes-pad" class="input textarea mt-12" rows="4" placeholder="Outline your 2-minute spoken answer here (mechanism, proof command, numbers, fix)...">' +
      AIPE.esc(iState.notes) +
      '</textarea>' +
      (!iState.revealed
        ? '<div class="pane-actions mt-16">' +
          '<button type="button" class="btn btn-primary" data-action="reveal-answer">Reveal Model Answer &amp; Rubric</button>' +
          '<button type="button" class="btn btn-secondary" data-action="next-interview">Skip &rarr;</button>' +
          '</div>'
        : '<div class="model-answer-box mt-16">' +
          '<div class="block-label">MODEL ANSWER</div>' +
          '<p>' +
          AIPE.esc(q.modelAnswer) +
          '</p>' +
          '<div class="block-label mt-16">GRADE YOURSELF HONESTLY (' +
          checkedCount +
          ' / ' +
          q.rubric.length +
          ' = ' +
          pct +
          '%)</div>' +
          '<div class="rubric-list mt-8">' +
          q.rubric
            .map(function (r, ri) {
              return (
                '<label class="toggle-row">' +
                '<input type="checkbox" data-action="toggle-rubric" data-ridx="' +
                ri +
                '"' +
                (iState.checks[ri] ? ' checked' : '') +
                ' />' +
                '<span>' +
                AIPE.esc(r) +
                '</span></label>'
              );
            })
            .join('') +
          '</div>' +
          '<div class="pane-actions mt-16">' +
          '<button type="button" class="btn btn-primary" data-action="save-interview">Save Score (' +
          pct +
          '%) &amp; Next &rarr;</button>' +
          '</div></div>') +
      '</div>';
  }

  function renderLightning(container) {
    var st = AIPE.State.get();
    var body = '';

    if (iState.ltRunning) {
      var card = iState.ltCards[iState.ltIdx % iState.ltCards.length];
      var pctTime = Math.max(0, Math.round((iState.ltTimeLeft / 60) * 100));
      body =
        '<div class="panel quiz-stage">' +
        '<div class="quiz-topbar">' +
        '<div class="mono">SCORE: <strong>' +
        iState.ltScore +
        '</strong> · COMBO: <strong>x' +
        Math.max(1, iState.ltCombo) +
        '</strong></div>' +
        '<div class="mono">TIME: <strong id="lt-timer-val">' +
        iState.ltTimeLeft +
        's</strong></div>' +
        '</div>' +
        '<div class="progress-track"><div id="lt-timer-bar" class="progress-fill" style="width:' +
        pctTime +
        '%"></div></div>' +
        (iState.ltLastFeedback
          ? '<div class="mono muted mt-8">' + AIPE.esc(iState.ltLastFeedback) + '</div>'
          : '') +
        '<div class="q-type-tag mono mt-12">' +
        AIPE.esc(card.moduleId.toUpperCase() + ' · CARD #' + (iState.ltIdx + 1)) +
        '</div>' +
        '<h2 class="q-prompt">' +
        AIPE.esc(card.q) +
        '</h2>' +
        '<div class="options-stack mt-12">' +
        card.options
          .map(function (opt, i) {
            return (
              '<button type="button" class="opt-btn" data-action="lt-pick" data-idx="' +
              i +
              '"><span class="opt-key mono">' +
              (i + 1) +
              '</span><span>' +
              AIPE.esc(opt) +
              '</span></button>'
            );
          })
          .join('') +
        '</div>' +
        '<div class="mt-12"><button type="button" class="btn btn-ghost btn-sm" data-action="lt-stop">End Early</button></div>' +
        '</div>';
    } else if (iState.ltFinished) {
      body =
        '<div class="panel quiz-summary">' +
        '<h2>60-Second Blitz Complete</h2>' +
        '<div class="summary-metrics mt-16">' +
        '<div class="metric-box"><span class="metric-label">FINAL SCORE</span><span class="metric-val mono">' +
        iState.ltScore +
        '</span></div>' +
        '<div class="metric-box"><span class="metric-label">CARDS SEEN</span><span class="metric-val mono">' +
        iState.ltIdx +
        '</span></div>' +
        '<div class="metric-box"><span class="metric-label">HIGH SCORE</span><span class="metric-val mono">' +
        st.lightningHighScore +
        '</span></div>' +
        '</div>' +
        '<div class="pane-actions mt-16">' +
        '<button type="button" class="btn btn-primary" data-action="lt-start">Play Again</button>' +
        '</div></div>';
    } else {
      body =
        '<div class="panel quiz-summary">' +
        '<h2>Lightning Triage: 60-Second Rapid Fire</h2>' +
        '<p class="lead">52 self-check and metric flashcards across Modules 0-10. Correct streaks multiply points; mistakes burn 2% error budget.</p>' +
        '<div class="pane-actions mt-16">' +
        '<button type="button" class="btn btn-primary" data-action="lt-start">' +
        AIPE.Icons.svg('zap', 15) +
        ' Start 60s Blitz</button>' +
        '</div></div>';
    }

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>Interview Arena &amp; Lightning Triage</h1>' +
      '<p class="lead">High-speed reflex drill across every self-check question, formula, exit code, and command in the curriculum.</p>' +
      '</div>' +
      '<div class="header-actions">' +
      '<div class="stat-chip mono">' +
      AIPE.Icons.svg('trophy', 15) +
      ' <span>High Score: ' +
      st.lightningHighScore +
      '</span></div>' +
      '</div></div>' +
      '<div class="tab-bar">' +
      '<button type="button" class="tab-btn" data-action="int-tab" data-tab="mock">Mock Interviewer (' +
      (AIPE.INTERVIEWS || []).length +
      ' Qs)</button>' +
      '<button type="button" class="tab-btn is-active" data-action="int-tab" data-tab="lightning">Lightning Triage (60s Blitz)</button>' +
      '</div>' +
      body;
  }

  function handleAction(action, el) {
    if (action === 'int-tab') {
      stopMockTimer();
      stopLtTimer();
      iState.ltRunning = false;
      iState.tab = el.getAttribute('data-tab');
      if (iState.tab === 'mock') startMockTimer();
      render();
    } else if (action === 'int-filter') {
      iState.filter = el.getAttribute('data-f');
      iState.queue = getFilteredInterviews();
      iState.idx = 0;
      iState.revealed = false;
      iState.checks = {};
      iState.notes = '';
      startMockTimer();
      render();
    } else if (action === 'start-mock-loop') {
      startMockLoop();
    } else if (action === 'restart-timer') {
      startMockTimer();
      render();
    } else if (action === 'reveal-answer') {
      var pad = document.getElementById('int-notes-pad');
      if (pad) iState.notes = pad.value;
      iState.revealed = true;
      stopMockTimer();
      render();
    } else if (action === 'toggle-rubric') {
      var ri = parseInt(el.getAttribute('data-ridx'), 10);
      iState.checks[ri] = el.checked;
      render();
    } else if (action === 'save-interview') {
      var q = iState.queue[iState.idx];
      var hit = q.rubric.filter(function (_, r) {
        return !!iState.checks[r];
      }).length;
      var pct = Math.round((hit / q.rubric.length) * 100);
      AIPE.State.recordInterviewScore(q.id, pct);
      AIPE.Sound && AIPE.Sound.pass();
      iState.idx = (iState.idx + 1) % iState.queue.length;
      iState.revealed = false;
      iState.checks = {};
      iState.notes = '';
      startMockTimer();
      render();
    } else if (action === 'next-interview') {
      iState.idx = (iState.idx + 1) % iState.queue.length;
      iState.revealed = false;
      iState.checks = {};
      iState.notes = '';
      startMockTimer();
      render();
    } else if (action === 'lt-start') {
      startLightning();
    } else if (action === 'lt-stop') {
      finishLightning();
    } else if (action === 'lt-pick') {
      if (!iState.ltRunning) return;
      var card = iState.ltCards[iState.ltIdx % iState.ltCards.length];
      var chosen = parseInt(el.getAttribute('data-idx'), 10);
      if (chosen === card.answer) {
        iState.ltCombo += 1;
        var pts = 1 + Math.floor(iState.ltCombo / 3);
        iState.ltScore += pts;
        iState.ltLastFeedback = 'OK +' + pts + ' (Combo x' + iState.ltCombo + ')';
        AIPE.Sound && AIPE.Sound.pass();
      } else {
        iState.ltCombo = 0;
        iState.ltLastFeedback = 'MISS — Answer: ' + card.options[card.answer];
        AIPE.State.burnErrorBudget(2);
        AIPE.Sound && AIPE.Sound.fail();
      }
      iState.ltIdx += 1;
      render();
    }
  }

  function render() {
    var container = document.getElementById('view-interview');
    if (!container) return;
    if (iState.tab === 'lightning') renderLightning(container);
    else renderMock(container);
  }

  function handleKey(e) {
    if (iState.tab === 'lightning' && iState.ltRunning) {
      var k = e.key;
      if (k === '1' || k === '2' || k === '3' || k === '4') {
        var btn = document.querySelector('#view-interview button[data-action="lt-pick"][data-idx="' + (parseInt(k, 10) - 1) + '"]');
        if (btn) {
          e.preventDefault();
          handleAction('lt-pick', btn);
          return true;
        }
      }
    }
    return false;
  }

  AIPE.InterviewView = {
    render: render,
    handleAction: handleAction,
    handleKey: handleKey,
    openTab: function (tab) {
      stopMockTimer();
      stopLtTimer();
      iState.ltRunning = false;
      iState.tab = tab === 'lightning' ? 'lightning' : 'mock';
      if (iState.tab === 'mock') startMockTimer();
      render();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
