(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var cState = { activeId: null, answers: {}, result: null, showHint: false };

  function esc(s) {
    return AIPE.esc ? AIPE.esc(s) : String(s == null ? '' : s);
  }

  function activeLab() {
    return cState.activeId ? AIPE.CodeLabEngine.getLab(cState.activeId) : null;
  }

  function renderList(container) {
    var st = AIPE.State.get();
    var labs = AIPE.CODE_LABS || [];
    var cards = labs
      .map(function (lab) {
        var rec = st.codeLabs[lab.id];
        var done = rec && rec.passed;
        return (
          '<div class="panel mt-12"><div class="summary-top"><strong>' + esc(lab.title) + '</strong>' +
          '<span class="pill ' + (done ? 'pill-ok' : 'pill-muted') + ' mono">' + (done ? 'Passed' : 'Not yet') + '</span></div>' +
          '<p class="lead">' + esc(lab.goal) + '</p>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="codelab-open-lab" data-lab="' + esc(lab.id) + '">' +
          (done ? 'Replay' : 'Start') + ' lab</button></div>'
        );
      })
      .join('');
    container.innerHTML =
      '<div class="view-header"><div><h1>Code Labs</h1>' +
      '<p class="lead">Fill in the blanks of the proxy service code. Each answer is checked offline against a fake upstream: no network, no Python runtime. Optional practice, never needed to advance an Era.</p></div></div>' +
      cards;
  }

  function slotRows(lab) {
    return lab.slots
      .map(function (slot) {
        var res = cState.result && cState.result.slots.filter(function (x) { return x.id === slot.id; })[0];
        var val = cState.answers[slot.id] || '';
        return (
          '<label class="code-lab-slot"><span class="mono">' + esc(slot.label) + '</span>' +
          '<input type="text" class="input mono" maxlength="200" data-codelab-slot="' + esc(slot.id) + '" placeholder="' + esc(slot.placeholder) + '" value="' + esc(val) + '" />' +
          (res ? '<span class="pill ' + (res.ok ? 'pill-ok' : 'pill-err') + '">' + esc(res.message) + '</span>' : '') +
          '</label>'
        );
      })
      .join('');
  }

  function resultPanel() {
    var r = cState.result;
    if (!r) return '';
    var head = r.passed ? '<strong class="pill pill-ok">Lab passed</strong>' : '<strong class="pill pill-err">Not yet: fix the marked slots</strong>';
    var findings = r.findings.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');
    var stats = r.stats.map(function (f) { return '<li class="mono">' + esc(f) + '</li>'; }).join('');
    var xp = r.xpGain ? '<p class="mono">+' + r.xpGain + ' XP</p>' : '';
    return '<div class="panel mt-12">' + head + xp + (findings ? '<ul>' + findings + '</ul>' : '') + (stats ? '<ul>' + stats + '</ul>' : '') + '</div>';
  }

  function previewText() {
    var lab = activeLab();
    return lab ? AIPE.CodeLabEngine.renderCode(lab, cState.answers) : '';
  }

  function renderLab(container, lab) {
    container.innerHTML =
      '<div class="view-header"><div><h1>' + esc(lab.title) + '</h1><p class="lead">' + esc(lab.goal) + '</p></div>' +
      '<div class="header-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="codelab-back">&larr; All Code Labs</button></div></div>' +
      '<pre class="code-lab-preview mono" id="codelab-preview">' + esc(previewText()) + '</pre>' +
      '<div class="code-lab-slots">' + slotRows(lab) + '</div>' +
      '<div class="header-actions mt-12"><button type="button" class="btn btn-primary" data-action="codelab-check">Run checks</button>' +
      '<button type="button" class="btn btn-ghost" data-action="codelab-hint">Hint</button></div>' +
      (cState.showHint ? '<p class="lab-hint lead mt-12">' + esc(lab.hint) + '</p>' : '') +
      resultPanel();
  }

  function render() {
    var container = document.getElementById('view-codelab');
    if (!container) return;
    var lab = activeLab();
    if (lab) renderLab(container, lab);
    else renderList(container);
  }

  function openLab(id) {
    if (!AIPE.CodeLabEngine.getLab(id)) return;
    cState = { activeId: id, answers: {}, result: null, showHint: false };
    render();
  }

  function check() {
    var lab = activeLab();
    if (!lab) return;
    var rec = AIPE.State.get().codeLabs[lab.id];
    var res = AIPE.CodeLabEngine.checkLab(lab, cState.answers, (rec ? rec.attempts : 0) + 1);
    var saved = AIPE.State.recordCodeLabResult(lab.id, res.passed);
    res.xpGain = saved ? saved.xpGain : 0;
    cState.result = res;
    render();
    AIPE.App && AIPE.App.updateHud && AIPE.App.updateHud();
  }

  function handleAction(action, el) {
    if (action === 'codelab-open-lab') openLab(el.getAttribute('data-lab'));
    else if (action === 'codelab-back') {
      cState = { activeId: null, answers: {}, result: null, showHint: false };
      render();
    } else if (action === 'codelab-check') check();
    else if (action === 'codelab-hint') {
      cState.showHint = true;
      render();
    }
  }

  // Typing updates state and the live code preview without re-rendering, so the input keeps focus.
  function handleInput(el) {
    var slot = el.getAttribute('data-codelab-slot');
    if (!slot) return;
    cState.answers[slot] = el.value;
    var pre = document.getElementById('codelab-preview');
    if (pre) pre.textContent = previewText();
  }

  AIPE.CodeLabView = { render: render, handleAction: handleAction, handleInput: handleInput, openLab: openLab };
})(typeof globalThis !== 'undefined' ? globalThis : window);
