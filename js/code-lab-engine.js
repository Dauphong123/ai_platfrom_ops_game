(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var MAX_SLOT_CHARS = 200;
  var CLIENT_COUNT = 100;
  var BASE_DELAY_S = 0.5;
  var IDLE_TIMEOUT_S = 60;
  var GRACE_S = 30;
  var STREAM_REMAINING_S = [8, 14, 20];

  function labs() {
    return AIPE.CODE_LABS || [];
  }

  function getLab(id) {
    for (var i = 0; i < labs().length; i++) if (labs()[i].id === id) return labs()[i];
    return null;
  }

  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fail(slot, message, tag) {
    return { id: slot.id, ok: false, tag: tag || 'invalid', value: null, message: message };
  }

  function parseNumber(slot, norm) {
    if (slot.allowNone && norm === 'None') return { value: null };
    var n = Number(norm);
    if (norm === '' || !isFinite(n)) return { error: 'Expected a number' + (slot.allowNone ? ' or None.' : '.') };
    return { value: n };
  }

  function parseSlot(slot, raw, ctx) {
    if (typeof raw !== 'string' || !raw.trim()) return fail(slot, 'Fill this slot.', 'empty');
    if (raw.length > MAX_SLOT_CHARS) return fail(slot, 'Too long (max ' + MAX_SLOT_CHARS + ' characters).', 'too-long');
    var norm = raw.replace(/\s+/g, '');
    if (slot.kind === 'number') {
      var p = parseNumber(slot, norm);
      if (p.error) return fail(slot, p.error, 'nan');
      var note = slot.judge(p.value, ctx || {});
      return { id: slot.id, ok: !note, tag: note ? 'out-of-range' : 'ok', value: p.value, message: note || 'OK' };
    }
    for (var i = 0; i < slot.rules.length; i++) {
      var r = slot.rules[i];
      if (r.re.test(norm)) return { id: slot.id, ok: r.good, tag: r.tag, value: norm, message: r.good ? 'OK' : r.note };
    }
    return fail(slot, 'Not recognised. Hint: ' + slot.placeholder + '.', 'unknown');
  }

  function renderCode(lab, answers) {
    var a = answers && typeof answers === 'object' ? answers : {};
    return lab.skeleton.replace(/\{\{(\w+)\}\}/g, function (m, id) {
      var v = a[id];
      return typeof v === 'string' && v.trim() ? v.trim() : '___';
    });
  }

  function simSharedClient(t) {
    var requests = 200;
    var concurrency = 20;
    var findings = [];
    var handshakes = t.created_in === 'per-request' ? requests : concurrency + (t.max_keepalive < concurrency ? requests / 2 : 0);
    if (handshakes >= requests) findings.push('No connection reuse: ' + handshakes + ' TCP/TLS handshakes for ' + requests + ' requests.');
    if (t.read_timeout !== null && t.read_timeout < 30) {
      findings.push('ReadTimeout after ' + t.read_timeout + ' s: the first token takes 8 s to 30 s under load, so slow requests fail.');
    }
    if (t.closer !== 'aclose') findings.push('Pool leaked at shutdown: the client was never awaited closed.');
    return { findings: findings, stats: [handshakes + ' handshakes for ' + requests + ' requests (' + Math.round((1 - handshakes / requests) * 100) + '% reused)'] };
  }

  function simRetry(t, seed) {
    var rand = rng(seed);
    var findings = [];
    var buckets = {};
    var delay = BASE_DELAY_S;
    var maxBucket = 0;
    for (var c = 0; c < CLIENT_COUNT; c++) {
      var sleep = t.jitter === 'full' ? rand() * delay : delay;
      var bucket = Math.floor(sleep * 10);
      buckets[bucket] = (buckets[bucket] || 0) + 1;
      if (buckets[bucket] > maxBucket) maxBucket = buckets[bucket];
    }
    if (maxBucket > CLIENT_COUNT / 2) findings.push('Thundering herd: ' + maxBucket + ' of ' + CLIENT_COUNT + ' clients retried in the same 100 ms.');
    if (t.backoff !== 'exponential') findings.push('No exponential backoff: waits stay ' + (t.backoff === 'linear' ? 'linear' : 'at ' + BASE_DELAY_S + ' s') + ' while the upstream is down.');
    var midStreamFailures = 20;
    var tokensBefore = 5;
    var dup = t.retry_if === 'always' ? midStreamFailures * tokensBefore : 0;
    if (dup) findings.push('Retried after the first byte: ' + dup + ' duplicate tokens reached clients.');
    return { findings: findings, stats: ['busiest 100 ms retry window: ' + maxBucket + ' of ' + CLIENT_COUNT + ' clients', dup + ' duplicate tokens'] };
  }

  function simSse(t) {
    var findings = [];
    var stall = 90;
    if (t.interval >= IDLE_TIMEOUT_S) findings.push('Load balancer idle timeout (' + IDLE_TIMEOUT_S + ' s) closed the stream during a ' + stall + ' s model stall.');
    var cut = STREAM_REMAINING_S.filter(function (r) { return r > t.drain_timeout; }).length;
    if (t.drain_timeout >= GRACE_S) findings.push('SIGKILL at ' + GRACE_S + ' s: a ' + t.drain_timeout + ' s drain never finishes inside the grace period.');
    else if (cut > 0) findings.push('In-flight streams truncated: ' + cut + ' of ' + STREAM_REMAINING_S.length + ' cut after ' + t.drain_timeout + ' s.');
    return { findings: findings, stats: ['longest idle gap ' + Math.min(t.interval, stall) + ' s (limit ' + IDLE_TIMEOUT_S + ' s)', cut + ' of ' + STREAM_REMAINING_S.length + ' streams cut at shutdown'] };
  }

  var SIMS = { 'lab-shared-client': simSharedClient, 'lab-retry-first-byte': simRetry, 'lab-sse-drain': simSse };

  function checkLab(lab, answers, seed) {
    var a = answers && typeof answers === 'object' ? answers : {};
    var ctx = {};
    var tags = {};
    var slots = lab.slots.map(function (slot) {
      var res = parseSlot(slot, a[slot.id], ctx);
      if (res.tag !== 'empty' && res.tag !== 'too-long' && res.tag !== 'nan' && res.tag !== 'unknown') {
        ctx[slot.id] = res.value;
        tags[slot.id] = slot.kind === 'number' ? res.value : res.tag;
      }
      return res;
    });
    var parsedAll = lab.slots.every(function (s) { return tags[s.id] !== undefined; });
    var sim = parsedAll ? SIMS[lab.id](tags, seed || 1) : null;
    var findings = sim ? sim.findings : [];
    var passed = slots.every(function (s) { return s.ok; }) && findings.length === 0;
    return { passed: passed, slots: slots, findings: findings, stats: sim ? sim.stats : [] };
  }

  var Engine = { getLab: getLab, parseSlot: parseSlot, checkLab: checkLab, renderCode: renderCode };
  AIPE.CodeLabEngine = Engine;
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
