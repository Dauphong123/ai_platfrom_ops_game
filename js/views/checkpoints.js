(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  function formatStamp(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso);
      return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return iso;
    }
  }

  function render() {
    var container = document.getElementById('checkpoint-drawer-body');
    if (!container || !AIPE.State) return;

    var st = AIPE.State.get();
    var world = st.world || {};
    var checkpoints = st.checkpoints || [];
    var eras = AIPE.WORLD_ERAS || [];
    var eraOutcomes = (world.carryOver && world.carryOver.eraOutcomes) || {};
    var careerTitle = AIPE.State.getCareerTitle(st);
    var teamTrust = AIPE.State.getTeamTrust(st);

    var curEra0 = !!world.inAcademyStage;
    var rewindStrip =
      '<button type="button" class="btn btn-sm ' + (curEra0 ? 'btn-primary' : (world.bootcampDone ? 'btn-secondary' : 'btn-ghost')) +
      '" data-action="cp-rewind-era" data-era="0">' +
      'Era 0: Ground Zero' + (world.bootcampDone ? ' ' + AIPE.Icons.svg('refresh', 12) : '') +
      '</button>' +
      eras
        .map(function (era, idx) {
          var isCurrent = !curEra0 && world.started && (world.eraIdx || 0) === idx;
          var outcome = eraOutcomes[era.id];
          var cls = isCurrent ? 'btn-primary' : (outcome ? 'btn-secondary' : 'btn-ghost');
          var badge = outcome ? ' (' + outcome + ')' : '';
          return (
            '<button type="button" class="btn btn-sm ' + cls +
            '" data-action="cp-rewind-era" data-era="' + era.num + '">' +
            'Era ' + era.num + ': ' + AIPE.esc(era.name) + AIPE.esc(badge) +
            (outcome ? ' ' + AIPE.Icons.svg('refresh', 12) : '') +
            '</button>'
          );
        })
        .join('');

    var listHtml = checkpoints.length
      ? checkpoints
          .map(function (cp) {
            var titleStr = cp.eraTitle || cp.chapterTitle || 'Era Snapshot';
            return (
              '<div class="checkpoint-row">' +
              '<div class="cp-main">' +
              '<div class="cp-top">' +
              '<span class="pill ' + (cp.kind === 'manual' ? 'pill-warn' : 'pill-ok') + ' mono">' +
              (cp.kind === 'manual' ? 'MANUAL' : 'AUTO') +
              '</span>' +
              '<strong>' + AIPE.esc(cp.label) + '</strong>' +
              '</div>' +
              '<div class="cp-meta muted mono">' +
              AIPE.esc(titleStr) + ' (' + AIPE.esc(cp.step) + ') · ' +
              AIPE.esc(cp.careerTitle || careerTitle) + ' · ' +
              cp.xp + ' XP · Trust ' + cp.teamTrust + '% · ' + AIPE.esc(formatStamp(cp.timestamp)) +
              '</div>' +
              '</div>' +
              '<div class="cp-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" data-action="cp-restore" data-cp="' + AIPE.esc(cp.id) + '">Restore</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-action="cp-delete" data-cp="' + AIPE.esc(cp.id) + '" aria-label="Delete checkpoint">' +
              AIPE.Icons.svg('trash', 14) +
              '</button>' +
              '</div>' +
              '</div>'
            );
          })
          .join('')
      : '<div class="panel empty-panel">' +
        AIPE.Icons.svg('clock', 24) +
        '<h3>No Checkpoints Saved Yet</h3>' +
        '<p class="muted">Automatic checkpoints save on Era milestones. Create a manual snapshot anytime before risky config changes.</p>' +
        '</div>';

    container.innerHTML =
      '<div class="panel mb-12">' +
      '<div class="summary-top">' +
      '<div>' +
      '<h3>Create Manual Checkpoint</h3>' +
      '<p class="muted">Restoring a checkpoint rewinds your Persistent Stack and team trust while keeping earned Badges &amp; Codex dossiers intact.</p>' +
      '</div>' +
      '<span class="stat-chip mono">' + AIPE.esc(careerTitle) + ' · Trust ' + teamTrust + '%</span>' +
      '</div>' +
      '<div class="bot-input-row mt-12">' +
      '<input id="cp-label-input" type="text" class="input" maxlength="60" placeholder="Optional label, e.g. Before Era 4 Audit..." />' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="cp-save-manual">Save Checkpoint</button>' +
      '</div>' +
      '</div>' +
      '<div class="panel mb-12">' +
      '<h3>Rewind / Jump to Any Era</h3>' +
      '<p class="muted">Revisit Era 0 Foundations or branch from any Era timeline node without losing unlocked badges.</p>' +
      '<div class="pane-actions mt-12">' + rewindStrip + '</div>' +
      '</div>' +
      '<div class="checkpoint-list">' + listHtml + '</div>';
  }

  function handleAction(action, el) {
    if (action === 'cp-save-manual') {
      var inp = document.getElementById('cp-label-input');
      var label = inp && inp.value.trim() ? inp.value.trim() : '';
      if (inp) inp.value = '';
      var cp = AIPE.State.saveCheckpoint(label, 'manual');
      AIPE.Sound && AIPE.Sound.checkpoint();
      if (AIPE.toast) AIPE.toast('Checkpoint saved: ' + cp.label, 'success');
      render();
      return true;
    }

    if (action === 'cp-restore') {
      var cpId = el.getAttribute('data-cp');
      var restored = AIPE.State.restoreCheckpoint(cpId);
      if (restored) {
        AIPE.Sound && AIPE.Sound.pass();
        if (AIPE.toast) AIPE.toast('Restored checkpoint: ' + restored.label, 'accent');
        if (AIPE.App && AIPE.App.closeCheckpoints) AIPE.App.closeCheckpoints();
        if (AIPE.WorldView) AIPE.WorldView.render();
        if (AIPE.PhoneView) AIPE.PhoneView.render();
        if (AIPE.App && AIPE.App.updateHud) AIPE.App.updateHud();
      }
      return true;
    }

    if (action === 'cp-delete') {
      var delId = el.getAttribute('data-cp');
      AIPE.State.deleteCheckpoint(delId);
      AIPE.Sound && AIPE.Sound.click();
      render();
      return true;
    }

    if (action === 'cp-rewind-era') {
      var eraNum = parseInt(el.getAttribute('data-era'), 10);
      if (!isFinite(eraNum)) eraNum = 1;
      var st = AIPE.State.get();
      var world = st.world;
      if (eraNum <= 0) {
        if (AIPE.WorldSim && AIPE.WorldSim.enterEra0) {
          AIPE.WorldSim.enterEra0(world, { snapshotCurrent: true });
        }
        if (AIPE.toast) AIPE.toast('Returned to Era 0: Ground Zero.', 'info');
      } else {
        if (AIPE.WorldSim && AIPE.WorldSim.rewindToTimeline) {
          AIPE.WorldSim.rewindToTimeline(world, eraNum - 1);
        }
        if (AIPE.toast) AIPE.toast('Jumped to Era ' + eraNum + '.', 'info');
      }
      if (AIPE.WorldNav && AIPE.WorldNav.ensurePlayerUnstuck) {
        AIPE.WorldNav.ensurePlayerUnstuck(world);
      }
      AIPE.Sound && AIPE.Sound.click();
      if (AIPE.App && AIPE.App.closeCheckpoints) AIPE.App.closeCheckpoints();
      if (AIPE.App && AIPE.App.syncFloorViews) {
        AIPE.App.syncFloorViews({ fullFloor: true });
      } else {
        AIPE.State.save();
        if (AIPE.WorldView) AIPE.WorldView.render();
        if (AIPE.PhoneView) AIPE.PhoneView.render();
      }
      return true;
    }

    return false;
  }

  AIPE.CheckpointsView = {
    render: render,
    handleAction: handleAction
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
