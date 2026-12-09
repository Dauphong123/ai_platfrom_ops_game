(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var state = {
    selectedModuleId: 'm0',
    mode: 'overview', // 'overview' | 'module' | 'quiz'
    quiz: null // { moduleId, questions, index, score, isCheckpoint, isWeakSpotRun, answeredCurrent, lastCorrect, orderPicked, orderPool }
  };

  function esc(s) {
    return AIPE.esc ? AIPE.esc(s) : String(s || '');
  }

  function rich(s) {
    return AIPE.Visuals && AIPE.Visuals.formatRich ? AIPE.Visuals.formatRich(s) : esc(s);
  }

  function getAllQuestions() {
    return []
      .concat(AIPE.QUESTIONS_M0_M3 || [])
      .concat(AIPE.QUESTIONS_M4_M6 || [])
      .concat(AIPE.QUESTIONS_M7_M10 || []);
  }

  function getQuestionsForModule(moduleId) {
    return getAllQuestions().filter(function (q) {
      return q.moduleId === moduleId;
    });
  }

  function shuffle(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function initChoiceOrder(q) {
    if (!q || (q.type !== 'choice' && q.type !== 'terminal') || !Array.isArray(q.options)) return [];
    return shuffle(q.options.map(function (_, idx) { return idx; }));
  }

  function initOrderQuestion(q) {
    var indexed = q.items.map(function (text, idx) {
      return { text: text, origIdx: idx };
    });
    return {
      pool: shuffle(indexed),
      picked: []
    };
  }

  function startQuiz(moduleId, opts) {
    opts = opts || {};
    var qs = opts.questions || getQuestionsForModule(moduleId);
    if (opts.shuffle !== false) qs = shuffle(qs);
    if (opts.limit && qs.length > opts.limit) qs = qs.slice(0, opts.limit);
    if (!qs.length) return;

    var first = qs[0];
    var orderState = first.type === 'order' ? initOrderQuestion(first) : { pool: [], picked: [] };

    state.selectedModuleId = moduleId || first.moduleId;
    state.mode = 'quiz';
    state.quiz = {
      moduleId: moduleId || first.moduleId,
      questions: qs,
      index: 0,
      score: 0,
      isCheckpoint: !!opts.isCheckpoint,
      isWeakSpotRun: !!opts.isWeakSpotRun,
      answered: false,
      lastCorrect: false,
      selectedChoice: null,
      numericInput: '',
      termInput: '',
      showTerminalHints: false,
      choiceOrder: initChoiceOrder(first),
      orderPool: orderState.pool,
      orderPicked: orderState.picked,
      results: []
    };

    if (opts.isCheckpoint) {
      AIPE.State.setPref('studyNotesVisible', false);
    }
    render();
  }

  function findModule(id) {
    var mods = AIPE.MODULES || [];
    for (var i = 0; i < mods.length; i++) {
      if (mods[i].id === id) return mods[i];
    }
    return mods[0];
  }

  function submitChoice(idx) {
    var qz = state.quiz;
    if (!qz || qz.answered) return;
    var q = qz.questions[qz.index];
    if (q.type !== 'choice' && q.type !== 'terminal') return;

    var ok = idx === q.answer;
    qz.selectedChoice = idx;
    finalizeAnswer(ok);
  }

  function extractDistinctiveTokens(q) {
    var stopwords = {
      this: 1, that: 1, with: 1, from: 1, into: 1, your: 1, when: 1, they: 1,
      them: 1, then: 1, than: 1, while: 1, under: 1, only: 1, every: 1, will: 1,
      have: 1, does: 1, not: 1, and: 1, for: 1, are: 1, the: 1, per: 1, all: 1
    };
    function toks(str) {
      return String(str || '')
        .toLowerCase()
        .replace(/(\d),(\d)/g, '$1$2')
        .replace(/[^a-z0-9_.\-/]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(function (w) { return w.length >= 3 && !stopwords[w]; });
    }
    var ansToks = toks(q.options[q.answer]);
    var otherSets = {};
    q.options.forEach(function (opt, i) {
      if (i !== q.answer) {
        toks(opt).forEach(function (w) { otherSets[w] = true; });
      }
    });
    var distinctive = ansToks.filter(function (w, idx) {
      return ansToks.indexOf(w) === idx && !otherSets[w];
    });
    return distinctive.length >= 2 ? distinctive : ansToks;
  }

  function gradeTerminalText(q, text) {
    var norm = String(text || '').toLowerCase().replace(/(\d),(\d)/g, '$1$2');
    var toks = extractDistinctiveTokens(q);
    var hits = 0;
    toks.forEach(function (t) {
      if (norm.indexOf(t) !== -1) hits += 1;
    });
    var need = Math.max(1, Math.min(2, Math.ceil(toks.length * 0.35)));
    return hits >= need;
  }

  function submitTerminalText() {
    var qz = state.quiz;
    if (!qz || qz.answered) return;
    var q = qz.questions[qz.index];
    if (q.type !== 'terminal') return;
    var el = document.getElementById('camp-term-input');
    var raw = el ? el.value.trim() : qz.termInput.trim();
    if (!raw) return;
    qz.termInput = raw;
    finalizeAnswer(gradeTerminalText(q, raw));
  }

  function submitNumeric() {
    var qz = state.quiz;
    if (!qz || qz.answered) return;
    var q = qz.questions[qz.index];
    var el = document.getElementById('camp-num-input');
    var raw = el ? el.value.trim() : qz.numericInput;
    if (!raw) return;
    var val = parseFloat(raw);
    if (isNaN(val)) return;
    qz.numericInput = raw;
    var ok = Math.abs(val - q.expected) <= (q.tolerance || 0);
    finalizeAnswer(ok);
  }

  function submitOrder() {
    var qz = state.quiz;
    if (!qz || qz.answered) return;
    var q = qz.questions[qz.index];
    if (qz.orderPicked.length !== q.items.length) return;
    var ok = qz.orderPicked.every(function (item, i) {
      return item.origIdx === i;
    });
    finalizeAnswer(ok);
  }

  function finalizeAnswer(isCorrect) {
    var qz = state.quiz;
    var q = qz.questions[qz.index];
    qz.answered = true;
    qz.lastCorrect = isCorrect;
    if (isCorrect) qz.score += 1;
    qz.results.push({ id: q.id, ok: isCorrect });

    var res = AIPE.State.recordModuleAnswer(q.moduleId, isCorrect, qz.isCheckpoint);
    if (isCorrect) {
      AIPE.Sound && AIPE.Sound.pass();
      var weakKey = 'q:' + q.id;
      if (AIPE.State.get().weakSpots[weakKey]) {
        var wkRes = AIPE.State.recordWeakHit(weakKey);
        if (wkRes.cleared && AIPE.toast) {
          AIPE.toast('Weak spot cleared after Box 3 mastery (+45 XP)', 'success');
        }
      }
    } else {
      AIPE.Sound && AIPE.Sound.fail();
      AIPE.State.recordWeakMiss('q', q.id, q.moduleId.toUpperCase() + ': ' + q.prompt.slice(0, 70));
    }

    if (res.rankRes && res.rankRes.rankedUp && AIPE.toast) {
      AIPE.Sound && AIPE.Sound.rankUp();
      AIPE.toast('Promoted to ' + res.rankRes.rank.title + '!', 'accent');
    }

    render();
  }

  function nextQuestion() {
    var qz = state.quiz;
    if (!qz) return;
    if (qz.index + 1 < qz.questions.length) {
      qz.index += 1;
      qz.answered = false;
      qz.lastCorrect = false;
      qz.selectedChoice = null;
      qz.numericInput = '';
      qz.termInput = '';
      qz.showTerminalHints = false;
      var q = qz.questions[qz.index];
      qz.choiceOrder = initChoiceOrder(q);
      if (q.type === 'order') {
        var o = initOrderQuestion(q);
        qz.orderPool = o.pool;
        qz.orderPicked = o.picked;
      } else {
        qz.orderPool = [];
        qz.orderPicked = [];
      }
      render();
    } else {
      // Quiz finished
      var pct = Math.round((qz.score / qz.questions.length) * 100);
      if (qz.isCheckpoint) {
        AIPE.State.recordModuleCheckpoint(qz.moduleId, pct);
      }
      qz.finished = true;
      qz.finalPct = pct;
      render();
    }
  }

  function renderOverview(container) {
    var st = AIPE.State.get();
    var mods = AIPE.MODULES || [];
    var passedCount = 0;
    mods.forEach(function (m) {
      if (st.moduleStats[m.id] && st.moduleStats[m.id].checkpointPassed) passedCount += 1;
    });

    var rowsHtml = mods
      .map(function (m) {
        var qs = getQuestionsForModule(m.id);
        var ms = st.moduleStats[m.id] || { answered: 0, correct: 0, bestCheckpointPct: 0, checkpointPassed: false };
        var accPct = ms.answered > 0 ? Math.round((ms.correct / ms.answered) * 100) : 0;
        var badge = ms.checkpointPassed
          ? '<span class="pill pill-ok">' + AIPE.Icons.svg('check', 13) + ' PASSED (' + ms.bestCheckpointPct + '%)</span>'
          : ms.bestCheckpointPct > 0
          ? '<span class="pill pill-warn">BEST ' + ms.bestCheckpointPct + '%</span>'
          : '<span class="pill pill-muted">' + qs.length + ' DRILLS</span>';

        return (
          '<button type="button" class="stack-row' +
          (m.id === state.selectedModuleId ? ' is-selected' : '') +
          '" data-action="open-module" data-mod="' +
          AIPE.esc(m.id) +
          '">' +
          '<div class="stack-row-left">' +
          '<span class="mod-code mono">' +
          AIPE.esc(m.code) +
          '</span>' +
          '<div class="stack-row-main">' +
          '<div class="stack-row-title">' +
          AIPE.esc(m.title) +
          '</div>' +
          '<div class="stack-row-meta">' +
          '<span>' +
          AIPE.esc(m.level || m.weeks) +
          '</span>' +
          '<span class="sep">/</span>' +
          '<span class="mono">' +
          AIPE.esc(m.repoFolder) +
          '</span>' +
          '</div>' +
          '</div>' +
          '</div>' +
          '<div class="stack-row-right">' +
          '<div class="mini-stat mono">' +
          (ms.answered > 0 ? accPct + '% acc (' + ms.correct + '/' + ms.answered + ')' : 'Not started') +
          '</div>' +
          badge +
          '<span class="row-arrow">' +
          AIPE.Icons.svg('chevron', 16) +
          '</span>' +
          '</div>' +
          '</button>'
        );
      })
      .join('');

    var selectedMod = findModule(state.selectedModuleId);
    var selectedQs = getQuestionsForModule(selectedMod.id);

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>11-Level Platform Stack</h1>' +
      '<p class="lead">Master every module from Level 1 Local Lab (Linux &amp; cgroups) up to Level 11 SEV-0 Armageddon (70B Serving &amp; On-Call Drills). Score 80%+ on a No-Notes Checkpoint to clear each level.</p>' +
      '</div>' +
      '<div class="header-actions">' +
      '<div class="stat-chip mono">' +
      AIPE.Icons.svg('layers', 15) +
      ' <span>' +
      passedCount +
      ' / ' +
      mods.length +
      ' Checkpoints Cleared</span>' +
      '</div>' +
      '<button type="button" class="btn btn-primary" data-action="start-full-sprint">' +
      AIPE.Icons.svg('zap', 15) +
      ' Cross-Module Exam (15 Qs)' +
      '</button>' +
      '</div>' +
      '</div>' +
      '<div class="split-workbench">' +
      '<div class="stack-list" role="list">' +
      rowsHtml +
      '</div>' +
      '<aside class="inspector-pane">' +
      '<div class="pane-head">' +
      '<span class="mono mod-code">' +
      AIPE.esc(selectedMod.code) +
      ' · ' +
      AIPE.esc(selectedMod.level || selectedMod.weeks) +
      '</span>' +
      '<h2>' +
      AIPE.esc(selectedMod.title) +
      '</h2>' +
      '<p class="muted">' +
      AIPE.esc(selectedMod.goal) +
      '</p>' +
      '</div>' +
      '<div class="pane-block">' +
      '<div class="block-label">CAPSTONE PIECE</div>' +
      '<div class="code-strip mono">' +
      AIPE.esc(selectedMod.capstonePiece) +
      '</div>' +
      '</div>' +
      '<div class="pane-block">' +
      '<div class="block-label">CORE TAKEAWAYS</div>' +
      '<ul class="bullet-list">' +
      selectedMod.keyTakeaways
        .slice(0, 4)
        .map(function (t) {
          return '<li>' + AIPE.esc(t) + '</li>';
        })
        .join('') +
      '</ul>' +
      '</div>' +
      '<div class="pane-actions">' +
      '<button type="button" class="btn btn-primary" data-action="enter-module" data-mod="' +
      AIPE.esc(selectedMod.id) +
      '">' +
      AIPE.Icons.svg('book', 15) +
      ' Open Module Console (' +
      selectedQs.length +
      ' Qs)' +
      '</button>' +
      '<button type="button" class="btn btn-accent" data-action="start-checkpoint" data-mod="' +
      AIPE.esc(selectedMod.id) +
      '">' +
      AIPE.Icons.svg('shield', 15) +
      ' Checkpoint Exam (No Notes)' +
      '</button>' +
      '</div>' +
      '</aside>' +
      '</div>';
  }

  function renderModuleConsole(container) {
    var mod = findModule(state.selectedModuleId);
    var qs = getQuestionsForModule(mod.id);
    var st = AIPE.State.get();
    var ms = st.moduleStats[mod.id] || { answered: 0, correct: 0, bestCheckpointPct: 0, checkpointPassed: false };

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="back-overview">' +
      '&larr; All 11 Modules' +
      '</button>' +
      '<h1>' +
      AIPE.esc(mod.code + ': ' + mod.title) +
      '</h1>' +
      '<p class="lead">' +
      AIPE.esc(mod.goal) +
      '</p>' +
      '</div>' +
      '<div class="header-actions">' +
      '<button type="button" class="btn btn-secondary" data-action="start-drill" data-mod="' +
      AIPE.esc(mod.id) +
      '">' +
      AIPE.Icons.svg('play', 15) +
      ' Drill All ' +
      qs.length +
      ' Questions</button>' +
      '<button type="button" class="btn btn-primary" data-action="start-checkpoint" data-mod="' +
      AIPE.esc(mod.id) +
      '">' +
      AIPE.Icons.svg('shield', 15) +
      ' No-Notes Checkpoint Exam</button>' +
      '</div>' +
      '</div>' +
      '<div class="module-console-grid">' +
      '<section class="panel">' +
      '<h3>Key Field Notes &amp; Invariants</h3>' +
      '<ul class="bullet-list">' +
      mod.keyTakeaways
        .map(function (t) {
          return '<li>' + AIPE.esc(t) + '</li>';
        })
        .join('') +
      '</ul>' +
      '<div class="block-label mt-16">ESSENTIAL FORMULAS &amp; COMMANDS</div>' +
      '<pre class="term-block">' +
      mod.formulasOrCommands.map(AIPE.esc).join('\n') +
      '</pre>' +
      '</section>' +
      '<section class="panel">' +
      '<h3>Hands-On Labs (' +
      AIPE.esc(mod.level || mod.weeks) +
      ')</h3>' +
      '<table class="data-table">' +
      '<thead><tr><th>Lab</th><th>What It Proves</th><th>Time</th></tr></thead>' +
      '<tbody>' +
      mod.labs
        .map(function (l) {
          return (
            '<tr><td><strong>' +
            AIPE.esc(l.name) +
            '</strong></td><td>' +
            AIPE.esc(l.proves) +
            '</td><td class="mono">' +
            AIPE.esc(l.time) +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table>' +
      '<div class="block-label mt-16">PASS CHECKPOINT CRITERIA</div>' +
      '<ul class="check-list">' +
      mod.checkpoint
        .map(function (c) {
          return (
            '<li>' +
            AIPE.Icons.svg(ms.checkpointPassed ? 'check' : 'arrowRight', 14) +
            ' <span>' +
            AIPE.esc(c) +
            '</span></li>'
          );
        })
        .join('') +
      '</ul>' +
      '</section>' +
      '</div>';
  }

  function renderQuiz(container) {
    var qz = state.quiz;
    var mod = findModule(qz.moduleId);
    var st = AIPE.State.get();
    var showNotes = !qz.isCheckpoint && st.prefs.studyNotesVisible;

    if (qz.finished) {
      var passed = qz.finalPct >= 80;
      container.innerHTML =
        '<div class="panel quiz-summary">' +
        '<div class="summary-top">' +
        '<div>' +
        '<h2>' +
        (qz.isCheckpoint ? 'Checkpoint Exam Complete' : 'Drill Session Complete') +
        '</h2>' +
        '<p class="muted">' +
        AIPE.esc(mod.code + ' · ' + mod.title) +
        '</p>' +
        '</div>' +
        '<span class="pill ' +
        (passed ? 'pill-ok' : 'pill-warn') +
        '">' +
        (passed ? 'PASS >= 80%' : 'NEEDS REVIEW (< 80%)') +
        '</span>' +
        '</div>' +
        '<div class="summary-metrics">' +
        '<div class="metric-box"><span class="metric-label">SCORE</span><span class="metric-val mono">' +
        qz.score +
        ' / ' +
        qz.questions.length +
        '</span></div>' +
        '<div class="metric-box"><span class="metric-label">ACCURACY</span><span class="metric-val mono">' +
        qz.finalPct +
        '%</span></div>' +
        '<div class="metric-box"><span class="metric-label">WEAK SPOTS LOGGED</span><span class="metric-val mono">' +
        qz.results.filter(function (r) {
          return !r.ok;
        }).length +
        '</span></div>' +
        '</div>' +
        '<div class="pane-actions mt-16">' +
        '<button type="button" class="btn btn-primary" data-action="back-overview">Back to Platform Stack</button>' +
        '<button type="button" class="btn btn-secondary" data-action="retry-quiz">Retry Session</button>' +
        '</div>' +
        '</div>';
      return;
    }

    var q = qz.questions[qz.index];
    var qMod = findModule(q.moduleId);
    var notesDrawer = showNotes
      ? '<details class="study-drawer"><summary>' +
        AIPE.Icons.svg('book', 14) +
        ' Field Brief: ' +
        AIPE.esc(qMod.code) +
        ' Notes</summary><ul class="bullet-list">' +
        qMod.keyTakeaways
          .slice(0, 4)
          .map(function (t) {
            return '<li>' + AIPE.esc(t) + '</li>';
          })
          .join('') +
        '</ul></details>'
      : '';

    var bodyHtml = '';
    if (q.terminal) {
      bodyHtml += '<pre class="term-block">' + AIPE.esc(q.terminal) + '</pre>';
    }

    if (q.type === 'terminal' && !qz.showTerminalHints && !qz.answered) {
      bodyHtml +=
        '<div class="pager-term-diag mt-12">' +
        '<div class="summary-top"><strong>Hands-On Terminal Diagnosis</strong>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="camp-toggle-hints">Show Multiple-Choice Hints</button>' +
        '</div>' +
        '<div class="chat-input-row mt-8">' +
        '<input id="camp-term-input" type="text" class="input" placeholder="Diagnose what this command output proves (mechanism + key metric/flag)..." value="' +
        esc(qz.termInput) +
        '" />' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="submit-terminal-text">Verify Diagnosis</button>' +
        '</div>' +
        '</div>';
    } else if (q.type === 'choice' || q.type === 'terminal') {
      var letters = ['A', 'B', 'C', 'D'];
      if (q.type === 'terminal' && !qz.answered) {
        bodyHtml +=
          '<div class="summary-top mb-12"><span class="muted">Multiple-Choice Hint Mode</span>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="camp-toggle-hints">Back to Free-Text Terminal</button></div>';
      }
      var choiceOrder = (qz.choiceOrder && qz.choiceOrder.length === q.options.length)
        ? qz.choiceOrder
        : q.options.map(function (_, idx) { return idx; });
      bodyHtml +=
        '<div class="options-stack">' +
        choiceOrder
          .map(function (origIdx, displayIdx) {
            var opt = q.options[origIdx];
            var cls = 'opt-btn';
            if (qz.answered) {
              if (origIdx === q.answer) cls += ' is-correct';
              else if (origIdx === qz.selectedChoice) cls += ' is-wrong';
            }
            return (
              '<button type="button" class="' +
              cls +
              '" data-action="pick-choice" data-idx="' +
              origIdx +
              '"' +
              (qz.answered ? ' disabled' : '') +
              '>' +
              '<span class="opt-key mono">' +
              letters[displayIdx] +
              '</span>' +
              '<span class="opt-text">' +
              rich(opt) +
              '</span>' +
              '</button>'
            );
          })
          .join('') +
        '</div>';
    } else if (q.type === 'numeric') {
      bodyHtml +=
        '<div class="numeric-entry">' +
        '<input id="camp-num-input" class="input mono" type="number" step="any" placeholder="Enter value..." value="' +
        AIPE.esc(qz.numericInput) +
        '"' +
        (qz.answered ? ' disabled' : '') +
        ' />' +
        '<span class="unit-badge mono">' +
        AIPE.esc(q.unit || '') +
        '</span>' +
        (qz.answered
          ? ''
          : '<button type="button" class="btn btn-primary" data-action="submit-numeric">Verify Answer</button>') +
        '</div>';
    } else if (q.type === 'order') {
      bodyHtml +=
        '<div class="order-workbench">' +
        '<div class="order-col">' +
        '<div class="block-label">AVAILABLE STEPS (CLICK TO PLACE IN ORDER)</div>' +
        '<div class="order-list">' +
        (qz.orderPool.length === 0
          ? '<div class="empty-slot">All steps placed. Submit or click a placed step to remove it.</div>'
          : qz.orderPool
              .map(function (item, idx) {
                return (
                  '<button type="button" class="order-chip" data-action="order-add" data-pool-idx="' +
                  idx +
                  '"' +
                  (qz.answered ? ' disabled' : '') +
                  '>' +
                  AIPE.Icons.svg('arrowRight', 13) +
                  ' <span>' +
                  AIPE.esc(item.text) +
                  '</span></button>'
                );
              })
              .join('')) +
        '</div></div>' +
        '<div class="order-col">' +
        '<div class="block-label">YOUR SEQUENCE (' +
        qz.orderPicked.length +
        ' / ' +
        q.items.length +
        ')</div>' +
        '<div class="order-list">' +
        (qz.orderPicked.length === 0
          ? '<div class="empty-slot">Click steps on the left in chronological / priority order.</div>'
          : qz.orderPicked
              .map(function (item, idx) {
                var cls = 'order-chip is-placed';
                if (qz.answered) {
                  cls += item.origIdx === idx ? ' is-correct' : ' is-wrong';
                }
                return (
                  '<button type="button" class="' +
                  cls +
                  '" data-action="order-remove" data-pick-idx="' +
                  idx +
                  '"' +
                  (qz.answered ? ' disabled' : '') +
                  '>' +
                  '<span class="mono step-num">' +
                  (idx + 1) +
                  '.</span> <span>' +
                  AIPE.esc(item.text) +
                  '</span></button>'
                );
              })
              .join('')) +
        '</div>' +
        (!qz.answered
          ? '<div class="pane-actions mt-12">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="order-reset">Reset</button>' +
            '<button type="button" class="btn btn-primary" data-action="submit-order"' +
            (qz.orderPicked.length < q.items.length ? ' disabled' : '') +
            '>Lock Sequence</button>' +
            '</div>'
          : '') +
        '</div></div>';
    }

    var feedbackHtml = '';
    if (qz.answered) {
      feedbackHtml =
        '<div class="feedback-banner ' +
        (qz.lastCorrect ? 'is-ok' : 'is-err') +
        '">' +
        '<div class="fb-head">' +
        AIPE.Icons.svg(qz.lastCorrect ? 'check' : 'x', 16) +
        '<strong>' +
        (qz.lastCorrect
          ? 'Verified'
          : q.type === 'numeric'
          ? 'Expected: ' + q.expected + ' ' + (q.unit || '')
          : q.type === 'terminal'
          ? 'Expected Answer: ' + q.options[q.answer]
          : 'Incorrect — logged to Codex Weak Spots') +
        '</strong>' +
        '</div>' +
        '<p>' +
        rich(q.explanation) +
        '</p>' +
        '<div class="mt-12"><button type="button" class="btn btn-primary" data-action="next-question">' +
        (qz.index + 1 < qz.questions.length ? 'Next Question (Enter)' : 'Finish & View Score') +
        '</button></div>' +
        '</div>';
    }

    var pctDone = Math.round(((qz.index + (qz.answered ? 1 : 0)) / qz.questions.length) * 100);

    container.innerHTML =
      '<div class="quiz-topbar">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="back-overview">&larr; Exit Session</button>' +
      '<div class="quiz-meta mono">' +
      (qz.isCheckpoint ? '<span class="pill pill-warn">NO-NOTES CHECKPOINT</span> ' : '') +
      '<span>' +
      AIPE.esc(qMod.code) +
      ' · Q ' +
      (qz.index + 1) +
      ' / ' +
      qz.questions.length +
      '</span> · <span>Score: ' +
      qz.score +
      '</span>' +
      '</div>' +
      '</div>' +
      '<div class="progress-track"><div class="progress-fill" style="width:' +
      pctDone +
      '%"></div></div>' +
      notesDrawer +
      '<div class="panel quiz-stage">' +
      '<div class="q-type-tag mono">' +
      AIPE.esc(q.type.toUpperCase()) +
      '</div>' +
      '<h2 class="q-prompt">' +
      rich(q.prompt) +
      '</h2>' +
      bodyHtml +
      feedbackHtml +
      '</div>';

    if (q.type === 'numeric' && !qz.answered) {
      var ni = document.getElementById('camp-num-input');
      if (ni) ni.focus();
    } else if (q.type === 'terminal' && !qz.showTerminalHints && !qz.answered) {
      var ti = document.getElementById('camp-term-input');
      if (ti) ti.focus();
    }
  }

  function handleAction(action, el) {
    if (action === 'open-module') {
      state.selectedModuleId = el.getAttribute('data-mod');
      render();
    } else if (action === 'enter-module') {
      state.selectedModuleId = el.getAttribute('data-mod');
      state.mode = 'module';
      render();
    } else if (action === 'back-overview') {
      state.mode = 'overview';
      state.quiz = null;
      render();
    } else if (action === 'start-drill') {
      startQuiz(el.getAttribute('data-mod'), { isCheckpoint: false });
    } else if (action === 'start-checkpoint') {
      startQuiz(el.getAttribute('data-mod'), { isCheckpoint: true });
    } else if (action === 'start-full-sprint') {
      startQuiz('m0', { questions: shuffle(getAllQuestions()), limit: 15, isCheckpoint: false });
    } else if (action === 'pick-choice') {
      submitChoice(parseInt(el.getAttribute('data-idx'), 10));
    } else if (action === 'submit-terminal-text') {
      submitTerminalText();
    } else if (action === 'camp-toggle-hints') {
      if (state.quiz) {
        state.quiz.showTerminalHints = !state.quiz.showTerminalHints;
        render();
      }
    } else if (action === 'submit-numeric') {
      submitNumeric();
    } else if (action === 'order-add') {
      var pIdx = parseInt(el.getAttribute('data-pool-idx'), 10);
      var item = state.quiz.orderPool.splice(pIdx, 1)[0];
      if (item) state.quiz.orderPicked.push(item);
      AIPE.Sound && AIPE.Sound.click();
      render();
    } else if (action === 'order-remove') {
      var kIdx = parseInt(el.getAttribute('data-pick-idx'), 10);
      var removed = state.quiz.orderPicked.splice(kIdx, 1)[0];
      if (removed) state.quiz.orderPool.push(removed);
      AIPE.Sound && AIPE.Sound.click();
      render();
    } else if (action === 'order-reset') {
      var q = state.quiz.questions[state.quiz.index];
      var resetO = initOrderQuestion(q);
      state.quiz.orderPool = resetO.pool;
      state.quiz.orderPicked = resetO.picked;
      render();
    } else if (action === 'submit-order') {
      submitOrder();
    } else if (action === 'next-question') {
      nextQuestion();
    } else if (action === 'retry-quiz') {
      var prev = state.quiz;
      startQuiz(prev.moduleId, { questions: prev.questions, isCheckpoint: prev.isCheckpoint });
    }
  }

  function render() {
    var container = document.getElementById('view-campaign');
    if (!container) return;
    if (state.mode === 'quiz' && state.quiz) renderQuiz(container);
    else if (state.mode === 'module') renderModuleConsole(container);
    else renderOverview(container);
  }

  function handleInput(target) {
    if (!state.quiz || !target) return;
    if (target.id === 'camp-term-input') {
      state.quiz.termInput = target.value;
    } else if (target.id === 'camp-num-input') {
      state.quiz.numericInput = target.value;
    }
  }

  function handleKey(e) {
    if (state.mode !== 'quiz' || !state.quiz || state.quiz.finished) return false;
    var qz = state.quiz;
    var q = qz.questions[qz.index];
    if (qz.answered && e.key === 'Enter') {
      e.preventDefault();
      nextQuestion();
      return true;
    }
    if (!qz.answered && q.type === 'terminal' && !qz.showTerminalHints) {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitTerminalText();
        return true;
      }
      return false;
    }
    if (!qz.answered && (q.type === 'choice' || (q.type === 'terminal' && qz.showTerminalHints))) {
      var k = e.key.toUpperCase();
      var map = { A: 0, '1': 0, B: 1, '2': 1, C: 2, '3': 2, D: 3, '4': 3 };
      if (Object.prototype.hasOwnProperty.call(map, k) && map[k] < q.options.length) {
        e.preventDefault();
        var origPick = (qz.choiceOrder && qz.choiceOrder.length === q.options.length) ? qz.choiceOrder[map[k]] : map[k];
        submitChoice(origPick);
        return true;
      }
    }
    if (!qz.answered && q.type === 'numeric' && e.key === 'Enter') {
      e.preventDefault();
      submitNumeric();
      return true;
    }
    return false;
  }

  AIPE.CampaignView = {
    render: render,
    handleAction: handleAction,
    handleInput: handleInput,
    handleKey: handleKey,
    openModule: function (modId, startCheckpoint) {
      if (modId) state.selectedModuleId = modId;
      if (startCheckpoint) {
        startQuiz(state.selectedModuleId, { isCheckpoint: true });
      } else {
        state.mode = modId ? 'module' : 'overview';
        state.quiz = null;
        render();
      }
    },
    startSingleQuestion: function (qObj) {
      startQuiz(qObj.moduleId, { questions: [qObj], shuffle: false, isWeakSpotRun: true });
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
