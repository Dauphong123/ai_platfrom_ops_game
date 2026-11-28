(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var TEAM = {
    company: {
      name: 'Kestrel AI',
      location: 'Berlin',
      tagline: 'Scaling an open-weight AI copilot from Day 1 endpoint to enterprise-governed production.'
    },
    defaultPlayer: 'Alex',
    playerProfile: {
      id: 'player',
      name: 'Alex',
      role: 'AI Platform Engineer',
      portrait: 'assets/portraits/player.png',
      accent: 'cyan'
    },
    npcs: {
      maya: {
        id: 'maya',
        name: 'Maya Lin',
        initials: 'ML',
        role: 'Staff SRE / Infra Lead',
        shortRole: 'SRE Lead',
        accent: 'accent',
        portrait: 'assets/portraits/maya.png',
        defaultTrust: 60,
        personality: 'Methodical, telemetry-driven on-call veteran who insists every claim is backed by logs and SLO math.',
        priorities: ['Low p95 latency', 'Graceful drains', 'Blameless 6-step triage'],
        bio: 'Methodical on-call veteran who insists every fix starts with evidence.'
      },
      devon: {
        id: 'devon',
        name: 'Devon Park',
        initials: 'DP',
        role: 'Senior ML Researcher',
        shortRole: 'ML Lead',
        accent: 'ok',
        portrait: 'assets/portraits/devon.png',
        defaultTrust: 60,
        personality: 'Fast-moving model architect focused on response quality, retrieval grounding, and eval rigor.',
        priorities: ['Model accuracy', 'RAG citation quality', 'Fast iteration'],
        bio: 'Builds models and prompts fast; depends on your infra to stay streaming.'
      },
      priya: {
        id: 'priya',
        name: 'Priya Nair',
        initials: 'PN',
        role: 'VP of Engineering & FinOps',
        shortRole: 'VP Eng',
        accent: 'warn',
        portrait: 'assets/portraits/priya.png',
        defaultTrust: 55,
        personality: 'Sharp engineering executive balancing enterprise launch readiness against GPU unit economics.',
        priorities: ['Cost per 1M tokens', 'GPU utilization', 'Predictable scale'],
        bio: 'Guards cloud spend, unit economics, and customer launch SLOs.'
      },
      lukas: {
        id: 'lukas',
        name: 'Lukas Weber',
        initials: 'LW',
        role: 'Security & Compliance Lead',
        shortRole: 'Security',
        accent: 'err',
        portrait: 'assets/portraits/lukas.png',
        defaultTrust: 55,
        personality: 'Rigorous defender focused on prompt injection, tenant ACL isolation, signed artifacts, and EU AI Act auditability.',
        priorities: ['Tenant isolation', 'Guardrail safety', 'Full audit lineage'],
        bio: 'Enforces tenant isolation, signed artifacts, and EU AI Act traceability.'
      },
      elena: {
        id: 'elena',
        name: 'Elena Vance',
        initials: 'EV',
        role: 'Product Manager',
        shortRole: 'Product',
        accent: 'cyan',
        portrait: 'assets/portraits/elena.png',
        defaultTrust: 60,
        personality: 'Customer-obsessed product lead pushing for responsive streaming UX, grounded citations, and Friday launch dates.',
        priorities: ['Launch velocity', 'Perceived speed', 'User trust'],
        bio: 'Champions customer launch timelines, snappy streaming UX, and real adoption.'
      }
    }
  };

  AIPE.TEAM = TEAM;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = TEAM;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
