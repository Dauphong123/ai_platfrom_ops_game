(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var aState = {
    activeId: 'bp-gateway-30',
    seqState: {}, // { [secId]: { pool: [{text, origIdx}], picked: [] } }
    matchPicked: {}, // { [promptId]: optionIdx }
    graded: false,
    scorePct: 0,
    totalSlots: 0,
    correctSlots: 0
  };

  function esc(s) {
    return AIPE.esc ? AIPE.esc(s) : String(s || '');
  }

  function rich(s) {
    return AIPE.Visuals && AIPE.Visuals.formatRich ? AIPE.Visuals.formatRich(s) : esc(s);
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

  function loadBlueprint(bpId) {
    var bp = (AIPE.BLUEPRINTS || []).find(function (b) {
      return b.id === bpId;
    });
    if (!bp) return;
    aState.activeId = bp.id;
    aState.seqState = {};
    aState.matchPicked = {};
    aState.graded = false;
    aState.scorePct = 0;

    bp.sections.forEach(function (sec) {
      if (sec.kind === 'sequence') {
        var indexed = sec.items.map(function (t, i) {
          return { text: t, origIdx: i };
        });
        aState.seqState[sec.id] = {
          pool: shuffle(indexed),
          picked: []
        };
      }
    });
    render();
  }

  function ensureInit() {
    if (!Object.keys(aState.seqState).length && !aState.graded) {
      var bp = (AIPE.BLUEPRINTS || []).find(function (b) {
        return b.id === aState.activeId;
      });
      if (bp) {
        bp.sections.forEach(function (sec) {
          if (sec.kind === 'sequence' && !aState.seqState[sec.id]) {
            aState.seqState[sec.id] = {
              pool: shuffle(
                sec.items.map(function (t, i) {
                  return { text: t, origIdx: i };
                })
              ),
              picked: []
            };
          }
        });
      }
    }
  }

  function gradeBlueprint() {
    var bp = (AIPE.BLUEPRINTS || []).find(function (b) {
      return b.id === aState.activeId;
    });
    if (!bp) return;

    var total = 0;
    var correct = 0;

    bp.sections.forEach(function (sec) {
      if (sec.kind === 'sequence') {
        var sq = aState.seqState[sec.id] || { picked: [] };
        sec.items.forEach(function (_, idx) {
          total += 1;
          if (sq.picked[idx] && sq.picked[idx].origIdx === idx) {
            correct += 1;
          }
        });
      } else if (sec.kind === 'match') {
        sec.prompts.forEach(function (pr) {
          total += 1;
          if (aState.matchPicked[pr.id] === pr.answer) {
            correct += 1;
          }
        });
      }
    });

    var pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    aState.graded = true;
    aState.totalSlots = total;
    aState.correctSlots = correct;
    aState.scorePct = pct;

    var res = AIPE.State.recordBlueprintResult(bp.id, pct);
    if (pct >= 80) AIPE.Sound && AIPE.Sound.pass();
    else AIPE.Sound && AIPE.Sound.fail();

    if (res.rankRes && res.rankRes.rankedUp && AIPE.toast) {
      AIPE.Sound && AIPE.Sound.rankUp();
      AIPE.toast('Promoted to ' + res.rankRes.rank.title + '!', 'accent');
    }
    render();
  }

  function render() {
    var container = document.getElementById('view-architect');
    if (!container) return;
    ensureInit();

    var st = AIPE.State.get();
    var bps = AIPE.BLUEPRINTS || [];
    var bp = bps.find(function (b) {
      return b.id === aState.activeId;
    }) || bps[0];

    var navHtml = bps
      .map(function (b) {
        var rec = st.blueprintScores[b.id];
        var doneBadge = rec && rec.completed ? ' ' + AIPE.Icons.svg('check', 12) : rec ? AIPE.esc(' (' + rec.bestPct + '%)') : '';
        return (
          '<button type="button" class="chip ' +
          (b.id === bp.id ? 'is-active' : '') +
          (rec && rec.completed ? ' is-done' : '') +
          '" data-action="select-bp" data-id="' +
          AIPE.esc(b.id) +
          '">' +
          AIPE.esc(b.title) +
          doneBadge +
          '</button>'
        );
      })
      .join('');

    var secHtml = bp.sections
      .map(function (sec) {
        if (sec.kind === 'sequence') {
          var sq = aState.seqState[sec.id] || { pool: [], picked: [] };
          return (
            '<div class="panel mb-16">' +
            '<h3>' +
            AIPE.esc(sec.title) +
            '</h3>' +
            '<p class="muted">' +
            AIPE.esc(sec.instruction) +
            '</p>' +
            '<div class="order-workbench mt-12">' +
            '<div class="order-col">' +
            '<div class="block-label">AVAILABLE BLOCKS</div>' +
            '<div class="order-list">' +
            (sq.pool.length === 0
              ? '<div class="empty-slot">All blocks wired into diagram.</div>'
              : sq.pool
                  .map(function (item, idx) {
                    return (
                      '<button type="button" class="order-chip" data-action="bp-seq-add" data-sec="' +
                      AIPE.esc(sec.id) +
                      '" data-idx="' +
                      idx +
                      '"' +
                      (aState.graded ? ' disabled' : '') +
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
            '<div class="block-label">WIRED SEQUENCE (' +
            sq.picked.length +
            ' / ' +
            sec.items.length +
            ')</div>' +
            '<div class="order-list">' +
            (sq.picked.length === 0
              ? '<div class="empty-slot">Click blocks on the left in exact runtime/priority order.</div>'
              : sq.picked
                  .map(function (item, idx) {
                    var cls = 'order-chip is-placed';
                    if (aState.graded) {
                      cls += item.origIdx === idx ? ' is-correct' : ' is-wrong';
                    }
                    return (
                      '<button type="button" class="' +
                      cls +
                      '" data-action="bp-seq-remove" data-sec="' +
                      AIPE.esc(sec.id) +
                      '" data-idx="' +
                      idx +
                      '"' +
                      (aState.graded ? ' disabled' : '') +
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
            (!aState.graded
              ? '<div class="mt-8"><button type="button" class="btn btn-ghost btn-sm" data-action="bp-seq-reset" data-sec="' +
                AIPE.esc(sec.id) +
                '">Reset Sequence</button></div>'
              : '') +
            '</div></div>' +
            (aState.graded
              ? '<div class="code-strip mt-12"><strong>Canonical Order:</strong> ' +
                sec.items
                  .map(function (t, i) {
                    return (i + 1) + ') ' + t;
                  })
                  .map(AIPE.esc)
                  .join(' &rarr; ') +
                '</div>'
              : '') +
            '</div>'
          );
        }

        // Match section
        return (
          '<div class="panel mb-16">' +
          '<h3>' +
          AIPE.esc(sec.title) +
          '</h3>' +
          '<p class="muted">' +
          AIPE.esc(sec.instruction) +
          '</p>' +
          '<div class="match-list mt-12">' +
          sec.prompts
            .map(function (pr) {
              var picked = aState.matchPicked[pr.id];
              return (
                '<div class="match-item">' +
                '<div class="match-prompt"><strong>' +
                AIPE.esc(pr.label) +
                '</strong></div>' +
                '<div class="options-stack mt-8">' +
                pr.options
                  .map(function (opt, oi) {
                    var cls = 'opt-btn opt-compact';
                    if (!aState.graded && picked === oi) cls += ' is-selected';
                    if (aState.graded) {
                      if (oi === pr.answer) cls += ' is-correct';
                      else if (picked === oi) cls += ' is-wrong';
                    }
                    return (
                      '<button type="button" class="' +
                      cls +
                      '" data-action="bp-match-pick" data-pid="' +
                      esc(pr.id) +
                      '" data-idx="' +
                      oi +
                      '"' +
                      (aState.graded ? ' disabled' : '') +
                      '>' +
                      '<span class="opt-key mono">' +
                      (oi + 1) +
                      '</span><span>' +
                      rich(opt) +
                      '</span></button>'
                    );
                  })
                  .join('') +
                '</div>' +
                (aState.graded ? '<div class="muted mt-8">' + rich(pr.note) + '</div>' : '') +
                '</div>'
              );
            })
            .join('') +
          '</div></div>'
        );
      })
      .join('');

    var liveDiagramHtml = (function () {
      var seqNodes = [];
      var matchNodes = [];
      bp.sections.forEach(function (sec) {
        if (sec.kind === 'sequence') {
          var sq = aState.seqState[sec.id] || { picked: [] };
          sec.items.forEach(function (_, i) {
            var placed = sq.picked[i];
            seqNodes.push(
              '<span class="bp-node-pill mono' + (placed ? ' is-filled' : '') + '">' +
              (i + 1) + '. ' + esc(placed ? placed.text : 'Unwired Slot') +
              '</span>'
            );
          });
        } else if (sec.kind === 'match') {
          sec.prompts.forEach(function (pr) {
            var pk = aState.matchPicked[pr.id];
            var lbl = pk !== undefined && pr.options[pk] ? pr.options[pk] : 'Pending choice';
            matchNodes.push(
              '<div class="bp-dec-card"><span class="muted">' + esc(pr.label) + '</span><strong class="mono">' + rich(lbl) + '</strong></div>'
            );
          });
        }
      });
      return (
        '<div class="bp-live-diagram mb-16">' +
        '<div class="block-label">LIVE SYSTEM ARCHITECTURE PREVIEW</div>' +
        (seqNodes.length ? '<div class="bp-flow-row mt-8">' + seqNodes.join('<span class="bp-arrow mono">&rarr;</span>') + '</div>' : '') +
        (matchNodes.length ? '<div class="bp-dec-grid mt-12">' + matchNodes.join('') + '</div>' : '') +
        '</div>'
      );
    })();

    var summaryBar = aState.graded
      ? '<div class="feedback-banner ' +
        (aState.scorePct >= 80 ? 'is-ok' : 'is-err') +
        ' mb-16">' +
        '<div class="fb-head">' +
        AIPE.Icons.svg(aState.scorePct >= 80 ? 'check' : 'alert', 16) +
        '<strong>Blueprint Score: ' +
        aState.correctSlots +
        ' / ' +
        aState.totalSlots +
        ' (' +
        aState.scorePct +
        '%) — ' +
        (aState.scorePct >= 80 ? 'DESIGN PASSED' : 'REVIEW MISMATCHES BELOW') +
        '</strong></div>' +
        '<div class="mt-12"><button type="button" class="btn btn-secondary" data-action="bp-reset">Reset &amp; Rebuild Blueprint</button></div>' +
        '</div>'
      : '';

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>System Design &amp; Repo Studio</h1>' +
      '<p class="lead">Assemble the three course system design blueprints (35-45 min interviews) and the Capstone Repo trade-off map.</p>' +
      '</div>' +
      '<div class="header-actions">' +
      '<span class="stat-chip mono">' +
      AIPE.Icons.svg('blueprint', 15) +
      ' <span>' +
      AIPE.esc(bp.moduleRef) +
      '</span></span>' +
      '</div>' +
      '</div>' +
      '<div class="toolbar"><div class="filter-group">' +
      navHtml +
      '</div></div>' +
      '<div class="panel mb-16">' +
      '<h2>' +
      esc(bp.title) +
      '</h2>' +
      '<p class="muted">' +
      rich(bp.summary) +
      '</p>' +
      '</div>' +
      liveDiagramHtml +
      summaryBar +
      secHtml +
      (!aState.graded
        ? '<div class="pane-actions"><button type="button" class="btn btn-primary" data-action="bp-grade">' +
          AIPE.Icons.svg('check', 15) +
          ' Verify &amp; Score Blueprint</button></div>'
        : '');
  }

  function handleAction(action, el) {
    if (action === 'select-bp') {
      loadBlueprint(el.getAttribute('data-id'));
    } else if (action === 'bp-seq-add') {
      var secId = el.getAttribute('data-sec');
      var idx = parseInt(el.getAttribute('data-idx'), 10);
      var sq = aState.seqState[secId];
      if (sq) {
        var it = sq.pool.splice(idx, 1)[0];
        if (it) sq.picked.push(it);
        AIPE.Sound && AIPE.Sound.click();
        render();
      }
    } else if (action === 'bp-seq-remove') {
      var secR = el.getAttribute('data-sec');
      var idxR = parseInt(el.getAttribute('data-idx'), 10);
      var sqR = aState.seqState[secR];
      if (sqR) {
        var itR = sqR.picked.splice(idxR, 1)[0];
        if (itR) sqR.pool.push(itR);
        AIPE.Sound && AIPE.Sound.click();
        render();
      }
    } else if (action === 'bp-seq-reset') {
      var secZ = el.getAttribute('data-sec');
      var bp = (AIPE.BLUEPRINTS || []).find(function (b) {
        return b.id === aState.activeId;
      });
      var secObj = bp && bp.sections.find(function (s) {
        return s.id === secZ;
      });
      if (secObj) {
        aState.seqState[secZ] = {
          pool: shuffle(
            secObj.items.map(function (t, i) {
              return { text: t, origIdx: i };
            })
          ),
          picked: []
        };
        render();
      }
    } else if (action === 'bp-match-pick') {
      aState.matchPicked[el.getAttribute('data-pid')] = parseInt(el.getAttribute('data-idx'), 10);
      AIPE.Sound && AIPE.Sound.click();
      render();
    } else if (action === 'bp-grade') {
      gradeBlueprint();
    } else if (action === 'bp-reset') {
      loadBlueprint(aState.activeId);
    }
  }

  AIPE.ArchitectView = {
    render: render,
    handleAction: handleAction,
    openBlueprint: function (bpId) {
      if (bpId) loadBlueprint(bpId);
      else render();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
