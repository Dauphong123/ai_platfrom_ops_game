(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var cState = {
    tab: 'role', // 'role' | 'artifacts' | 'weak' | 'manual'
    search: '',
    modFilter: 'all'
  };

  function rich(text) {
    return AIPE.Visuals && AIPE.Visuals.formatRich ? AIPE.Visuals.formatRich(text) : AIPE.esc(text);
  }

  function getAllQuestions() {
    return []
      .concat(AIPE.QUESTIONS_M0_M3 || [])
      .concat(AIPE.QUESTIONS_M4_M6 || [])
      .concat(AIPE.QUESTIONS_M7_M10 || []);
  }

  function renderCodexTabs(spotsCount, unlockedCount, totalEntries) {
    var tabs = [
      { id: 'role', label: 'Career Dossier' },
      { id: 'artifacts', label: 'Unlocked Badges & Artifacts (' + unlockedCount + '/' + totalEntries + ')' },
      { id: 'weak', label: 'Weak Spots Queue (' + spotsCount + ')' },
      { id: 'manual', label: 'Searchable Field Manual' }
    ];
    return (
      '<div class="tab-bar">' +
      tabs
        .map(function (t) {
          return (
            '<button type="button" class="tab-btn' + (cState.tab === t.id ? ' is-active' : '') +
            '" data-action="codex-tab" data-tab="' + t.id + '">' + AIPE.esc(t.label) + '</button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatMarketDate(iso) {
    var m = /^(\d{4})-(\d{2})$/.exec(iso || '');
    return m ? MONTHS[Number(m[2]) - 1] + ' ' + m[1] : String(iso || '');
  }

  function renderMarketPanel(market) {
    if (!market) return '';
    var list = function (items) {
      return (items || []).map(function (x) { return '<li>' + rich(x) + '</li>'; }).join('');
    };
    var salaryRows = (market.salary || []).map(function (r) {
      return (
        '<div class="resp-item"><strong>' + AIPE.esc(r.role) + ' · ' + AIPE.esc(r.location) + '</strong>' +
        '<p class="muted">' + Math.round(r.minEur / 1000) + '-' + Math.round(r.maxEur / 1000) + 'k EUR · ' +
        AIPE.esc(r.source) + ' · ' + AIPE.esc(formatMarketDate(r.date)) + '</p></div>'
      );
    }).join('');
    return (
      '<section class="panel mt-12">' +
      '<h3>2026 Market Snapshot (Germany)</h3>' +
      '<div class="resp-list mt-12">' + salaryRows + '</div>' +
      '<p class="muted mt-8">' + rich(market.salaryCaveat || '') + '</p>' +
      '<h4 class="mt-12">Role titles to search</h4><ul>' + list(market.roleTitles) + '</ul>' +
      '<h4 class="mt-12">Where to look</h4><ul>' + list(market.channels) + '</ul>' +
      '<h4 class="mt-12">Hiring tips</h4><ul>' + list(market.hiringTips) + '</ul>' +
      '</section>'
    );
  }

  function renderRoleTab(container, st) {
    var codex = AIPE.CAREER_CODEX || {};
    var role = codex.roleOverview || {
      title: 'AI Platform Engineer',
      mission: '',
      dayToDaySummary: '',
      timeSplit: [],
      responsibilities: [],
      coreSkills: [],
      toolStack: [],
      teamTopology: [],
      careerLadder: []
    };
    if (AIPE.State && AIPE.State.syncEraCodexUnlocks) AIPE.State.syncEraCodexUnlocks(st, true);
    var spots = Object.keys(st.weakSpots || {}).length;
    var unlockedEntries = ((st.profile && st.profile.unlockedCodex) || []).filter(function (id) {
      return id.indexOf('entry-') === 0;
    }).length;
    var totalEntries = (codex.entries || []).length || 11;
    var curCareerTitle = AIPE.State ? AIPE.State.getCareerTitle(st) : 'Junior AI Platform Engineer';
    var jumpedEras = (st.world && Array.isArray(st.world.jumpedEras)) ? st.world.jumpedEras : [];
    var jumpedHtml = jumpedEras.length
      ? '<section class="panel mt-12 jumped-career-note">' +
        '<h3>Jumped Career</h3>' +
        '<p class="muted mt-8">Skipped Era ' + jumpedEras.map(function (n) { return AIPE.esc(String(n)); }).join(', ') +
        '. Their Persistent Stack was filled in canonically rather than earned.</p>' +
        '</section>'
      : '';

    var timeBarHtml =
      '<div class="time-split-bar mt-12">' +
      role.timeSplit
        .map(function (t) {
          return '<div class="ts-seg is-' + AIPE.esc(t.color) + '" style="width:' + t.pct + '%" title="' + AIPE.esc(t.label + ': ' + t.pct + '%') + '"></div>';
        })
        .join('') +
      '</div>' +
      '<div class="time-split-legend mt-8">' +
      role.timeSplit
        .map(function (t) {
          return '<span class="ts-legend-item"><i class="ts-dot is-' + AIPE.esc(t.color) + '"></i>' + AIPE.esc(t.label) + ' <strong class="mono">' + t.pct + '%</strong></span>';
        })
        .join('') +
      '</div>';

    var curRankIdx = AIPE.State && AIPE.State.RANK_TITLES ? AIPE.State.RANK_TITLES.indexOf(curCareerTitle) : 0;
    var ladderHtml = role.careerLadder
      .map(function (tier, tierIdx) {
        var reqEras = typeof tier.erasRequired === 'number' ? tier.erasRequired : 0;
        var isCurrent = tierIdx === curRankIdx;
        var reached = tierIdx <= curRankIdx;
        return (
          '<div class="ladder-card' + (isCurrent ? ' is-current' : '') + (reached ? ' is-reached' : '') + '">' +
          '<div class="summary-top">' +
          '<strong>' + AIPE.esc(tier.rank) + '</strong>' +
          '<span class="pill ' + (isCurrent ? 'pill-warn' : reached ? 'pill-ok' : '') + ' mono">' +
          (isCurrent ? 'CURRENT' : reached ? 'UNLOCKED' : 'ERA ' + reqEras + '+') +
          '</span>' +
          '</div>' +
          '<div class="muted mt-4"><strong>Scope:</strong> ' + AIPE.esc(tier.scope) + '</div>' +
          '<p class="muted mt-4">' + rich(tier.focus) + '</p>' +
          '<div class="ladder-signal mono mt-8">' + rich(tier.signal) + '</div>' +
          '</div>'
        );
      })
      .join('');

    var orgHtml = role.teamTopology
      .map(function (item) {
        return (
          '<div class="org-link-row">' +
          '<strong>' + AIPE.esc(item.partner) + '</strong>' +
          '<p class="muted">' + rich(item.interface) + '</p>' +
          '</div>'
        );
      })
      .join('');

    var stackRows = role.toolStack
      .map(function (row) {
        return (
          '<tr>' +
          '<td><strong>' + AIPE.esc(row.layer) + '</strong></td>' +
          '<td class="mono">' + AIPE.esc(row.oss) + '</td>' +
          '<td class="muted">' + AIPE.esc(row.cloud) + '</td>' +
          '</tr>'
        );
      })
      .join('');

    var marketHtml = renderMarketPanel(role.market);

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>Career Codex &amp; Role Dossier</h1>' +
      '<p class="lead">Complete practical guide to the AI Platform Engineer role, daily workflow, stack, progression ladder, and earned architecture dossiers.</p>' +
      '</div>' +
      '<div class="header-actions">' +
      '<div class="stat-chip mono">Rank: <strong>' + AIPE.esc(curCareerTitle) + '</strong></div>' +
      '</div>' +
      '</div>' +
      renderCodexTabs(spots, unlockedEntries, totalEntries) +
      '<section class="panel mb-12">' +
      '<h2>' + AIPE.esc(role.title) + '</h2>' +
      '<p class="mt-8"><strong>Mission:</strong> ' + rich(role.mission) + '</p>' +
      '<p class="muted mt-8">' + rich(role.dayToDaySummary) + '</p>' +
      '<h3 class="mt-16">Typical Weekly Engineering Allocation</h3>' +
      timeBarHtml +
      '</section>' +
      '<div class="codex-two-col">' +
      '<section class="panel">' +
      '<h3>Day-to-Day Responsibilities</h3>' +
      '<div class="resp-list mt-12">' +
      role.responsibilities.map(function (r) {
        return '<div class="resp-item"><strong>' + AIPE.esc(r.title) + '</strong><p class="muted">' + rich(r.detail) + '</p></div>';
      }).join('') +
      '</div>' +
      '</section>' +
      '<section class="panel">' +
      '<h3>Core Engineering Skills</h3>' +
      '<div class="resp-list mt-12">' +
      role.coreSkills.map(function (sk) {
        return '<div class="resp-item"><strong>' + AIPE.esc(sk.skill) + '</strong><p class="muted">' + rich(sk.benchmark) + '</p></div>';
      }).join('') +
      '</div>' +
      '</section>' +
      '</div>' +
      '<section class="panel mt-12">' +
      '<h3>Career Progression Ladder</h3>' +
      '<div class="ladder-grid mt-12">' + ladderHtml + '</div>' +
      '</section>' +
      jumpedHtml +
      '<section class="panel mt-12">' +
      '<h3>Team Collaboration Topology</h3>' +
      '<div class="org-list mt-12">' + orgHtml + '</div>' +
      '</section>' +
      marketHtml +
      '<section class="panel mt-12">' +
      '<h3>Industry Tools &amp; Stack Matrix</h3>' +
      '<table class="data-table mt-12"><thead><tr><th>Platform Layer</th><th>Open-Source Standard</th><th>Managed / Cloud Ecosystem</th></tr></thead><tbody>' +
      stackRows +
      '</tbody></table>' +
      '</section>';
  }

  function renderArtifactsTab(container, st) {
    if (AIPE.State && AIPE.State.syncEraCodexUnlocks) AIPE.State.syncEraCodexUnlocks(st, true);
    var codex = AIPE.CAREER_CODEX || { badges: [], entries: [] };
    var prof = st.profile || {};
    var unlockedBadges = prof.unlockedBadges || [];
    var unlockedCodex = prof.unlockedCodex || [];
    var spots = Object.keys(st.weakSpots || {}).length;
    var unlockedEntriesCount = unlockedCodex.filter(function (id) { return id.indexOf('entry-') === 0; }).length;

    var badgesHtml = (codex.badges || [])
      .map(function (b) {
        var unlocked = unlockedBadges.indexOf(b.id) !== -1;
        var svg = AIPE.Visuals ? AIPE.Visuals.renderBadgeSvg(b.id, unlocked, 54) : '';
        return (
          '<div class="badge-card ' + (unlocked ? 'is-unlocked' : 'is-locked') + '">' +
          svg +
          '<div>' +
          '<div class="summary-top"><strong>' + AIPE.esc(b.name) + '</strong><span class="pill mono">' + AIPE.esc(b.eraLabel || b.chapter) + '</span></div>' +
          '<p class="muted">' + rich(b.desc) + '</p>' +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    var entriesHtml = (codex.entries || [])
      .map(function (ent) {
        var unlocked = unlockedCodex.indexOf(ent.id) !== -1;
        var eraN = typeof ent.eraNum === 'number' ? ent.eraNum : ent.chapterNum;
        return (
          '<article class="panel mb-12 ' + (unlocked ? '' : 'codex-locked-entry') + '">' +
          '<div class="summary-top">' +
          '<h3>Era ' + eraN + ' · ' + AIPE.esc(ent.title) + '</h3>' +
          '<span class="pill ' + (unlocked ? 'pill-ok' : '') + ' mono">' + (unlocked ? 'UNLOCKED' : 'LOCKED') + '</span>' +
          '</div>' +
          (unlocked
            ? '<p class="muted mt-8">' + rich(ent.summary) + '</p>' +
              '<ul class="bullet-list mt-12">' +
              ent.bullets.map(function (bl) { return '<li>' + rich(bl) + '</li>'; }).join('') +
              '</ul>' +
              '<pre class="term-block mt-12">' + AIPE.esc(ent.artifactTemplate) + '</pre>'
            : '<p class="muted mt-8">Complete Era ' + eraN + ' on the Floor to unlock this architectural checklist &amp; RFC template.</p>') +
          '</article>'
        );
      })
      .join('');

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>Career Codex &amp; Role Dossier</h1>' +
      '<p class="lead">Collected architecture badges and field-proven system artifacts earned across your Kestrel AI career.</p>' +
      '</div></div>' +
      renderCodexTabs(spots, unlockedEntriesCount, (codex.entries || []).length || 11) +
      '<section class="panel mb-12">' +
      '<div class="summary-top"><h3>Architecture &amp; Mastery Badges</h3><span class="mono muted">' + unlockedBadges.length + ' / ' + (codex.badges || []).length + ' Earned</span></div>' +
      '<div class="badges-grid mt-12">' + badgesHtml + '</div>' +
      '</section>' +
      entriesHtml;
  }

  function renderWeakTab(container, st) {
    var codex = AIPE.CAREER_CODEX || { entries: [] };
    var spots = Object.keys(st.weakSpots || {}).map(function (k) {
      return st.weakSpots[k];
    });
    spots.sort(function (a, b) {
      return a.box - b.box || b.misses - a.misses;
    });
    var unlockedEntriesCount = ((st.profile && st.profile.unlockedCodex) || []).filter(function (id) {
      return id.indexOf('entry-') === 0;
    }).length;

    var listHtml = spots.length
      ? spots
          .map(function (w) {
            return (
              '<div class="incident-row">' +
              '<div class="inc-main">' +
              '<div class="inc-top">' +
              '<span class="pill ' +
              (w.box === 1 ? 'pill-err' : w.box === 2 ? 'pill-warn' : 'pill-ok') +
              ' mono">BOX ' +
              w.box +
              ' / 3</span>' +
              '<strong>' +
              AIPE.esc(w.label) +
              '</strong>' +
              '</div>' +
              '<div class="muted">Missed ' +
              w.misses +
              'x · Answer correctly through Box 3 to master and clear.</div>' +
              '</div>' +
              '<div class="inc-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" data-action="drill-weak" data-kind="' +
              AIPE.esc(w.kind) +
              '" data-ref="' +
              AIPE.esc(w.refId) +
              '">Drill Now</button>' +
              '</div></div>'
            );
          })
          .join('')
      : '<div class="panel empty-panel">' +
        AIPE.Icons.svg('check', 24) +
        '<h3>Zero Weak Spots in Queue</h3>' +
        '<p class="muted">Every missed Practice Drill question or Whiteboard Math problem automatically enters Leitner Box 1 here until you master it 3 times.</p>' +
        '</div>';

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>Career Codex &amp; Weak Spots Trainer</h1>' +
      '<p class="lead">Leitner spaced-repetition queue (Box 1 &rarr; 2 &rarr; 3 &rarr; Cleared) plus your Role Dossier and searchable field manual.</p>' +
      '</div>' +
      '<div class="header-actions">' +
      '<div class="stat-chip mono">' +
      AIPE.Icons.svg('book', 15) +
      ' <span>' +
      spots.length +
      ' Active Weak Spots</span></div>' +
      '</div></div>' +
      renderCodexTabs(spots.length, unlockedEntriesCount, (codex.entries || []).length || 11) +
      '<div class="incident-list">' +
      listHtml +
      '</div>';
  }

  function renderManualTab(container, st) {
    var mods = AIPE.MODULES || [];
    var codex = AIPE.CAREER_CODEX || { entries: [] };
    var spots = Object.keys(st.weakSpots || {}).length;
    var unlockedEntriesCount = ((st.profile && st.profile.unlockedCodex) || []).filter(function (id) {
      return id.indexOf('entry-') === 0;
    }).length;
    var qText = cState.search.trim().toLowerCase();

    var modCards = mods
      .filter(function (m) {
        if (cState.modFilter !== 'all' && m.id !== cState.modFilter) return false;
        if (!qText) return true;
        var blob = [m.title, m.goal, m.capstonePiece, m.keyTakeaways.join(' '), m.formulasOrCommands.join(' ')]
          .join(' ')
          .toLowerCase();
        return blob.indexOf(qText) !== -1;
      })
      .map(function (m) {
        return (
          '<article class="panel mb-12">' +
          '<div class="summary-top">' +
          '<h3>' +
          AIPE.esc(m.code + ' · ' + m.title) +
          '</h3>' +
          '<span class="mono muted">' +
          AIPE.esc(m.level || m.weeks) +
          '</span>' +
          '</div>' +
          '<p class="muted mt-8">' +
          AIPE.esc(m.goal) +
          '</p>' +
          '<ul class="bullet-list mt-12">' +
          m.keyTakeaways
            .map(function (t) {
              return '<li>' + AIPE.esc(t) + '</li>';
            })
            .join('') +
          '</ul>' +
          '<pre class="term-block mt-12">' +
          m.formulasOrCommands.map(AIPE.esc).join('\n') +
          '</pre></article>'
        );
      })
      .join('');

    var drillRows = (AIPE.INCIDENTS || [])
      .filter(function (inc) {
        if (!qText) return true;
        return (inc.title + ' ' + inc.drillNumber + ' ' + inc.pagerAlert + ' ' + inc.phase3Cause.explanation)
          .toLowerCase()
          .indexOf(qText) !== -1;
      })
      .map(function (inc) {
        return (
          '<tr><td class="mono">' +
          AIPE.esc(inc.drillNumber) +
          '</td><td><strong>' +
          AIPE.esc(inc.title) +
          '</strong></td><td class="mono">' +
          AIPE.esc(inc.badHopId) +
          '</td><td>' +
          AIPE.esc(inc.phase3Cause.explanation) +
          '</td></tr>'
        );
      })
      .join('');

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>Career Codex &amp; Searchable Manual</h1>' +
      '<p class="lead">Instant search across every module, formula, command, 12+1 debugging drill, EU AI Act rule, and capstone spec. Press <code>/</code> to search.</p>' +
      '</div></div>' +
      renderCodexTabs(spots, unlockedEntriesCount, (codex.entries || []).length || 11) +
      '<div class="toolbar">' +
      '<div class="search-wrap">' +
      AIPE.Icons.svg('search', 15) +
      '<input id="codex-search-input" class="input" type="search" placeholder="Search e.g. 137, Kueue, 320 KiB, safetensors, XID 79, Agent Router, 14.4x..." value="' +
      AIPE.esc(cState.search) +
      '" />' +
      '</div>' +
      '<div class="filter-group">' +
      '<button type="button" class="chip ' +
      (cState.modFilter === 'all' ? 'is-active' : '') +
      '" data-action="codex-mod" data-mod="all">All</button>' +
      mods
        .map(function (m) {
          return (
            '<button type="button" class="chip ' +
            (cState.modFilter === m.id ? 'is-active' : '') +
            '" data-action="codex-mod" data-mod="' +
            m.id +
            '">' +
            AIPE.esc('M' + m.num) +
            '</button>'
          );
        })
        .join('') +
      '</div></div>' +
      modCards +
      (drillRows
        ? '<div class="panel mt-16"><h3>Debugging Drills &amp; Case Files Reference Table</h3>' +
          '<table class="data-table mt-12"><thead><tr><th>Drill</th><th>Symptom</th><th>1st Bad Hop</th><th>Proven Cause</th></tr></thead><tbody>' +
          drillRows +
          '</tbody></table></div>'
        : '');
  }

  function handleAction(action, el) {
    if (action === 'codex-tab') {
      cState.tab = el.getAttribute('data-tab') || 'role';
      AIPE.Sound && AIPE.Sound.click();
      render();
    } else if (action === 'codex-mod') {
      cState.modFilter = el.getAttribute('data-mod');
      AIPE.Sound && AIPE.Sound.click();
      render();
    } else if (action === 'drill-weak') {
      var kind = el.getAttribute('data-kind');
      var ref = el.getAttribute('data-ref');
      if (kind === 'q') {
        var qObj = getAllQuestions().find(function (x) {
          return x.id === ref;
        });
        if (qObj && AIPE.App && AIPE.CampaignView) {
          AIPE.App.switchView('campaign');
          AIPE.CampaignView.startSingleQuestion(qObj);
        }
      } else if (kind === 'm' && AIPE.App && AIPE.MathLabView) {
        AIPE.App.switchView('mathlab');
        AIPE.MathLabView.openDrillById(ref);
      }
    }
  }

  function render() {
    var container = document.getElementById('view-codex');
    if (!container) return;
    var st = AIPE.State ? AIPE.State.get() : {};
    if (cState.tab === 'manual') {
      renderManualTab(container, st);
      var sInp = document.getElementById('codex-search-input');
      if (sInp) {
        sInp.addEventListener('input', function (e) {
          cState.search = e.target.value;
          var cursor = e.target.selectionStart;
          renderManualTab(container, AIPE.State.get());
          var nextInp = document.getElementById('codex-search-input');
          if (nextInp) {
            nextInp.focus();
            try {
              nextInp.setSelectionRange(cursor, cursor);
            } catch (err) {
              // ignore
            }
          }
        });
      }
    } else if (cState.tab === 'weak') {
      renderWeakTab(container, st);
    } else if (cState.tab === 'artifacts') {
      renderArtifactsTab(container, st);
    } else {
      renderRoleTab(container, st);
    }
  }

  AIPE.CodexView = {
    render: render,
    handleAction: handleAction,
    openTab: function (tab) {
      if (['role', 'artifacts', 'weak', 'manual'].indexOf(tab) !== -1) {
        cState.tab = tab;
      } else {
        cState.tab = 'role';
      }
      render();
    },
    focusSearch: function () {
      cState.tab = 'manual';
      render();
      var inp = document.getElementById('codex-search-input');
      if (inp) inp.focus();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
