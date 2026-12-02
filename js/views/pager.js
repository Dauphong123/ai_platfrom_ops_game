(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var pState = {
    filter: 'all', // 'all' | 'drill' | 'casefile'
    blindMode: false,
    active: null,
    timerTick: null
  };

  function esc(s) {
    return AIPE.esc ? AIPE.esc(s) : String(s || '');
  }

  function isSimCmd(cmd) {
    return !!(AIPE.SimulatedClis && AIPE.SimulatedClis.isSimulated(cmd));
  }

  // Small tag after an invented teaching CLI so players do not hunt for a binary that does not exist.
  function simTag(cmd) {
    return isSimCmd(cmd) ? ' <span class="sim-cli-tag" title="Simulated teaching CLI: no real-world binary">simulated</span>' : '';
  }

  function rich(s) {
    return AIPE.Visuals && AIPE.Visuals.formatRich ? AIPE.Visuals.formatRich(s) : esc(s);
  }

  function icon(name, size) {
    return AIPE.Icons && AIPE.Icons.svg ? AIPE.Icons.svg(name, size || 16) : '';
  }

  function shuffleInts(n) {
    var arr = [];
    for (var i = 0; i < n; i++) arr.push(i);
    for (var j = arr.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var t = arr[j];
      arr[j] = arr[k];
      arr[k] = t;
    }
    return arr;
  }

  function formatSec(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function stopTimer() {
    if (pState.timerTick) {
      clearInterval(pState.timerTick);
      pState.timerTick = null;
    }
  }

  function buildInitialControlValues(lab) {
    var vals = {};
    if (!lab || !lab.controls) return vals;
    lab.controls.forEach(function (c) {
      vals[c.key] = c.initial;
    });
    return vals;
  }

  function launchIncident(incId, forceBlind) {
    stopTimer();
    var all = AIPE.INCIDENTS || [];
    var inc = all.find(function (x) {
      return x.id === incId;
    });
    if (!inc) return;
    if (typeof forceBlind === 'boolean') pState.blindMode = forceBlind;

    var lab = AIPE.PagerLabs && AIPE.PagerLabs.getLab ? AIPE.PagerLabs.getLab(inc.id) : null;
    var prevItems = (lab && lab.preventionItems) || [];

    pState.active = {
      inc: inc,
      lab: lab,
      phase: 1,
      startTs: Date.now(),
      elapsedSec: 0,
      // Phase 1
      pinnedMetrics: [],
      pickedLever: null,
      symptomText: '',
      symptomPts: 0,
      symptomFeedback: '',
      // Phase 2
      cliInput: '',
      termClearIdx: 0,
      runLog: [],
      ranIds: {},
      cmdOrder: shuffleInts((inc.commands || []).length),
      targetedCount: 0,
      noisyCount: 0,
      hypPts: 0,
      // Phase 3
      pickedHopId: null,
      citedEvidence: [],
      causeInput: '',
      showHints: false,
      diagFeedback: '',
      evidencePts: 0,
      // Phase 4
      ctrlValues: buildInitialControlValues(lab),
      patchResult: null,
      verifyRan: false,
      verifyOutput: '',
      fixPts: 0,
      fixFeedback: '',
      // Phase 5
      runbookDraft: '',
      prevOrder: shuffleInts(prevItems.length),
      pickedPrevIds: [],
      prevPts: 0,
      prevFeedback: '',
      xpGain: 0
    };

    AIPE.Sound && AIPE.Sound.pager();

    pState.timerTick = setInterval(function () {
      if (!pState.active || pState.active.phase === 6) return;
      pState.active.elapsedSec = Math.floor((Date.now() - pState.active.startTs) / 1000);
      var tEl = document.getElementById('pager-live-timer');
      if (tEl) tEl.textContent = formatSec(pState.active.elapsedSec) + ' / 20:00';
    }, 1000);

    render();
  }

  function launchRandomBlind() {
    var all = AIPE.INCIDENTS || [];
    var st = AIPE.State.get();
    var unseen = all.filter(function (inc) {
      var sc = st.incidentScores[inc.id];
      return !sc || !sc.blindSolved;
    });
    var pool = unseen.length ? unseen : all;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) launchIncident(pick.id, true);
  }

  function computeHypPoints(act) {
    if (act.targetedCount >= 2 && act.noisyCount <= 1) return 2;
    if (act.runLog.length >= 1) return 1;
    return 0;
  }

  function renderDirectory(container) {
    stopTimer();
    var st = AIPE.State.get();
    var all = AIPE.INCIDENTS || [];
    var drillCount = all.filter(function (x) { return x.category === 'drill'; }).length;
    var caseCount = all.filter(function (x) { return x.category === 'casefile'; }).length;
    var filtered = all.filter(function (inc) {
      if (pState.filter === 'all') return true;
      return inc.category === pState.filter;
    });
    var solved8Plus = all.filter(function (inc) {
      var r = st.incidentScores[inc.id];
      return r && r.bestScore >= 8;
    }).length;

    var rows = filtered
      .map(function (inc) {
        var sc = st.incidentScores[inc.id];
        var label = pState.blindMode ? inc.blindCode : inc.drillNumber + ' · ' + inc.title;
        var badge = sc
          ? sc.bestScore >= 8
            ? '<span class="pill pill-ok">' + sc.bestScore + '/10 PASS' + (sc.blindSolved ? ' · BLIND' : '') + '</span>'
            : '<span class="pill pill-warn">' + sc.bestScore + '/10</span>'
          : '<span class="pill pill-muted">UNTRIED</span>';

        return (
          '<div class="incident-row">' +
          '<div class="inc-main">' +
          '<div class="inc-top">' +
          '<span class="sev-badge ' +
          (inc.severity === 'SEV-1' ? 'is-sev1' : 'is-sev2') +
          ' mono">' +
          esc(inc.severity) +
          '</span>' +
          '<strong>' +
          esc(label) +
          '</strong>' +
          '<span class="mono muted">' +
          esc(pState.blindMode ? 'BLIND DRILL' : inc.moduleRef) +
          '</span>' +
          '</div>' +
          '<div class="inc-alert">' +
          rich(inc.pagerAlert) +
          '</div>' +
          '</div>' +
          '<div class="inc-actions">' +
          badge +
          '<button type="button" class="btn btn-primary btn-sm" data-action="start-inc" data-id="' +
          esc(inc.id) +
          '">Respond</button>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>Incident Labs</h1>' +
      '<p class="lead">Triage live telemetry, run CLI probes in the terminal, isolate the failing hop, diagnose the mechanism in your own words, patch configs, and verify recovery across all ' +
      all.length + ' Incident Labs.</p>' +
      '</div>' +
      '<div class="header-actions">' +
      '<div class="stat-chip mono">' +
      icon('pager', 15) +
      ' <span>' +
      solved8Plus +
      ' / ' +
      all.length +
      ' Mastered (&gt;=8/10)</span>' +
      '</div>' +
      '<button type="button" class="btn btn-accent" data-action="random-blind">' +
      icon('zap', 15) +
      ' Random Unseen Blind Drill</button>' +
      '</div>' +
      '</div>' +
      '<div class="toolbar">' +
      '<div class="filter-group">' +
      '<button type="button" class="chip ' +
      (pState.filter === 'all' ? 'is-active' : '') +
      '" data-action="set-filter" data-filter="all">All (' +
      all.length +
      ')</button>' +
      '<button type="button" class="chip ' +
      (pState.filter === 'drill' ? 'is-active' : '') +
      '" data-action="set-filter" data-filter="drill">' + drillCount + ' Official Drills</button>' +
      '<button type="button" class="chip ' +
      (pState.filter === 'casefile' ? 'is-active' : '') +
      '" data-action="set-filter" data-filter="casefile">' + caseCount + ' Case Files</button>' +
      '</div>' +
      '<button type="button" class="chip ' +
      (pState.blindMode ? 'is-active' : '') +
      '" data-action="toggle-blind">' +
      icon(pState.blindMode ? 'eyeOff' : 'eye', 14) +
      ' Blind Mode: ' +
      (pState.blindMode ? 'ON (Titles Hidden)' : 'OFF') +
      '</button>' +
      '</div>' +
      '<div class="incident-list">' +
      rows +
      '</div>';
  }

  function renderPathSvg(inc, interactive, pickedHopId, revealBad) {
    var nodes = inc.hops;
    var stepX = 136;
    var startX = 18;
    var svgW = 700;
    var svgH = 92;

    var parts = ['<svg class="path-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" role="img" aria-label="Request path hops">'];
    nodes.forEach(function (hop, i) {
      var x = startX + i * stepX;
      var y = 18;
      var w = 114;
      var h = 52;
      if (i < nodes.length - 1) {
        parts.push(
          '<line x1="' +
            (x + w) +
            '" y1="' +
            (y + h / 2) +
            '" x2="' +
            (x + stepX) +
            '" y2="' +
            (y + h / 2) +
            '" class="path-edge"></line>'
        );
      }
      var cls = 'path-node';
      if (revealBad && hop.id === inc.badHopId) cls += ' is-bad-reveal';
      else if (pickedHopId === hop.id) cls += ' is-picked';
      else if (hop.status === 'crit' && !pState.blindMode && !interactive) cls += ' is-crit';

      parts.push(
        '<g class="' +
          cls +
          '"' +
          (interactive ? ' data-action="pick-hop" data-hop="' + esc(hop.id) + '" style="cursor:pointer"' : '') +
          '>' +
          '<rect x="' +
          x +
          '" y="' +
          y +
          '" width="' +
          w +
          '" height="' +
          h +
          '" rx="6"></rect>' +
          '<text x="' +
          (x + w / 2) +
          '" y="' +
          (y + 30) +
          '" text-anchor="middle" class="path-label">' +
          esc(hop.label) +
          '</text>' +
          '</g>'
      );
    });
    parts.push('</svg>');
    return parts.join('');
  }

  function renderDiffHtml(diffLines) {
    return (diffLines || [])
      .map(function (ln) {
        var cls = ln.type === 'del' ? 'pager-diff-del' : ln.type === 'add' ? 'pager-diff-add' : 'pager-diff-ctx';
        return '<div class="' + cls + '">' + esc(ln.text) + '</div>';
      })
      .join('');
  }

  function renderActive(container) {
    var act = pState.active;
    var inc = act.inc;
    var lab = act.lab || { file: 'platform/k8s/service.yaml', controls: [], causeHintTags: [], preventionItems: [] };
    var headerTitle = pState.blindMode
      ? inc.blindCode + ' · BLIND INCIDENT RESPONSE'
      : inc.drillNumber + ' · ' + inc.title;

    var stepLabels = [
      '1. Triage & Stabilize',
      '2. CLI Investigation',
      '3. Hop & Root Cause',
      '4. Patch & Verify',
      '5. Blameless Postmortem'
    ];
    var stepper =
      '<div class="step-bar">' +
      stepLabels
        .map(function (lbl, i) {
          var sNum = i + 1;
          var cls = 'step-item mono';
          if (act.phase > sNum) cls += ' is-done';
          else if (act.phase === sNum) cls += ' is-current';
          return '<div class="' + cls + '">' + esc(lbl) + '</div>';
        })
        .join('') +
      '</div>';

    var recovered = !!(act.patchResult && act.patchResult.fixed);
    var snapHtml =
      '<div class="snap-grid">' +
      inc.metricsSnapshot
        .map(function (m, idx) {
          var isPinned = act.pinnedMetrics.indexOf(idx) !== -1;
          var clickable = act.phase === 1;
          var valText = recovered && lab.recoveredMetrics && lab.recoveredMetrics[idx] ? lab.recoveredMetrics[idx] : m.value;
          var cls = 'snap-cell';
          if (recovered) cls += ' is-recovered';
          else if (m.alert) cls += ' is-alert';
          if (clickable) cls += ' is-clickable';
          if (isPinned) cls += ' is-pinned';

          var attrs = clickable
            ? ' role="button" tabindex="0" data-action="pager-pin-metric" data-midx="' + idx + '"'
            : '';

          return (
            '<div class="' + cls + '"' + attrs + '>' +
            '<span class="snap-lbl">' +
            esc(m.label) +
            (isPinned ? ' · PINNED' : '') +
            '</span>' +
            '<span class="snap-val mono">' +
            esc(valText) +
            '</span></div>'
          );
        })
        .join('') +
      '</div>';

    var phaseBody = '';

    if (act.phase === 1) {
      var levers = (AIPE.PagerLabs && AIPE.PagerLabs.LEVERS) || [];
      var canCommitP1 = !!(act.pickedLever && (act.symptomText.trim().length >= 8 || act.pinnedMetrics.length > 0));
      phaseBody =
        '<div class="panel">' +
        '<h3>Step 1: Pin Alerting Signals &amp; Stop the Bleeding</h3>' +
        '<p class="muted">Click any alerting telemetry tiles above to pin them to your incident header, choose an immediate non-destructive stabilization action, and state the symptom with scope/numbers.</p>' +
        '<div class="mt-12"><strong>A. Telemetry Signal Board</strong> ' +
        '<span class="muted">(Pinned: ' + act.pinnedMetrics.length + ' tile(s))</span>' +
        '</div>' +
        '<div class="mt-16"><strong>B. Immediate Stabilization Lever</strong></div>' +
        '<div class="pager-lever-grid mt-8">' +
        levers.map(function (lv) {
          var sel = act.pickedLever === lv.id;
          return (
            '<button type="button" class="pager-lever-btn' + (sel ? ' is-selected' : '') +
            '" data-action="pager-pick-lever" data-lever="' + esc(lv.id) + '">' +
            '<strong>' + esc(lv.label) + '</strong>' +
            '<span class="muted">' + esc(lv.desc) + '</span>' +
            '</button>'
          );
        }).join('') +
        '</div>' +
        '<div class="mt-16">' +
        '<div class="summary-top"><strong>C. Incident Status Statement</strong>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="pager-fill-symptom">Auto-fill from Pinned Signals</button>' +
        '</div>' +
        '<textarea id="pager-symptom-input" class="input textarea mt-8" rows="2" placeholder="State rate, time/scope, and protection taken (e.g. tokenizer crashing with exit 137 6x in 20m despite 38.4 GiB free node RAM; scaling headroom while triaging)">' +
        esc(act.symptomText) +
        '</textarea>' +
        '</div>' +
        '<div class="pane-actions mt-16">' +
        '<button type="button" id="pager-commit-p1" class="btn btn-primary" data-action="pager-commit-p1"' +
        (canCommitP1 ? '' : ' disabled') +
        '>Lock Triage &amp; Open CLI Terminal &rarr;</button>' +
        '</div>' +
        '</div>';
    } else if (act.phase === 2) {
      var cmdButtons = act.cmdOrder
        .map(function (origIdx) {
          var c = inc.commands[origIdx];
          if (!c) return '';
          var already = !!act.ranIds[c.id];
          return (
            '<button type="button" class="cmd-btn mono ' +
            (already ? 'is-ran' : '') +
            '" data-action="run-cmd" data-cid="' +
            esc(c.id) +
            '">' +
            icon('terminal', 15) +
            ' <span>' +
            esc(c.cmd) +
            '</span>' + simTag(c.cmd) + '</button>'
          );
        })
        .join('');

      var visibleLogs = act.runLog.slice(act.termClearIdx || 0);
      var termOut = visibleLogs.length
        ? visibleLogs
            .map(function (entry) {
              return '$ ' + entry.cmd + '\n' + entry.output;
            })
            .join('\n\n')
        : '# Type a Linux/Kubernetes/GPU command below (e.g. describe pod, nvidia-smi, help) or click a probe on the left.\n# Prioritize high-signal probes; avoid spamming unrelated noise.';

      var evEntries = act.runLog.filter(function (e) { return e.id && e.tier !== 'noisy'; });

      phaseBody =
        '<div class="panel">' +
        '<h3>Step 2: Live War Room Investigation Terminal</h3>' +
        '<p class="muted">Run targeted commands against the cluster by typing CLI probes below or clicking probes on the left to collect proof.</p>' +
        '<div class="cmd-workbench mt-12">' +
        '<div class="cmd-deck">' +
        cmdButtons +
        '</div>' +
        '<div class="pager-term-col">' +
        '<pre id="pager-cli-output" class="term-block term-tall">' +
        esc(termOut) +
        '</pre>' +
        '<div class="chat-input-row mt-8">' +
        '<input id="pager-cli-input" type="text" class="input mono" placeholder="Type CLI probe (e.g. kubectl describe, nvidia-smi, curl, help)..." value="' + esc(act.cliInput) + '" />' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="pager-run-cli">Run</button>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '<div class="pager-evidence-board mt-12">' +
        '<strong>Captured Evidence Board (' + evEntries.length + ')</strong>' +
        (evEntries.length
          ? '<div class="pager-ev-row mt-8">' +
            evEntries.map(function (e) {
              return '<span class="pager-ev-chip mono">' + icon('check', 13) + ' ' + esc(e.cmd) + simTag(e.cmd) + '</span>';
            }).join('') +
            '</div>'
          : '<div class="muted mt-4">No evidence captured yet. Run at least 1 diagnostic command.</div>') +
        '</div>' +
        '<div class="pane-actions mt-16">' +
        '<button type="button" class="btn btn-primary" data-action="goto-p3"' +
        (act.runLog.length === 0 ? ' disabled' : '') +
        '>Proceed to Topology &amp; Diagnosis (' +
        act.runLog.length +
        ' checks run) &rarr;</button>' +
        '</div></div>';
    } else if (act.phase === 3) {
      var usableEvs = act.runLog.filter(function (e) { return e.id; });
      var liveDiag = AIPE.PagerLabs
        ? AIPE.PagerLabs.evaluateDiagnosis(inc, lab, act.causeInput)
        : { ok: false, feedback: '' };
      var canConfirmP3 = !!(act.pickedHopId && act.causeInput.trim().length >= 8);

      phaseBody =
        '<div class="panel">' +
        '<h3>Step 3: Pinpoint First Bad Hop &amp; Diagnose Root Cause</h3>' +
        '<p class="muted">Click the FIRST hop along the request path where metrics degrade, cite evidence you collected, and explain the technical root cause in your own words.</p>' +
        '<div class="path-box mt-12">' +
        renderPathSvg(inc, true, act.pickedHopId, false) +
        '</div>' +
        '<div class="mono muted mt-8">Selected First Bad Hop: <strong>' +
        esc(act.pickedHopId || 'None yet — click a hop node above') +
        '</strong></div>' +
        (usableEvs.length
          ? '<div class="mt-16"><strong>Cite Evidence from Terminal</strong><div class="probe-btn-row mt-8">' +
            usableEvs.map(function (e) {
              var cited = act.citedEvidence.indexOf(e.id) !== -1;
              return (
                '<button type="button" class="probe-cmd-btn mono' + (cited ? ' is-active' : '') +
                '" data-action="pager-cite-ev" data-cid="' + esc(e.id) + '">' +
                esc(e.cmd) + simTag(e.cmd) +
                '</button>'
              );
            }).join('') +
            '</div></div>'
          : '') +
        '<div class="mt-16">' +
        '<div class="summary-top"><strong>Root Cause Explanation (Why did this fail?)</strong>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="pager-toggle-hints">' +
        (act.showHints ? 'Hide Signal Hints' : 'Show Signal Hints') +
        '</button></div>' +
        (act.showHints && lab.causeHintTags && lab.causeHintTags.length
          ? '<div class="probe-btn-row mt-8">' +
            lab.causeHintTags.map(function (t) {
              return '<span class="pill pill-accent mono">' + esc(t) + '</span>';
            }).join('') +
            '</div>'
          : '') +
        '<textarea id="pager-cause-input" class="input textarea mt-8" rows="3" placeholder="Explain the exact mechanism (component + limit/config + observed error/signal)...">' +
        esc(act.causeInput) +
        '</textarea>' +
        '<div id="pager-diag-live" class="muted mt-4" style="font-size:0.84rem;">' +
        (act.causeInput.trim().length > 0 ? esc(liveDiag.feedback) : 'Enter the technical mechanism before advancing.') +
        '</div>' +
        '</div>' +
        '<div class="pane-actions mt-16">' +
        '<button type="button" id="pager-confirm-p3" class="btn btn-primary" data-action="confirm-p3"' +
        (canConfirmP3 ? '' : ' disabled') +
        '>Confirm Diagnosis &amp; Open Fix Editor &rarr;</button>' +
        '</div></div>';
    } else if (act.phase === 4) {
      var previewEval = AIPE.PagerLabs
        ? AIPE.PagerLabs.evaluatePatch(lab, act.ctrlValues)
        : { diffLines: [], fixed: false };

      var ctrlsHtml = (lab.controls || []).map(function (c) {
        var val = act.ctrlValues[c.key];
        if (c.kind === 'select') {
          return (
            '<div class="pager-ctrl-row">' +
            '<label for="pctrl-' + esc(c.key) + '"><strong>' + esc(c.label) + '</strong></label>' +
            '<select id="pctrl-' + esc(c.key) + '" class="input" data-action="pager-ctrl-change" data-key="' + esc(c.key) + '">' +
            c.options.map(function (o) {
              return '<option value="' + esc(o.value) + '"' + (val === o.value ? ' selected' : '') + '>' + esc(o.label) + '</option>';
            }).join('') +
            '</select></div>'
          );
        }
        if (c.kind === 'number') {
          return (
            '<div class="pager-ctrl-row">' +
            '<label for="pctrl-' + esc(c.key) + '"><strong>' + esc(c.label) + '</strong></label>' +
            '<div class="pager-num-wrap">' +
            '<input id="pctrl-' + esc(c.key) + '" type="number" class="input mono" data-action="pager-ctrl-change" data-key="' + esc(c.key) +
            '" min="' + c.min + '" max="' + c.max + '" step="' + c.step + '" value="' + esc(val) + '" />' +
            (c.unit ? '<span class="unit-badge mono">' + esc(c.unit) + '</span>' : '') +
            '</div></div>'
          );
        }
        return (
          '<label class="toggle-row">' +
          '<input type="checkbox" data-action="pager-ctrl-change" data-key="' + esc(c.key) + '"' + (val ? ' checked' : '') + ' />' +
          '<span><strong>' + esc(c.label) + '</strong></span>' +
          '</label>'
        );
      }).join('');

      var verifyHtml = '';
      if (act.patchResult) {
        verifyHtml =
          '<div class="feedback-banner ' + (act.patchResult.fixed ? 'is-ok' : 'is-err') + ' mt-12">' +
          '<div class="fb-head">' + icon(act.patchResult.fixed ? 'check' : 'alert', 16) +
          '<strong>' + esc(act.patchResult.feedback) + '</strong></div>' +
          '</div>' +
          '<div class="pager-verify-box mt-12">' +
          '<div class="summary-top"><strong>Post-Fix Measurement Check</strong>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="pager-run-verify">' +
          icon('terminal', 15) + ' Run Verification Check</button>' +
          '</div>' +
          '<div class="code-strip mono mt-8">$ ' + esc(lab.verifyCmd || '') + simTag(lab.verifyCmd) + '</div>' +
          (act.verifyRan
            ? '<pre class="term-block mt-8">' + esc(act.verifyOutput) + '</pre>'
            : '<div class="muted mt-4">Click "Run Verification Check" to measure post-patch cluster health before closing remediation.</div>') +
          '</div>';
      }

      phaseBody =
        '<div class="panel">' +
        '<h3>Step 4: Live Cluster Remediation &amp; Verification (' + esc(lab.file) + ')</h3>' +
        '<p class="muted">Apply the ONE targeted fix needed without touching unrelated/decoy controls, apply it to the live cluster, then verify by measurement.</p>' +
        '<div class="pager-remediation-grid mt-12">' +
        '<div class="pager-ctrl-stack">' + ctrlsHtml + '</div>' +
        '<div>' +
        '<div class="block-label">STAGED MANIFEST / CONFIG DIFF (' + esc(lab.file) + ')</div>' +
        '<div id="pager-diff-box" class="pager-diff-box mono mt-4">' +
        renderDiffHtml(previewEval.diffLines) +
        '</div>' +
        '<div class="pane-actions mt-12">' +
        '<button type="button" class="btn btn-primary" data-action="pager-apply-fix">Apply Fix to Live Cluster</button>' +
        '</div>' +
        '</div>' +
        '</div>' +
        verifyHtml +
        '<div class="pane-actions mt-16">' +
        '<button type="button" class="btn btn-primary" data-action="pager-commit-p4"' +
        (act.patchResult ? '' : ' disabled') +
        '>Proceed to Blameless Postmortem &rarr;</button>' +
        '</div></div>';
    } else if (act.phase === 5) {
      var prevItems = lab.preventionItems || [];
      var canPublish = act.pickedPrevIds.length >= 1 && act.runbookDraft.trim().length >= 10;

      phaseBody =
        '<div class="panel">' +
        '<h3>Step 5: Blameless Postmortem &amp; Guardrail PR</h3>' +
        '<p class="muted">Write the docs/runbook.md entry and select the 3 systemic safeguards (runbook + automated test/policy + alert) with zero blame.</p>' +
        '<div class="mt-12"><strong>1. docs/runbook.md Entry</strong></div>' +
        '<textarea id="pager-runbook-input" class="input textarea mt-8" rows="2" placeholder="Record diagnostic command sequence & fix verification rule...">' +
        esc(act.runbookDraft) +
        '</textarea>' +
        '<div class="mt-16"><strong>2. Select Follow-Up PR Actions</strong></div>' +
        '<div class="pager-prev-grid mt-8">' +
        act.prevOrder.map(function (origIdx) {
          var item = prevItems[origIdx];
          if (!item) return '';
          var picked = act.pickedPrevIds.indexOf(item.id) !== -1;
          return (
            '<button type="button" class="pager-prev-card' + (picked ? ' is-selected' : '') +
            '" data-action="pager-toggle-prev" data-pid="' + esc(item.id) + '">' +
            '<span class="pager-prev-check mono">' + (picked ? icon('check', 15) : '+') + '</span>' +
            '<span>' + esc(item.text) + '</span>' +
            '</button>'
          );
        }).join('') +
        '</div>' +
        '<div class="pane-actions mt-16">' +
        '<button type="button" id="pager-commit-p5" class="btn btn-primary" data-action="pager-commit-p5"' +
        (canPublish ? '' : ' disabled') +
        '>Publish Blameless Postmortem &amp; Score</button>' +
        '</div></div>';
    } else {
      var total = act.symptomPts + act.hypPts + act.evidencePts + act.fixPts + act.prevPts;
      var pass = total >= 8;
      var rows = [
        { k: '1. Symptom & Stabilize', s: act.symptomPts, note: act.symptomFeedback },
        {
          k: '2. CLI Hypotheses',
          s: act.hypPts,
          note: act.targetedCount + ' targeted checks run, ' + act.noisyCount + ' noisy checks'
        },
        {
          k: '3. Topology & Root Cause',
          s: act.evidencePts,
          note: 'First bad hop: ' + inc.badHopId + ' — ' + inc.phase3Cause.explanation
        },
        { k: '4. Patch & Verify', s: act.fixPts, note: act.fixFeedback },
        { k: '5. Blameless Prevention', s: act.prevPts, note: act.prevFeedback }
      ];

      phaseBody =
        '<div class="panel quiz-summary">' +
        '<div class="summary-top">' +
        '<div>' +
        '<h2>' +
        esc(inc.drillNumber + ': ' + inc.title) +
        '</h2>' +
        '<p class="muted">Completed in ' +
        formatSec(act.elapsedSec) +
        ' (20:00 cap) · +' +
        act.xpGain +
        ' XP</p>' +
        '</div>' +
        '<span class="pill ' +
        (pass ? 'pill-ok' : 'pill-warn') +
        '">' +
        total +
        ' / 10 — ' +
        (pass ? 'PASS (>=8)' : 'REVIEW (<8)') +
        '</span>' +
        '</div>' +
        '<div class="path-box mt-12">' +
        renderPathSvg(inc, false, act.pickedHopId, true) +
        '</div>' +
        '<table class="data-table mt-16">' +
        '<thead><tr><th>Rubric Axis</th><th>Score</th><th>Debrief</th></tr></thead>' +
        '<tbody>' +
        rows
          .map(function (r) {
            return (
              '<tr><td><strong>' +
              esc(r.k) +
              '</strong></td><td class="mono">' +
              r.s +
              ' / 2</td><td>' +
              rich(r.note) +
              '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table>' +
        '<div class="pane-actions mt-16">' +
        '<button type="button" class="btn btn-primary" data-action="exit-inc">All Incidents</button>' +
        '<button type="button" class="btn btn-accent" data-action="random-blind">Next Random Blind Drill</button>' +
        '</div></div>';
    }

    container.innerHTML =
      '<div class="quiz-topbar">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="exit-inc">&larr; Abort / Incidents</button>' +
      '<div class="quiz-meta mono">' +
      '<span class="sev-badge ' +
      (inc.severity === 'SEV-1' ? 'is-sev1' : 'is-sev2') +
      '">' +
      esc(inc.severity) +
      '</span> ' +
      '<span id="pager-live-timer">' +
      formatSec(act.elapsedSec) +
      ' / 20:00</span>' +
      '</div>' +
      '</div>' +
      '<div class="panel mb-12">' +
      '<div class="inc-brief-head"><h2>' +
      esc(headerTitle) +
      '</h2></div>' +
      '<p class="alert-quote">' +
      rich(inc.pagerAlert) +
      '</p>' +
      snapHtml +
      '</div>' +
      stepper +
      phaseBody;
  }

  function runCliCommand(rawInput) {
    var act = pState.active;
    if (!act || act.phase !== 2) return;
    var trimmed = String(rawInput || '').trim();
    if (!trimmed) return;
    act.cliInput = '';

    var m = AIPE.PagerLabs
      ? AIPE.PagerLabs.matchCommand(act.inc, trimmed)
      : { kind: 'unknown', query: trimmed };

    if (m.kind === 'clear') {
      act.termClearIdx = act.runLog.length;
      render();
      return;
    }
    if (m.kind === 'help') {
      var listText = (act.inc.commands || []).map(function (c) { return '  ' + c.cmd + (isSimCmd(c.cmd) ? '  (simulated)' : ''); }).join('\n');
      act.runLog.push({
        cmd: trimmed,
        output: 'Available diagnostic probes for this incident:\n' + listText + '\n(You can type partial substrings like "describe", "nvidia-smi", "memory.events", or click a probe button.)'
      });
      render();
      return;
    }
    if (m.kind === 'matched' && m.cmdObj) {
      var cmdObj = m.cmdObj;
      if (!act.ranIds[cmdObj.id]) {
        act.ranIds[cmdObj.id] = true;
        if (cmdObj.tier === 'targeted') act.targetedCount += 1;
        else if (cmdObj.tier === 'noisy') act.noisyCount += 1;
      }
      act.runLog.push(cmdObj);
      AIPE.Sound && AIPE.Sound.click();
      render();
      var outEl = document.getElementById('pager-cli-output');
      if (outEl) outEl.scrollTop = outEl.scrollHeight;
      var cliEl = document.getElementById('pager-cli-input');
      if (cliEl) cliEl.focus();
      return;
    }

    act.runLog.push({
      cmd: trimmed,
      output: 'bash: ' + trimmed + ': command not recognized for this incident trace. Type "help" or run a probe on the left.'
    });
    render();
    var out2 = document.getElementById('pager-cli-output');
    if (out2) out2.scrollTop = out2.scrollHeight;
    var cli2 = document.getElementById('pager-cli-input');
    if (cli2) cli2.focus();
  }

  function handleAction(action, el) {
    var act = pState.active;

    if (action === 'set-filter') {
      pState.filter = el.getAttribute('data-filter');
      render();
    } else if (action === 'toggle-blind') {
      pState.blindMode = !pState.blindMode;
      render();
    } else if (action === 'start-inc') {
      launchIncident(el.getAttribute('data-id'));
    } else if (action === 'random-blind') {
      launchRandomBlind();
    } else if (action === 'exit-inc') {
      stopTimer();
      pState.active = null;
      render();
    } else if (!act) {
      return;
    } else if (action === 'pager-pin-metric') {
      var mi = parseInt(el.getAttribute('data-midx'), 10);
      if (!isNaN(mi)) {
        var pos = act.pinnedMetrics.indexOf(mi);
        if (pos === -1) act.pinnedMetrics.push(mi);
        else act.pinnedMetrics.splice(pos, 1);
        AIPE.Sound && AIPE.Sound.click();
        render();
      }
    } else if (action === 'pager-pick-lever') {
      act.pickedLever = el.getAttribute('data-lever');
      AIPE.Sound && AIPE.Sound.click();
      render();
    } else if (action === 'pager-fill-symptom') {
      var snaps = act.inc.metricsSnapshot || [];
      var targetIdx = act.pinnedMetrics.length
        ? act.pinnedMetrics
        : snaps.map(function (m, i) { return m.alert ? i : -1; }).filter(function (i) { return i >= 0; });
      if (!act.pinnedMetrics.length) act.pinnedMetrics = targetIdx.slice();
      var summaryParts = targetIdx.map(function (i) { return snaps[i].label + ': ' + snaps[i].value; });
      var lvObj = ((AIPE.PagerLabs && AIPE.PagerLabs.LEVERS) || []).find(function (l) { return l.id === act.pickedLever; });
      act.symptomText = (lvObj ? lvObj.label + '. ' : 'Stabilizing service. ') +
        'Observed signals: ' + (summaryParts.join('; ') || act.inc.title) + '.';
      render();
    } else if (action === 'pager-commit-p1') {
      var symRes = AIPE.PagerLabs
        ? AIPE.PagerLabs.evaluateSymptom(act.inc, act.lab, act.pinnedMetrics, act.pickedLever, act.symptomText)
        : { pts: 2, feedback: 'Triage logged.' };
      act.symptomPts = symRes.pts;
      act.symptomFeedback = symRes.feedback;
      act.phase = 2;
      AIPE.Sound && AIPE.Sound.click();
      render();
    } else if (action === 'run-cmd') {
      var cid = el.getAttribute('data-cid');
      var cmdObj = act.inc.commands.find(function (c) { return c.id === cid; });
      if (!cmdObj) return;
      if (!act.ranIds[cid]) {
        act.ranIds[cid] = true;
        if (cmdObj.tier === 'targeted') act.targetedCount += 1;
        else if (cmdObj.tier === 'noisy') act.noisyCount += 1;
      }
      act.runLog.push(cmdObj);
      AIPE.Sound && AIPE.Sound.click();
      render();
      var outEl = document.getElementById('pager-cli-output');
      if (outEl) outEl.scrollTop = outEl.scrollHeight;
    } else if (action === 'pager-run-cli') {
      var inpEl = document.getElementById('pager-cli-input');
      var val = inpEl ? inpEl.value : act.cliInput;
      runCliCommand(val);
    } else if (action === 'goto-p3') {
      act.hypPts = computeHypPoints(act);
      act.phase = 3;
      render();
    } else if (action === 'pick-hop') {
      act.pickedHopId = el.getAttribute('data-hop');
      AIPE.Sound && AIPE.Sound.click();
      render();
    } else if (action === 'pager-cite-ev') {
      var evId = el.getAttribute('data-cid');
      if (evId) {
        var idxEv = act.citedEvidence.indexOf(evId);
        if (idxEv === -1) act.citedEvidence.push(evId);
        else act.citedEvidence.splice(idxEv, 1);
        AIPE.Sound && AIPE.Sound.click();
        render();
      }
    } else if (action === 'pager-toggle-hints') {
      act.showHints = !act.showHints;
      render();
    } else if (action === 'confirm-p3') {
      var hopOk = act.pickedHopId === act.inc.badHopId ? 1 : 0;
      var diag = AIPE.PagerLabs
        ? AIPE.PagerLabs.evaluateDiagnosis(act.inc, act.lab, act.causeInput)
        : { ok: false, feedback: '' };
      act.diagFeedback = diag.feedback;
      act.evidencePts = hopOk + (diag.ok ? 1 : 0);
      act.phase = 4;
      if (act.evidencePts === 2) AIPE.Sound && AIPE.Sound.pass();
      else AIPE.Sound && AIPE.Sound.fail();
      render();
    } else if (action === 'pager-ctrl-change') {
      var key = el.getAttribute('data-key');
      if (!key) return;
      if (el.type === 'checkbox') act.ctrlValues[key] = !!el.checked;
      else if (el.type === 'number') act.ctrlValues[key] = parseFloat(el.value);
      else act.ctrlValues[key] = el.value;
      render();
    } else if (action === 'pager-apply-fix') {
      var patch = AIPE.PagerLabs
        ? AIPE.PagerLabs.evaluatePatch(act.lab, act.ctrlValues)
        : { fixed: false, cleanSingleFix: false, pts: 0, feedback: 'Unavailable' };
      act.patchResult = patch;
      act.verifyRan = false;
      act.verifyOutput = '';
      if (patch.fixed) AIPE.Sound && AIPE.Sound.pass();
      else AIPE.Sound && AIPE.Sound.fail();
      render();
    } else if (action === 'pager-run-verify') {
      act.verifyRan = true;
      var isOk = !!(act.patchResult && act.patchResult.fixed);
      act.verifyOutput = isOk
        ? (act.lab.verifyOutput || 'Verification passed: target metrics recovered cleanly.')
        : 'FAULT STILL REPRODUCING: post-fix verification shows incident signals remain active in ' + act.lab.file + '.';
      if (isOk) AIPE.Sound && AIPE.Sound.pass();
      else AIPE.Sound && AIPE.Sound.fail();
      render();
    } else if (action === 'pager-commit-p4') {
      var pr = act.patchResult || { fixed: false, cleanSingleFix: false, pts: 0, feedback: 'No fix applied.' };
      if (!pr.fixed) {
        act.fixPts = 0;
        act.fixFeedback = pr.feedback;
      } else if (pr.cleanSingleFix && act.verifyRan) {
        act.fixPts = 2;
        act.fixFeedback = pr.feedback + ' Verified by measurement.';
      } else {
        act.fixPts = 1;
        act.fixFeedback = pr.feedback + (act.verifyRan ? '' : ' (Post-fix measurement check was skipped.)');
      }
      if (!act.runbookDraft) {
        var ranCmds = act.runLog.filter(function (e) { return e.id && e.tier !== 'noisy'; }).map(function (e) { return e.cmd; });
        act.runbookDraft = 'Incident: ' + act.inc.title + '. Triage via: ' +
          (ranCmds.slice(0, 2).join(' ; ') || 'diagnostic probes') +
          '. Fix in ' + act.lab.file + ' and verify cleanly.';
      }
      act.phase = 5;
      AIPE.Sound && AIPE.Sound.click();
      render();
    } else if (action === 'pager-toggle-prev') {
      var pid = el.getAttribute('data-pid');
      if (pid) {
        var pIdx = act.pickedPrevIds.indexOf(pid);
        if (pIdx === -1) act.pickedPrevIds.push(pid);
        else act.pickedPrevIds.splice(pIdx, 1);
        AIPE.Sound && AIPE.Sound.click();
        render();
      }
    } else if (action === 'pager-commit-p5') {
      var prevRes = AIPE.PagerLabs
        ? AIPE.PagerLabs.evaluatePrevention(act.lab, act.pickedPrevIds, act.runbookDraft)
        : { pts: 2, feedback: 'Postmortem saved.' };
      act.prevPts = prevRes.pts;
      act.prevFeedback = prevRes.feedback;
      act.phase = 6;
      stopTimer();
      var total = act.symptomPts + act.hypPts + act.evidencePts + act.fixPts + act.prevPts;
      var res = AIPE.State.recordIncidentResult(act.inc.id, total, pState.blindMode);
      act.xpGain = res.xpGain;
      if (AIPE.State.appendSimLog) {
        AIPE.State.appendSimLog('[PAGER ' + act.inc.drillNumber + '] Resolved "' + act.inc.title + '" -> ' + total + '/10.');
      }
      if (total >= 8) {
        AIPE.Sound && AIPE.Sound.pass();
      } else {
        AIPE.Sound && AIPE.Sound.fail();
      }
      if (res.levelRes && res.levelRes.leveledUp && AIPE.toast) {
        AIPE.Sound && AIPE.Sound.rankUp();
        AIPE.toast('Level up! ' + res.levelRes.level.title, 'accent');
      }
      render();
    }
  }

  function handleInput(target) {
    var act = pState.active;
    if (!act || !target) return;
    if (target.id === 'pager-symptom-input') {
      act.symptomText = target.value;
      var btn1 = document.getElementById('pager-commit-p1');
      if (btn1) {
        btn1.disabled = !(act.pickedLever && (act.symptomText.trim().length >= 8 || act.pinnedMetrics.length > 0));
      }
      return;
    }
    if (target.id === 'pager-cli-input') {
      act.cliInput = target.value;
      return;
    }
    if (target.id === 'pager-cause-input') {
      act.causeInput = target.value;
      var liveEl = document.getElementById('pager-diag-live');
      if (liveEl && AIPE.PagerLabs) {
        var r = AIPE.PagerLabs.evaluateDiagnosis(act.inc, act.lab, act.causeInput);
        liveEl.textContent = act.causeInput.trim().length ? r.feedback : 'Enter the technical mechanism before advancing.';
      }
      var btn3 = document.getElementById('pager-confirm-p3');
      if (btn3) {
        btn3.disabled = !(act.pickedHopId && act.causeInput.trim().length >= 8);
      }
      return;
    }
    if (target.id === 'pager-runbook-input') {
      act.runbookDraft = target.value;
      var btn5 = document.getElementById('pager-commit-p5');
      if (btn5) {
        btn5.disabled = !(act.pickedPrevIds.length >= 1 && act.runbookDraft.trim().length >= 10);
      }
      return;
    }
    if (target.getAttribute('data-action') === 'pager-ctrl-change') {
      var key = target.getAttribute('data-key');
      if (key && target.type === 'number') {
        act.ctrlValues[key] = parseFloat(target.value);
        var diffBox = document.getElementById('pager-diff-box');
        if (diffBox && AIPE.PagerLabs) {
          var ev = AIPE.PagerLabs.evaluatePatch(act.lab, act.ctrlValues);
          diffBox.innerHTML = renderDiffHtml(ev.diffLines);
        }
      }
    }
  }

  function handleKey(e) {
    var act = pState.active;
    if (!act || act.phase !== 2) return false;
    var active = document.activeElement;
    if (active && active.id === 'pager-cli-input' && e.key === 'Enter') {
      e.preventDefault();
      runCliCommand(active.value);
      return true;
    }
    return false;
  }

  function render() {
    var container = document.getElementById('view-pager');
    if (!container) return;
    if (pState.active) renderActive(container);
    else renderDirectory(container);
  }

  AIPE.PagerView = {
    render: render,
    handleAction: handleAction,
    handleInput: handleInput,
    handleKey: handleKey,
    launchRandomBlind: launchRandomBlind,
    openIncident: function (incId, blind) {
      if (incId) launchIncident(incId, !!blind);
      else render();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
