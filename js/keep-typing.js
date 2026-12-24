(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // F37: drawing a screen again replaces its text boxes. This puts back what the player typed or chose but
  // has not sent or saved yet, with the cursor and the focus.
  var FIELDS = 'input, select, textarea';

  function fieldKey(el) {
    return el.id || [el.getAttribute('data-file'), el.getAttribute('data-key')].join('|');
  }

  function isUnsaved(el) {
    if (el.tagName !== 'SELECT') return el.value !== el.defaultValue;
    var chosen = el.options[el.selectedIndex];
    return !!chosen && !chosen.defaultSelected;
  }

  function noteFields(host) {
    var active = document.activeElement;
    return Array.from(host.querySelectorAll(FIELDS)).map(function (el) {
      return {
        key: fieldKey(el),
        unsaved: isUnsaved(el),
        value: el.value,
        focused: el === active,
        // Number boxes and lists have no cursor position.
        start: el === active && el.tagName !== 'SELECT' ? el.selectionStart : null,
        end: el === active && el.tagName !== 'SELECT' ? el.selectionEnd : null
      };
    }).filter(function (note) { return note.unsaved || note.focused; });
  }

  function putBack(host, notes) {
    var fields = Array.from(host.querySelectorAll(FIELDS));
    notes.forEach(function (note) {
      var el = fields.find(function (field) { return fieldKey(field) === note.key; });
      if (!el) return;
      if (note.unsaved) el.value = note.value;
      if (!note.focused) return;
      el.focus({ preventScroll: true });
      if (note.start !== null) el.setSelectionRange(note.start, note.end);
    });
  }

  // Runs draw, which replaces the content of host. Call it only when draw shows the same screen again.
  function redraw(host, draw) {
    if (!host.querySelectorAll) return draw(); // the test page in tests/vm-harness.mjs has no real fields
    var notes = noteFields(host);
    draw();
    putBack(host, notes);
  }

  // The text was sent, saved or confirmed: the next redraw shows the game's own value.
  // Anything typed after this counts as unsaved again.
  function done(el) {
    if (!el) return;
    if (el.tagName !== 'SELECT') {
      el.defaultValue = el.value;
      return;
    }
    Array.from(el.options).forEach(function (option) { option.defaultSelected = option.selected; });
  }

  AIPE.KeepTyping = { redraw: redraw, done: done };
})(typeof globalThis !== 'undefined' ? globalThis : window);
