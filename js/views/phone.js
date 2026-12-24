(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var phoneUi = {
    open: false,
    tab: 'home', // 'home' | 'alerts' | 'timeline' | 'evidence' | 'stations' | 'settings'
    wasOpen: false,
    lastRenderedTab: null,
    lastClosedHtml: '',
    lastClosedSpot: null,
    llmStatus: '',
    llmStatusOk: false
  };

  var LLM_FIELD_IDS = ['phone-llm-provider', 'phone-llm-endpoint', 'phone-llm-model', 'phone-llm-key'];

  function showKeyHint() {
    var provider = document.getElementById('phone-llm-provider');
    var key = document.getElementById('phone-llm-key');
    if (provider && key && AIPE.OptionalLLM && AIPE.OptionalLLM.getProviderPreset) {
      key.placeholder = AIPE.OptionalLLM.getProviderPreset(provider.value).keyPlaceholder;
    }
  }

  function readLlmFormConfig() {
    var doc = typeof document !== 'undefined' ? document : null;
    if (!doc) return {};
    var prSel = doc.getElementById('phone-llm-provider');
    var ep = doc.getElementById('phone-llm-endpoint');
    var md = doc.getElementById('phone-llm-model');
    var ky = doc.getElementById('phone-llm-key');
    var keyVal = ky ? ky.value.trim() : '';
    var provVal = prSel ? prSel.value : (keyVal ? 'gemini' : 'ollama');
    return {
      provider: provVal,
      endpoint: ep ? ep.value.trim() : '',
      model: md ? md.value.trim() : '',
      apiKey: keyVal
    };
  }

  function esc(s) {
    return AIPE.esc ? AIPE.esc(s) : String(s || '');
  }

  function rich(s) {
    return AIPE.Visuals && AIPE.Visuals.formatRich ? AIPE.Visuals.formatRich(s) : esc(s);
  }

  function icon(name, size) {
    return AIPE.Icons && AIPE.Icons.svg ? AIPE.Icons.svg(name, size || 18) : '';
  }

  function formatShiftClock(world) {
    var eraIdx = Math.max(0, Math.min(7, world.eraIdx || 0));
    var bases = [
      { h: 8, m: 0 },
      { h: 9, m: 0 },
      { h: 10, m: 15 },
      { h: 11, m: 30 },
      { h: 13, m: 30 },
      { h: 15, m: 30 },
      { h: 17, m: 45 },
      { h: 3, m: 14 }
    ];
    var b = bases[eraIdx];
    var extraMin = Math.floor((world.simTimeSec || 0) / 10);
    var total = (b.h * 60 + b.m + extraMin) % 1440;
    var hh = Math.floor(total / 60);
    var mm = total % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function getAppTitle(tab, evCount, inboxCount) {
    if (tab === 'alerts') return 'Pager';
    if (tab === 'inbox') return 'Dialog Inbox (' + (inboxCount || 0) + ')';
    if (tab === 'timeline') return 'Era Timeline';
    if (tab === 'evidence') return 'Evidence (' + evCount + ')';
    if (tab === 'stations') return 'Floor Map';
    if (tab === 'settings') return 'Watch & AI';
    return 'KESTREL OS';
  }

  function renderHome(world, eras, carry, curEra, metrics, errorBudgetVal) {
    var evs = world.evidence || [];
    var unread = (world.unreadCount || 0) + (world.unreadInboxCount || 0);
    var notifs = world.notifications || [];
    var latest = notifs[0] || null;
    var rawBudget = typeof errorBudgetVal === 'number' ? errorBudgetVal : (metrics.errorBudget != null ? metrics.errorBudget : 100);
    var budget = Math.max(0, Math.min(100, Math.round(rawBudget)));
    var budgetClass = budget < 25 ? 'is-crit' : budget < 60 ? 'is-warn' : '';
    var statusText = world.lockdown ? 'LOCKDOWN' : (metrics.burnRate > 1.8 ? 'INCIDENT' : 'NOMINAL');
    var statusPillClass = world.lockdown || metrics.burnRate > 1.8 ? 'pill-err' : 'pill-ok';
    var nextPaused = world.simSpeed === 0 ? 1 : 0;
    var speedLabel = world.simSpeed === 0 ? 'Resume Live' : 'Pause Sim';

    var widgetHtml =
      '<div class="phone-widget-card">' +
      '<div class="summary-top">' +
      '<div><div class="muted mono" style="font-size:0.74rem;">ERA ' + curEra.num + ' · ACTIVE CLUSTER</div>' +
      '<strong style="font-size:0.96rem;">' + esc(curEra.name) + '</strong></div>' +
      '<span class="pill ' + statusPillClass + ' mono">' + statusText + '</span>' +
      '</div>' +
      '<div class="summary-top mt-8" style="font-size:0.8rem;">' +
      '<span class="muted">Error Budget Remaining</span>' +
      '<strong class="mono">' + budget + '%</strong>' +
      '</div>' +
      '<div class="phone-widget-meter"><div class="phone-widget-meter-fill ' + budgetClass + '" style="width:' + budget + '%;"></div></div>' +
      '<div class="phone-widget-actions">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="phone-set-speed" data-speed="' + nextPaused + '"' +
      (world.hardcoreMode && nextPaused === 0 ? ' disabled' : '') + '>' + icon('clock', 16) + '<span>' + speedLabel + '</span></button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="phone-tab" data-tab="alerts">' +
      icon('pager', 16) + '<span>Pager' + (unread > 0 ? ' (' + unread + ')' : '') + '</span></button>' +
      '</div>' +
      '</div>';

    var bannerHtml = '';
    if (latest) {
      bannerHtml =
        '<button type="button" class="phone-notif-banner' + (latest.severity === 'crit' ? ' is-crit' : '') + '" data-action="phone-tab" data-tab="alerts">' +
        '<div class="summary-top"><strong class="mono">' + esc(latest.from) + '</strong><span class="muted mono">' + latest.timeSec + 's · Tap to open</span></div>' +
        '<div class="mt-4">' + rich(latest.text) + '</div>' +
        '</button>';
    }

    var unreadInbox = world.unreadInboxCount || 0;
    var apps = [
      {
        label: 'Inbox',
        cls: 'app-inbox',
        ico: 'mail',
        badge: unreadInbox > 0 ? String(unreadInbox) : '',
        attrs: 'data-action="phone-open-inbox"'
      },
      {
        label: 'Pager',
        cls: 'app-pager',
        ico: 'pager',
        badge: unread > 0 ? String(unread) : '',
        attrs: 'data-action="phone-tab" data-tab="alerts"'
      },
      {
        label: 'Timeline',
        cls: 'app-timeline',
        ico: 'clock',
        badge: 'E' + curEra.num,
        attrs: 'data-action="phone-tab" data-tab="timeline"'
      },
      {
        label: 'Evidence',
        cls: 'app-evidence',
        ico: 'search',
        badge: evs.length > 0 ? String(evs.length) : '',
        attrs: 'data-action="phone-tab" data-tab="evidence"'
      },
      {
        label: 'Floor Map',
        cls: 'app-map',
        ico: 'mapPin',
        badge: '',
        attrs: 'data-action="phone-tab" data-tab="stations"'
      },
      {
        label: 'Watch & AI',
        cls: 'app-watch',
        ico: 'sliders',
        badge: '',
        attrs: 'data-action="phone-tab" data-tab="settings"'
      },
      {
        label: 'Codex',
        cls: 'app-codex',
        ico: 'book',
        badge: '',
        attrs: 'data-action="open-career-dossier"'
      },
      {
        label: 'Saves',
        cls: 'app-saves',
        ico: 'download',
        badge: '',
        attrs: 'data-action="open-checkpoints"'
      },
      {
        label: 'Practice Drills',
        cls: 'app-drills',
        ico: 'trophy',
        badge: '',
        attrs: 'data-action="phone-open-tool" data-tool="campaign"'
      },
      {
        label: 'Basics',
        cls: 'app-basics',
        ico: 'book',
        badge: '',
        attrs: 'data-action="phone-open-tool" data-tool="basics"'
      },
      {
        label: 'Desk',
        cls: 'app-desk',
        ico: 'terminal',
        badge: '',
        attrs: 'data-action="phone-walk-to" data-target="desk"'
      }
    ];

    var gridHtml =
      '<div class="phone-app-grid" aria-label="Phone Apps">' +
      apps.map(function (a) {
        return (
          '<button type="button" class="phone-app-tile" ' + a.attrs + '>' +
          '<span class="phone-app-icon ' + a.cls + '">' +
          icon(a.ico, 26) +
          (a.badge ? '<span class="phone-app-badge mono">' + esc(a.badge) + '</span>' : '') +
          '</span>' +
          '<span class="phone-app-label">' + esc(a.label) + '</span>' +
          '</button>'
        );
      }).join('') +
      '</div>';

    return widgetHtml + bannerHtml + gridHtml;
  }

  function render() {
    if (typeof document === 'undefined' || !AIPE.State) return;
    var host = document.getElementById('phone-root');
    if (!host) return;
    var st = AIPE.State.get();
    var world = st.world;
    var onTitle = AIPE.WorldView && AIPE.WorldView.isOnTitle && AIPE.WorldView.isOnTitle();
    if (!world || !world.started || onTitle) {
      phoneUi.wasOpen = false;
      phoneUi.lastRenderedTab = null;
      phoneUi.lastClosedHtml = '';
      phoneUi.lastClosedSpot = null;
      host.innerHTML = '';
      return;
    }

    var unread = (world.unreadCount || 0) + (world.unreadInboxCount || 0);
    var hasCrit = (world.notifications || []).slice(0, 3).some(function (n) { return n.severity === 'crit'; }) || !!world.lockdown;
    var speedLbl = world.simSpeed === 0 ? 'PAUSED' : (world.simSpeed + 'x');

    var fabHtml =
      '<button type="button" class="phone-fab' + (hasCrit ? ' is-crit' : '') + '" data-action="phone-toggle" aria-label="Toggle Engineer Phone">' +
      icon('smartphone', 20) +
      '<span>PHONE</span>' +
      '<span class="pill mono">' + esc(speedLbl) + '</span>' +
      (unread > 0 ? '<span class="phone-badge mono">' + unread + '</span>' : '') +
      '</button>';

    var stationSpot = document.getElementById('station-phone-spot');
    if (!phoneUi.open) {
      phoneUi.wasOpen = false;
      phoneUi.lastRenderedTab = null;
      // F36: with a Station window open, the button is in that window's header, where it covers nothing.
      var spot = stationSpot || host;
      if (fabHtml !== phoneUi.lastClosedHtml || spot !== phoneUi.lastClosedSpot) {
        phoneUi.lastClosedHtml = fabHtml;
        phoneUi.lastClosedSpot = spot;
        host.innerHTML = '';
        spot.innerHTML = fabHtml;
      }
      return;
    }
    // The open Phone covers that header, so its button goes back below the Phone.
    if (stationSpot) stationSpot.innerHTML = '';

    var eras = AIPE.WORLD_ERAS || [];
    var carry = world.carryOver || { techDebt: 0, auditRisk: 0, eraOutcomes: {} };
    var curEra = eras[world.eraIdx || 0] || { num: 1, name: 'Day 1 Loft' };
    var metrics = world.metrics || { burnRate: 1 };
    var evs = world.evidence || [];
    var liveBudget = typeof st.errorBudget === 'number' ? st.errorBudget : (metrics.errorBudget != null ? metrics.errorBudget : 100);
    var budgetPct = Math.max(0, Math.min(100, Math.round(liveBudget)));
    var batCls = budgetPct < 25 ? 'is-crit' : budgetPct < 60 ? 'is-warn' : '';

    var statusBarHtml =
      '<div class="phone-status-bar mono">' +
      '<span class="phone-status-time">' + esc(formatShiftClock(world)) + '</span>' +
      '<div class="phone-island" aria-hidden="true">' +
      '<span class="phone-camera-lens"></span>' +
      '<span class="phone-status-led' + (hasCrit ? ' is-crit' : '') + '"></span>' +
      '</div>' +
      '<div class="phone-status-right">' +
      '<span>5G</span>' +
      '<span class="phone-signal" aria-hidden="true">' +
      '<span class="phone-sig-bar b1"></span>' +
      '<span class="phone-sig-bar b2"></span>' +
      '<span class="phone-sig-bar b3"></span>' +
      '<span class="phone-sig-bar b4"></span>' +
      '</span>' +
      '<span class="phone-battery-wrap">' +
      '<span class="phone-battery"><span class="phone-battery-fill ' + batCls + '" style="width:' + budgetPct + '%;"></span></span>' +
      '<span>' + budgetPct + '%</span>' +
      '</span>' +
      '</div>' +
      '</div>';

    var headerHtml =
      phoneUi.tab === 'home'
        ? '<div class="phone-app-header">' +
          '<div class="phone-brand-title">' + icon('smartphone', 17) + '<span>KESTREL OS</span><span class="pill pill-accent mono">E' + curEra.num + '</span></div>' +
          '<button type="button" class="phone-nav-btn" data-action="phone-toggle">' + icon('x', 15) + '<span>Close</span></button>' +
          '</div>'
        : '<div class="phone-app-header">' +
          '<button type="button" class="phone-nav-btn" data-action="phone-tab" data-tab="home">' + icon('arrowLeft', 15) + '<span>Home</span></button>' +
          '<strong class="phone-app-title">' + esc(getAppTitle(phoneUi.tab, evs.length, (world.dialogInbox || []).length)) + '</strong>' +
          '<button type="button" class="phone-nav-btn" data-action="phone-toggle" aria-label="Close Phone">' + icon('x', 15) + '</button>' +
          '</div>';

    var bodyHtml = '';
    if (phoneUi.tab === 'home') {
      bodyHtml = renderHome(world, eras, carry, curEra, metrics, liveBudget);
    } else if (phoneUi.tab === 'inbox') {
      var inbox = world.dialogInbox || [];
      bodyHtml = inbox.length
        ? '<div class="phone-list">' +
          inbox.map(function (d) {
            return (
              '<div class="phone-item">' +
              '<div class="summary-top"><strong>' + esc(d.from) + '</strong>' +
              '<span class="pill pill-muted mono">' + esc((d.kind || 'chat').toUpperCase()) + '</span></div>' +
              '<div class="muted mono mt-4">' + esc(d.title || 'Conversation') + '</div>' +
              '<p class="mt-4">' + rich(d.text) + '</p>' +
              '<div class="pane-actions mt-8">' +
              '<button type="button" class="btn btn-primary btn-xs" data-action="phone-open-npc" data-npc="' + esc(d.npcId || 'maya') + '">Reply</button>' +
              (d.station
                ? '<button type="button" class="btn btn-secondary btn-xs" data-action="phone-walk-to" data-target="' + esc(d.station) + '">Go &rarr;</button>'
                : '') +
              '</div></div>'
            );
          }).join('') +
          '</div>'
        : '<div class="phone-widget-card muted">Your Dialog Inbox stores every teammate story beat, alert, and chat reply.</div>';
    } else if (phoneUi.tab === 'alerts') {
      var list = world.notifications || [];
      bodyHtml = list.length
        ? '<div class="phone-list">' +
          list.map(function (n) {
            return (
              '<div class="phone-item is-' + esc(n.severity || 'info') + '">' +
              '<div class="summary-top"><strong class="mono">' + esc(n.from) + '</strong><span class="muted mono">' + n.timeSec + 's</span></div>' +
              '<p class="mt-4">' + rich(n.text) + '</p>' +
              (n.station
                ? '<button type="button" class="btn btn-secondary btn-sm phone-app-btn mt-8" data-action="phone-walk-to" data-target="' + esc(n.station) + '">' +
                  icon('arrowRight', 16) + '<span>Go Inspect &rarr;</span></button>'
                : '') +
              '</div>'
            );
          }).join('') +
          '</div>'
        : '<div class="phone-widget-card muted">Zero alerts right now. Walk around and inspect Station monitors or check back during incidents.</div>';
    } else if (phoneUi.tab === 'timeline') {
      var s0Prog = AIPE.BeginnerGuide && AIPE.BeginnerGuide.getStage0Progress ? AIPE.BeginnerGuide.getStage0Progress(world) : { builtCount: 0, totalCount: 5, allBuilt: false };
      var isInEra0 = (world.eraIdx === 0);
      var era0Skipped = !isInEra0 && Array.isArray(world.jumpedEras) && world.jumpedEras.indexOf(0) !== -1;
      var era0Node =
        '<div class="timeline-node' + (isInEra0 ? ' is-current' : era0Skipped ? ' is-skipped' : '') + '">' +
        '<div class="summary-top"><strong>Era 0: Ground Zero</strong>' +
        '<span class="pill ' + (isInEra0 ? 'pill-accent' : (s0Prog.allBuilt ? 'pill-ok' : 'pill-muted')) + ' mono">' +
        (isInEra0 ? 'ACTIVE' : era0Skipped ? 'SKIPPED' : (s0Prog.builtCount + '/' + s0Prog.totalCount + ' BUILT')) + '</span></div>' +
        '<div class="muted mt-4">Build the 5 bare-ground Foundations into your Persistent Stack.</div>' +
        (!isInEra0
          ? '<div class="pane-actions mt-8"><button type="button" class="btn btn-secondary btn-sm" data-action="phone-open-era0">' + icon('book', 15) + '<span>Revisit Era 0</span></button></div>'
          : '') +
        '</div>';

      var nodes = era0Node + eras.map(function (e, idx) {
        if (idx === 0) return ''; // Era 0 has its own node above
        var out = carry.eraOutcomes && carry.eraOutcomes[e.id];
        var isCur = !isInEra0 && idx === (world.eraIdx || 0);
        var hasSaved = (world.timelineNodes || []).some(function (n) { return n.eraIdx === idx; });
        return (
          '<div class="timeline-node' + (isCur ? ' is-current' : out === 'skipped' ? ' is-skipped' : '') + '">' +
          '<div class="summary-top"><strong>Era ' + e.num + ': ' + esc(e.name) + '</strong>' +
          '<span class="pill ' + (out === 'clean' ? 'pill-ok' : out === 'debt' ? 'pill-warn' : out === 'skipped' ? 'pill-muted' : isCur ? 'pill-accent' : '') + ' mono">' +
          (isCur ? 'ACTIVE' : out ? out.toUpperCase() : 'UPCOMING') + '</span></div>' +
          '<div class="muted mt-4">' + esc(e.subtitle) + '</div>' +
          ((hasSaved || world.freeExplore) && !isCur
            ? '<div class="pane-actions mt-8">' +
              (hasSaved
                ? '<button type="button" class="btn btn-secondary btn-sm" data-action="phone-rewind" data-era="' + idx + '">' + icon('refresh', 15) + '<span>' + (isInEra0 ? 'Return to Era ' + e.num : 'Rewind Here') + '</span></button>'
                : '') +
              (world.freeExplore
                ? '<button type="button" class="btn btn-primary btn-sm" data-action="phone-jump-era" data-era="' + idx + '">' + icon('zap', 15) + '<span>Free Jump</span></button>'
                : '') +
              '</div>'
            : '') +
          '</div>'
        );
      }).join('');

      // Timeline Branches: the active one is the live world, inactive ones are read from their head.
      var tl = world.timeline || { activeId: 'main', branches: [] };
      var branchRows = (tl.branches || []).map(function (b) {
        var isActive = b.id === tl.activeId;
        var bw = isActive ? world : (b.head && b.head.world) || {};
        var bEra = eras[bw.eraIdx || 0] || { num: bw.eraIdx || 0, name: '' };
        var bRank = AIPE.State && AIPE.State.getCareerTitle ? AIPE.State.getCareerTitle({ world: bw }) : '';
        var bEnding = bw.endingId && AIPE.CAREER_ENDINGS && AIPE.CAREER_ENDINGS[bw.endingId];
        return (
          '<div class="timeline-branch' + (isActive ? ' is-active' : '') + '" data-branch="' + esc(b.id) + '">' +
          '<div class="summary-top"><strong>' + esc(b.label) + '</strong>' +
          '<span class="pill ' + (isActive ? 'pill-accent' : '') + ' mono">' + (isActive ? 'ACTIVE' : 'Era ' + bEra.num) + '</span></div>' +
          '<div class="muted mt-4">Era ' + bEra.num + (bEra.name ? ': ' + esc(bEra.name) : '') + ' · ' + esc(bRank) +
          (bEnding ? ' · Ending: ' + esc(bEnding.rank) : '') + '</div>' +
          (!isActive && b.head
            ? '<div class="pane-actions mt-8"><button type="button" class="btn btn-secondary btn-sm" data-action="phone-switch-branch" data-branch="' + esc(b.id) + '">' + icon('refresh', 15) + '<span>Switch</span></button></div>'
            : '') +
          '</div>'
        );
      }).join('');
      var saveBytes = 0;
      try { saveBytes = JSON.stringify(AIPE.State.get()).length; } catch (e) { saveBytes = 0; }
      var sizeWarn = saveBytes > 3 * 1024 * 1024
        ? '<div class="phone-widget-card timeline-size-warn mt-8">Your save is ' + (saveBytes / 1048576).toFixed(1) + ' MB, close to the browser storage limit. Every Timeline Branch keeps its own snapshot.</div>'
        : '';

      bodyHtml =
        '<div class="summary-top">' +
        '<span class="pill mono">Tech Debt: ' + (carry.techDebt || 0) + '</span>' +
        '<span class="pill mono">Audit Risk: ' + (carry.auditRisk || 0) + '</span>' +
        '</div>' +
        '<div class="mt-8">' +
        '<button type="button" class="btn btn-sm phone-app-btn ' + (world.freeExplore ? 'btn-primary' : 'btn-secondary') + '" data-action="phone-toggle-free">' +
        icon('sliders', 16) + '<span>All-Access Free Explore: ' + (world.freeExplore ? 'ON' : 'OFF') + '</span></button>' +
        '</div>' +
        '<h4 class="mt-12">Timeline Branches</h4>' +
        '<div class="timeline-branches mt-8">' + branchRows + '</div>' + sizeWarn +
        '<div class="timeline-tree mt-12">' + nodes + '</div>';
    } else if (phoneUi.tab === 'evidence') {
      bodyHtml = evs.length
        ? '<div class="phone-list">' +
          evs.map(function (ev) {
            return (
              '<div class="phone-item">' +
              '<div class="summary-top"><strong>' + esc(ev.title) + '</strong><span class="mono muted">' + esc(ev.source) + '</span></div>' +
              '<p class="muted mt-4">' + rich(ev.summary) + '</p>' +
              '</div>'
            );
          }).join('') +
          '</div>'
        : '<div class="phone-widget-card muted">' + rich('Evidence Bag empty. Run diagnostic commands at the Desk (`docker inspect`, `kubectl describe`, `nvidia-smi`, `dcgmi dmon`, `tcpdump`, `opencost report`) to capture proof!') + '</div>';
    } else if (phoneUi.tab === 'stations') {
      var stDefs = (AIPE.WORLD_STATIONS || []).map(function (s) {
        return { id: s.id, ico: s.icon, name: s.phoneName };
      });
      if (world.eraIdx === 0 && AIPE.BeginnerGuide && AIPE.BeginnerGuide.STAGE0_COMPONENTS) {
        var s0prog = AIPE.BeginnerGuide.getStage0Progress(world);
        var unlockedS0 = AIPE.BeginnerGuide.getUnlockedStage0Ids ? AIPE.BeginnerGuide.getUnlockedStage0Ids(world) : [];
        stDefs = AIPE.BeginnerGuide.STAGE0_COMPONENTS.map(function (c, i) {
          return { c: c, p: s0prog.comps[i] };
        }).filter(function (item) {
          return unlockedS0.indexOf(item.c.id) !== -1;
        }).map(function (item) {
          return { id: item.c.id, ico: 'layers', name: 'Foundation ' + item.c.num + ': ' + item.c.shortName + (item.p.built ? ' [ON]' : ' [CHALKED]') };
        });
        stDefs.push({ id: 'npc:maya', ico: 'book', name: 'Maya (Your Mentor)' });
      }
      var stBtns = stDefs.map(function (s) {
        return (
          '<button type="button" class="btn btn-secondary btn-sm phone-app-btn" data-action="phone-walk-to" data-target="' + s.id + '">' +
          icon(s.ico, 17) + '<span>' + esc(s.name) + '</span></button>'
        );
      }).join('');
      var stageBtn = world.eraIdx === 0
        ? '<button type="button" class="btn btn-accent btn-sm phone-app-btn" data-action="world-academy-skip">' + icon('arrowRight', 17) + '<span>Skip to Era 1 Live Floor</span></button>'
        : '<button type="button" class="btn btn-accent btn-sm phone-app-btn" data-action="phone-open-era0">' + icon('book', 17) + '<span>Revisit Era 0: Ground Zero</span></button>';

      bodyHtml =
        '<h3>' + (world.eraIdx === 0 ? 'Era 0 Foundations' : 'Quick Walk To Station') + '</h3>' +
        '<div class="phone-stack mt-8">' + stBtns + stageBtn + '</div>' +
        '<h3 class="mt-16">Reference &amp; Saves</h3>' +
        '<div class="phone-stack mt-8">' +
        '<button type="button" class="btn btn-primary btn-sm phone-app-btn" data-action="open-career-dossier">' + icon('book', 17) + '<span>Open Career Codex &amp; Manual</span></button>' +
        '<button type="button" class="btn btn-secondary btn-sm phone-app-btn" data-action="open-checkpoints">' + icon('download', 17) + '<span>Checkpoints &amp; Save Snapshots</span></button>' +
        '<button type="button" class="btn btn-ghost btn-sm phone-app-btn" data-action="phone-open-tool" data-tool="campaign">' + icon('trophy', 17) + '<span>Open Practice Drills</span></button>' +
        '<button type="button" class="btn btn-ghost btn-sm phone-app-btn" data-action="phone-open-tool" data-tool="codelab">' + icon('terminal', 17) + '<span>Open Code Labs</span></button>' +
        '</div>';
    } else {
      var llmCfg = AIPE.OptionalLLM ? AIPE.OptionalLLM.getConfig() : { enabled: false, provider: 'ollama', endpoint: '', model: '', apiKey: '' };
      var llmProviders = (AIPE.OptionalLLM && AIPE.OptionalLLM.PROVIDERS) || [];
      var curPreset = (AIPE.OptionalLLM && AIPE.OptionalLLM.getProviderPreset) ? AIPE.OptionalLLM.getProviderPreset(llmCfg.provider) : null;
      var modelHints = llmProviders.map(function (p) { return p.defaultModel; }).join(' | ');
      var speeds = [
        { v: 0, l: 'Pause' },
        { v: 0.5, l: '0.5x' },
        { v: 1, l: '1x' },
        { v: 2, l: '2x' }
      ];
      bodyHtml =
        '<h3>Simulation Clock Speed</h3>' +
        '<div class="phone-speed-grid mt-8">' +
        speeds.map(function (sp) {
          var disabled = world.hardcoreMode && sp.v === 0 ? ' disabled' : '';
          return '<button type="button" class="btn btn-sm ' + (world.simSpeed === sp.v ? 'btn-primary' : 'btn-secondary') +
            '" data-action="phone-set-speed" data-speed="' + sp.v + '"' + disabled + '>' + sp.l + '</button>';
        }).join('') +
        '</div>' +
        '<div class="mt-12">' +
        '<button type="button" class="btn btn-sm phone-app-btn ' + (world.hardcoreMode ? 'btn-accent' : 'btn-secondary') + '" data-action="phone-toggle-hardcore">' +
        icon('shield', 16) + '<span>Hardcore On-Call (No Pause): ' + (world.hardcoreMode ? 'ON' : 'OFF') + '</span></button>' +
        '</div>' +
        '<h3 class="mt-16">Controls &amp; Keybinds</h3>' +
        (function () {
          var kb = AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { moveUp: 'KeyW', moveLeft: 'KeyA', moveDown: 'KeyS', moveRight: 'KeyD', interact: 'KeyE', phone: 'KeyP' };
          var fmt = AIPE.State.formatKeyCode || function (c) { return c; };
          var moveSummary = fmt(kb.moveUp) + '/' + fmt(kb.moveLeft) + '/' + fmt(kb.moveDown) + '/' + fmt(kb.moveRight);
          return '<p class="muted" style="font-size:0.82rem;">Walk: ' + esc(moveSummary) + ' | Interact: ' + esc(fmt(kb.interact)) + ' | Phone: ' + esc(fmt(kb.phone)) + '</p>';
        })() +
        '<div class="mt-8">' +
        '<button type="button" class="btn btn-secondary btn-sm phone-app-btn" data-action="open-keybinds">' +
        icon('keyboard', 16) + '<span>Customize Keybinds</span></button>' +
        '</div>' +
        '<h3 class="mt-16">Optional Free Local AI / BYOK</h3>' +
        '<p class="muted" style="font-size:0.82rem;">Default NPCs use the upgraded Offline Brain. Optionally connect Local Ollama, Google Gemini, or an OpenAI-compatible API.</p>' +
        '<div class="phone-stack mt-8">' +
        '<button type="button" class="btn btn-sm phone-app-btn ' + (llmCfg.enabled ? 'btn-accent' : 'btn-secondary') + '" data-action="phone-toggle-llm">' +
        icon('cpu', 16) + '<span>External AI Companion: ' + (llmCfg.enabled ? 'ENABLED' : 'OFFLINE DEFAULT') + '</span></button>' +
        '<select id="phone-llm-provider" class="input mono">' +
        llmProviders.map(function (p) {
          return '<option value="' + esc(p.id) + '"' + (llmCfg.provider === p.id ? ' selected' : '') + '>' + esc(p.label) + '</option>';
        }).join('') +
        '</select>' +
        '<input id="phone-llm-endpoint" class="input mono" type="text" placeholder="' + esc((curPreset && curPreset.defaultEndpoint) || '') + '" value="' + esc(llmCfg.endpoint) + '" />' +
        '<input id="phone-llm-model" class="input mono" type="text" placeholder="' + esc(modelHints) + '" value="' + esc(llmCfg.model) + '" />' +
        '<input id="phone-llm-key" class="input mono" type="password" placeholder="' + esc((curPreset && curPreset.keyPlaceholder) || 'Optional API Key') + '" value="' + esc(llmCfg.apiKey) + '" />' +
        '<div class="pane-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="phone-save-llm">' + icon('check', 16) + '<span>Save AI Settings</span></button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="phone-test-llm"><span>Test Connection</span></button>' +
        '</div>' +
        (phoneUi.llmStatus
          ? '<div id="phone-llm-status" class="feedback-banner ' + (phoneUi.llmStatusOk ? 'is-ok' : 'is-warn') + ' mt-8">' + esc(phoneUi.llmStatus) + '</div>'
          : '<div id="phone-llm-status" class="muted" style="font-size:0.78rem;"></div>') +
        '</div>';
    }

    var dockApps = [
      { id: 'alerts', label: 'Pager', ico: 'pager', cls: 'app-pager', badge: unread > 0 ? String(unread) : '' },
      { id: 'timeline', label: 'Timeline', ico: 'clock', cls: 'app-timeline', badge: '' },
      { id: 'evidence', label: 'Evidence', ico: 'search', cls: 'app-evidence', badge: evs.length > 0 ? String(evs.length) : '' },
      { id: 'stations', label: 'Floor', ico: 'mapPin', cls: 'app-map', badge: '' },
      { id: 'settings', label: 'Watch', ico: 'sliders', cls: 'app-watch', badge: '' }
    ];

    var dockHtml =
      '<nav class="phone-dock" aria-label="Phone App Dock">' +
      dockApps.map(function (d) {
        return (
          '<button type="button" class="phone-dock-btn' + (phoneUi.tab === d.id ? ' is-active' : '') +
          '" data-action="phone-tab" data-tab="' + d.id + '">' +
          '<span class="phone-dock-icon ' + d.cls + '">' +
          icon(d.ico, 18) +
          (d.badge ? '<span class="phone-dock-badge mono">' + esc(d.badge) + '</span>' : '') +
          '</span>' +
          '<span>' + esc(d.label) + '</span>' +
          '</button>'
        );
      }).join('') +
      '</nav>' +
      '<div class="phone-home-bar-wrap">' +
      '<button type="button" class="phone-home-bar-btn" data-action="phone-tab" data-tab="home" aria-label="Phone Home Screen">' +
      '<span class="phone-home-bar-pill"></span>' +
      '</button>' +
      '</div>';

    var sameView = phoneUi.wasOpen && phoneUi.lastRenderedTab === phoneUi.tab;
    var prevBody = sameView && host.querySelector ? host.querySelector('.phone-body') : null;
    var prevBodyScroll = prevBody ? prevBody.scrollTop : 0;
    var hasWin = typeof window !== 'undefined' && typeof window.scrollTo === 'function';
    var wx = hasWin ? (window.scrollX || 0) : 0;
    var wy = hasWin ? (window.scrollY || 0) : 0;

    var panelHtml =
      fabHtml +
      '<aside class="phone-panel" role="dialog" aria-label="Engineer Smartphone">' +
      '<div class="phone-screen">' +
      statusBarHtml +
      headerHtml +
      '<div class="phone-body">' + bodyHtml + '</div>' +
      dockHtml +
      '</div>' +
      '</aside>';
    var draw = function () { host.innerHTML = panelHtml; };
    if (sameView) AIPE.KeepTyping.redraw(host, draw);
    else draw();
    phoneUi.wasOpen = true;
    phoneUi.lastRenderedTab = phoneUi.tab;
    phoneUi.lastClosedHtml = '';

    var prBind = typeof document !== 'undefined' ? document.getElementById('phone-llm-provider') : null;
    if (prBind && !prBind.getAttribute('data-bound')) {
      prBind.setAttribute('data-bound', '1');
      showKeyHint(); // a provider chosen but not saved yet is still chosen after a redraw
      prBind.addEventListener('change', function () {
        var epEl = document.getElementById('phone-llm-endpoint');
        var mdEl = document.getElementById('phone-llm-model');
        if (AIPE.OptionalLLM && AIPE.OptionalLLM.applyProviderPreset) {
          var next = AIPE.OptionalLLM.applyProviderPreset({
            endpoint: epEl ? epEl.value : '',
            model: mdEl ? mdEl.value : ''
          }, prBind.value);
          if (epEl) epEl.value = next.endpoint;
          if (mdEl) mdEl.value = next.model;
          showKeyHint();
        }
      });
    }

    if (sameView) {
      var newBody = host.querySelector ? host.querySelector('.phone-body') : null;
      if (newBody) newBody.scrollTop = prevBodyScroll;
      if (hasWin && ((window.scrollX || 0) !== wx || (window.scrollY || 0) !== wy)) {
        window.scrollTo(wx, wy);
      }
    }
  }

  function handleAction(action, el) {
    var st = AIPE.State.get();
    var world = st.world;
    if (!world) return false;

    if (action === 'phone-toggle') {
      phoneUi.open = !phoneUi.open;
      if (phoneUi.open && phoneUi.tab === 'alerts' && AIPE.WorldSim) AIPE.WorldSim.markAlertsRead(world);
      AIPE.Sound && AIPE.Sound.click();
      render();
      return true;
    }
    if (action === 'phone-tab') {
      phoneUi.tab = el.getAttribute('data-tab') || 'home';
      if (phoneUi.tab === 'alerts' && AIPE.WorldSim) AIPE.WorldSim.markAlertsRead(world);
      if (phoneUi.tab === 'inbox' && AIPE.WorldSim) {
        AIPE.WorldSim.markInboxRead(world);
        AIPE.WorldView && AIPE.WorldView.renderMissionRail && AIPE.WorldView.renderMissionRail();
      }
      AIPE.Sound && AIPE.Sound.click();
      render();
      return true;
    }
    if (action === 'phone-open-inbox') {
      phoneUi.open = true;
      phoneUi.tab = 'inbox';
      if (AIPE.WorldSim) AIPE.WorldSim.markInboxRead(world);
      AIPE.Sound && AIPE.Sound.click();
      render();
      AIPE.WorldView && AIPE.WorldView.renderMissionRail && AIPE.WorldView.renderMissionRail();
      return true;
    }
    if (action === 'phone-open-npc') {
      var npcId = el.getAttribute('data-npc') || 'maya';
      phoneUi.open = false;
      render();
      AIPE.WorldView && AIPE.WorldView.openStation && AIPE.WorldView.openStation('npc:' + npcId);
      return true;
    }
    if (action === 'phone-open-settings') {
      phoneUi.open = true;
      phoneUi.tab = 'settings';
      AIPE.Sound && AIPE.Sound.click();
      render();
      return true;
    }
    if (action === 'phone-walk-to') {
      var target = el.getAttribute('data-target');
      phoneUi.open = false;
      if (AIPE.WorldView && AIPE.WorldView.walkToTarget) {
        AIPE.WorldView.walkToTarget(target);
      }
      render();
      return true;
    }
    if (action === 'phone-set-speed') {
      var sp = parseFloat(el.getAttribute('data-speed'));
      if (!isNaN(sp) && AIPE.WorldSim) {
        AIPE.WorldSim.setSimSpeed(world, sp);
        AIPE.Sound && AIPE.Sound.click();
        if (AIPE.App && AIPE.App.syncFloorViews) AIPE.App.syncFloorViews({ station: false });
        else { AIPE.State.save(); render(); }
      }
      return true;
    }
    if (action === 'phone-toggle-hardcore') {
      if (AIPE.WorldSim) AIPE.WorldSim.toggleHardcore(world);
      if (AIPE.App && AIPE.App.syncFloorViews) AIPE.App.syncFloorViews({ station: false });
      else { AIPE.State.save(); render(); }
      return true;
    }
    if (action === 'phone-toggle-free') {
      if (AIPE.WorldSim) AIPE.WorldSim.toggleFreeExplore(world);
      if (AIPE.App && AIPE.App.syncFloorViews) AIPE.App.syncFloorViews({ station: false });
      else { AIPE.State.save(); render(); }
      return true;
    }
    if (action === 'phone-open-era0') {
      if (AIPE.WorldSim) AIPE.WorldSim.enterEra0(world, { snapshotCurrent: true });
      if (AIPE.WorldNav && AIPE.WorldNav.ensurePlayerUnstuck) AIPE.WorldNav.ensurePlayerUnstuck(world);
      phoneUi.open = false;
      if (AIPE.App && AIPE.App.syncFloorViews) AIPE.App.syncFloorViews({ fullFloor: true });
      else { AIPE.State.save(); AIPE.WorldView && AIPE.WorldView.render(); render(); }
      AIPE.toast && AIPE.toast('Saved Era snapshot to Timeline. Welcome back to Era 0: Ground Zero!', 'info');
      return true;
    }
    if (action === 'phone-rewind') {
      var rIdx = parseInt(el.getAttribute('data-era'), 10) || 0;
      AIPE.WorldSim.rewindToTimeline(world, rIdx, { profile: AIPE.State.get().profile });
      if (AIPE.WorldNav && AIPE.WorldNav.ensurePlayerUnstuck) AIPE.WorldNav.ensurePlayerUnstuck(world);
      phoneUi.open = false;
      if (AIPE.App && AIPE.App.syncFloorViews) AIPE.App.syncFloorViews({ fullFloor: true });
      else { AIPE.State.save(); AIPE.WorldView && AIPE.WorldView.renderStationOnly(); render(); }
      return true;
    }
    if (action === 'phone-switch-branch') {
      var bId = el.getAttribute('data-branch');
      var sw = AIPE.WorldSim.switchBranch(world, bId, { profile: AIPE.State.get().profile });
      if (!sw.ok) return true;
      if (AIPE.WorldNav && AIPE.WorldNav.ensurePlayerUnstuck) AIPE.WorldNav.ensurePlayerUnstuck(world);
      phoneUi.open = false;
      if (AIPE.App && AIPE.App.syncFloorViews) AIPE.App.syncFloorViews({ fullFloor: true });
      else { AIPE.State.save(); AIPE.WorldView && AIPE.WorldView.renderStationOnly(); render(); }
      AIPE.toast && AIPE.toast('Switched to Timeline Branch ' + sw.branch.label + '.', 'info');
      return true;
    }
    if (action === 'phone-jump-era') {
      var jIdx = parseInt(el.getAttribute('data-era'), 10) || 0;
      AIPE.WorldSim.jumpToEra(world, jIdx);
      if (AIPE.WorldNav && AIPE.WorldNav.ensurePlayerUnstuck) AIPE.WorldNav.ensurePlayerUnstuck(world);
      phoneUi.open = false;
      if (AIPE.App && AIPE.App.syncFloorViews) AIPE.App.syncFloorViews({ fullFloor: true });
      else { AIPE.State.save(); AIPE.WorldView && AIPE.WorldView.renderStationOnly(); render(); }
      return true;
    }
    if (action === 'phone-open-tool') {
      var tool = el.getAttribute('data-tool') || 'codex';
      var toolOpts = {};
      if (tool === 'campaign' && AIPE.BeginnerGuide && AIPE.BeginnerGuide.getIntegrationForEra) {
        var sp = AIPE.BeginnerGuide.getIntegrationForEra(world.eraIdx || 0);
        if (sp && sp.moduleIds && sp.moduleIds[0]) toolOpts.modId = sp.moduleIds[0];
      }
      phoneUi.open = false;
      render();
      AIPE.App && AIPE.App.openTool(tool, toolOpts);
      return true;
    }
    if (action === 'phone-toggle-llm' && AIPE.OptionalLLM) {
      var cur = AIPE.OptionalLLM.getConfig();
      AIPE.OptionalLLM.saveConfig({ enabled: !cur.enabled });
      phoneUi.llmStatus = !cur.enabled ? 'External AI enabled (' + cur.provider + ').' : 'Switched to Offline Brain.';
      phoneUi.llmStatusOk = true;
      render();
      AIPE.WorldView && AIPE.WorldView.renderStationOnly && AIPE.WorldView.renderStationOnly();
      return true;
    }
    if (action === 'phone-save-llm' && AIPE.OptionalLLM) {
      var formCfg = readLlmFormConfig();
      var savedCfg = AIPE.OptionalLLM.saveConfig(Object.assign({ enabled: true }, formCfg));
      LLM_FIELD_IDS.forEach(function (id) { AIPE.KeepTyping.done(document.getElementById(id)); });
      phoneUi.llmStatus = 'Saved ' + savedCfg.provider + ' (' + savedCfg.model + ').';
      phoneUi.llmStatusOk = true;
      AIPE.toast && AIPE.toast('Saved external AI companion configuration.', 'success');
      render();
      AIPE.WorldView && AIPE.WorldView.renderStationOnly && AIPE.WorldView.renderStationOnly();
      return true;
    }
    if (action === 'phone-test-llm' && AIPE.OptionalLLM && AIPE.OptionalLLM.testConnection) {
      var testCfg = readLlmFormConfig();
      phoneUi.llmStatus = 'Testing ' + (testCfg.provider || 'ollama') + '...';
      phoneUi.llmStatusOk = true;
      render();
      AIPE.OptionalLLM.testConnection(testCfg, function (err, reply) {
        if (err) {
          phoneUi.llmStatus = 'Failed: ' + err.message;
          phoneUi.llmStatusOk = false;
          AIPE.toast && AIPE.toast('AI test failed: ' + err.message, 'warn');
        } else {
          phoneUi.llmStatus = 'Connected! Reply: ' + reply;
          phoneUi.llmStatusOk = true;
          AIPE.toast && AIPE.toast('AI Connected: ' + reply, 'success');
        }
        render();
      });
      return true;
    }
    return false;
  }

  AIPE.PhoneView = {
    render: render,
    handleAction: handleAction,
    // F36: a Station window opened, closed or was drawn again. An open Phone is left alone, with its typed text.
    placeButton: function () { if (!phoneUi.open) render(); },
    isOpen: function () { return phoneUi.open; },
    openSettings: function () { phoneUi.open = true; phoneUi.tab = 'settings'; render(); },
    close: function () { phoneUi.open = false; render(); }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.PhoneView;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
