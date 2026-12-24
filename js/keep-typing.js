(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // F37: drawing a screen again replaces its text boxes. This puts back what the player typed or chose but
  // has not sent or saved yet, with the cursor and the focus.
  var FIELDS = 'input, select, textarea';

  // Removing a half-typed field makes the browser send its change event, which would confirm the text.
  var replacing = false;
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('change', function (e) {
      if (replacing) e.stopImmediatePropagation();
    }, true);
  }

  // F38: pressing the mouse button confirms a typed number before the click happens. Drawing the screen again
  // at that moment would remove the control under the mouse, and the browser would drop the click.
  var pressing = false;
  var waiting = [];

  function release() {
    pressing = false;
    if (!waiting.length) return;
    var draws = waiting;
    waiting = [];
    draws.forEach(function (draw) { draw(); });
  }

  // The click follows its mouseup in the same task, so a new task starts after it.
  function releaseAfterClick() {
    setTimeout(release, 0);
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('mousedown', function () { pressing = true; }, true);
    // A press can also end without a mouseup on the page.
    ['mouseup', 'dragend', 'contextmenu', 'blur'].forEach(function (type) {
      window.addEventListener(type, function (e) {
        if (type === 'blur' && e.target !== window) return; // a field lost the focus, not the browser window
        releaseAfterClick();
      }, true);
    });
  }

  // Runs draw now, or right after the click when the mouse button is down.
  function afterPress(draw) {
    if (pressing) waiting.push(draw);
    else draw();
  }

  // Runs draw, which removes fields, without confirming what is half typed in them.
  function replace(draw) {
    replacing = true;
    try {
      draw();
    } finally {
      replacing = false;
    }
  }

  function fieldKey(el) {
    return el.id || [el.getAttribute('data-file'), el.getAttribute('data-key')].join('|');
  }

  function isUnsaved(el) {
    if (el.validity && el.validity.badInput) return false; // like "1e": the browser does not tell what was typed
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

  function cursorToEnd(numberBox) {
    numberBox.type = 'text'; // a number box cannot place its cursor
    numberBox.setSelectionRange(numberBox.value.length, numberBox.value.length);
    numberBox.type = 'number';
  }

  // The browser confirms only what was typed into this very box, so a number put back confirms itself.
  function confirmLater(numberBox) {
    var confirm = function () {
      if (replacing || !numberBox.isConnected || !isUnsaved(numberBox)) return;
      numberBox.dispatchEvent(new Event('change', { bubbles: true }));
    };
    numberBox.addEventListener('blur', confirm);
    numberBox.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      confirm();
    });
  }

  function putBack(host, notes) {
    var fields = Array.from(host.querySelectorAll(FIELDS));
    notes.forEach(function (note) {
      var el = fields.find(function (field) { return fieldKey(field) === note.key; });
      if (!el) return;
      if (note.unsaved) el.value = note.value;
      if (note.unsaved && el.type === 'number') confirmLater(el);
      if (!note.focused) return;
      el.focus({ preventScroll: true });
      if (note.start !== null) el.setSelectionRange(note.start, note.end);
      else if (el.type === 'number') cursorToEnd(el);
    });
  }

  // Runs draw, which replaces the content of host. Call it only when draw shows the same screen again.
  function redraw(host, draw) {
    if (!host.querySelectorAll) return draw(); // the test page in tests/vm-harness.mjs has no real fields
    var notes = noteFields(host);
    replace(draw);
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

  AIPE.KeepTyping = { redraw: redraw, replace: replace, done: done, afterPress: afterPress };
})(typeof globalThis !== 'undefined' ? globalThis : window);
