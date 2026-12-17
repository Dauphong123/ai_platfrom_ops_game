(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // F25 beginner dictionary helper. Underlines known technical words in already-escaped HTML
  // as clickable buttons; a click shows the plain-words definition from AIPE.BEGINNER_TERMS.
  var NO_LINK_TAGS = ['code', 'pre', 'kbd', 'button', 'a', 'textarea'];
  var WORD_CHAR_BEFORE = '(?<![\\w./-])';
  var WORD_CHAR_AFTER = '(?![\\w/-]|\\.\\w)';

  var index = null;

  function getTerms() {
    if (AIPE.BEGINNER_TERMS) return AIPE.BEGINNER_TERMS;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      return require('../data/beginner-terms.js').BEGINNER_TERMS;
    }
    return [];
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Lowercase spelling -> term, plus one regex that tries longer spellings first.
  function buildIndex() {
    var byWord = {};
    var byId = {};
    getTerms().forEach(function (t) {
      byId[t.id] = t;
      [t.word].concat(t.aliases || []).forEach(function (w) { byWord[w.toLowerCase()] = t; });
    });
    var spellings = Object.keys(byWord).sort(function (a, b) { return b.length - a.length; });
    var pattern = WORD_CHAR_BEFORE + '(' + spellings.map(escapeRegex).join('|') + ')' + WORD_CHAR_AFTER;
    return { byWord: byWord, byId: byId, re: new RegExp(pattern, 'gi') };
  }

  function getIndex() {
    if (!index) index = buildIndex();
    return index;
  }

  function linkText(text, seen, idx) {
    return text.replace(idx.re, function (match) {
      var term = idx.byWord[match.toLowerCase()];
      if (!term || seen[term.id]) return match;
      seen[term.id] = true;
      return '<button type="button" class="term-link" data-term-id="' + term.id + '" aria-expanded="false">' + match + '</button>';
    });
  }

  function tagName(tag) {
    var m = /^<\/?\s*([a-z0-9]+)/i.exec(tag);
    return m ? m[1].toLowerCase() : '';
  }

  // Link the first mention of each dictionary word in `html` (already escaped).
  // Pass the same `seen` object across calls to link each word once per panel.
  function linkify(html, seen) {
    if (!html) return '';
    var idx = getIndex();
    var seenMap = seen || {};
    var skipDepth = 0;
    return String(html).split(/(<[^>]*>)/).map(function (part) {
      if (part.charAt(0) === '<') {
        if (NO_LINK_TAGS.indexOf(tagName(part)) !== -1 && !/\/>$/.test(part)) {
          skipDepth += part.charAt(1) === '/' ? -1 : 1;
          if (skipDepth < 0) skipDepth = 0;
        }
        return part;
      }
      return skipDepth > 0 ? part : linkText(part, seenMap, idx);
    }).join('');
  }

  function definitionHtml(id) {
    var term = getIndex().byId[id];
    if (!term) return '';
    return '<span class="term-def" role="note" data-term-def="' + esc(term.id) + '">' +
      '<strong>' + esc(term.word) + ':</strong> ' + esc(term.plain) + '</span>';
  }

  // Show or hide the definition card right after a clicked term button.
  function toggleDefinition(btn) {
    if (!btn || !btn.getAttribute) return;
    var id = btn.getAttribute('data-term-id');
    var next = btn.nextElementSibling;
    if (next && next.getAttribute && next.getAttribute('data-term-def') === id) {
      next.parentNode.removeChild(next);
      btn.setAttribute('aria-expanded', 'false');
      return;
    }
    var html = definitionHtml(id);
    if (!html) return;
    btn.insertAdjacentHTML('afterend', html);
    btn.setAttribute('aria-expanded', 'true');
  }

  var api = { linkify: linkify, definitionHtml: definitionHtml, toggleDefinition: toggleDefinition };
  AIPE.BeginnerTerms = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
