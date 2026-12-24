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

  // F38: pressing the mouse button or Tab confirms a typed number before the click happens or the next field
  // gets the focus. Drawing the screen again at that moment would remove what the player is going to.
  var pressing = false;
  var openList = null; // the dropdown whose list the player has just opened
  var enterDown = false;
  var waiting = [];

  function release() {
    pressing = false;
    openList = null;
    var draws = waiting;
    waiting = [];
    draws.forEach(function (draw) { draw(); });
  }

  // The click follows its mouseup, and the focus its Tab key, in the same task. A new task starts after them.
  function releaseSoon() {
    setTimeout(release, 0);
  }

  function onMouseDown(e) {
    pressing = true;
    openList = e.button === 0 && e.target.tagName === 'SELECT' ? e.target : null;
  }

  function onKeyDown(e) {
    if (e.key === 'Tab') {
      pressing = true;
      releaseSoon();
    } else if (e.key === 'Enter') {
      enterDown = true;
      setTimeout(function () { enterDown = false; }, 0);
    }
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    // Drawing again would close an open list, so that waits until the player picks an option or leaves it.
    window.addEventListener('mouseup', function () { if (!openList) releaseSoon(); }, true);
    ['change', 'focusout'].forEach(function (type) {
      window.addEventListener(type, function (e) { if (openList && e.target === openList) releaseSoon(); }, true);
    });
    // A press can also end without a mouseup on the page.
    ['dragend', 'contextmenu'].forEach(function (type) { window.addEventListener(type, releaseSoon, true); });
    // A field losing the focus also comes by here; only the browser window losing it ends the press.
    window.addEventListener('blur', function (e) { if (e.target === window) releaseSoon(); }, true);
  }

  // Runs draw now, or right after the click or Tab that is going on.
  function afterPress(draw) {
    if (pressing) waiting.push(draw);
    else draw();
  }

  function isEnterDown() {
    return enterDown;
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

  // A number box does not give its cursor position, but the page's selection holds the text selected in it.
  function isAllSelected(el) {
    return el.type === 'number' && el.value !== '' && String(window.getSelection()) === el.value;
  }

  function parentsOf(el, host) {
    var parents = [];
    for (var box = el.parentElement; box && box !== host; box = box.parentElement) parents.push(box);
    return parents;
  }

  function noteFields(host) {
    var active = document.activeElement;
    return Array.from(host.querySelectorAll(FIELDS)).map(function (el) {
      return {
        key: fieldKey(el),
        unsaved: isUnsaved(el),
        value: el.value,
        focused: el === active,
        allSelected: el === active && isAllSelected(el),
        scrolls: el === active ? parentsOf(el, host).map(function (box) { return box.scrollTop; }) : [],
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
      // New boxes start scrolled to the top, which could hide the field.
      parentsOf(el, host).forEach(function (box, i) { if (note.scrolls[i]) box.scrollTop = note.scrolls[i]; });
      el.focus({ preventScroll: true });
      if (note.start !== null) el.setSelectionRange(note.start, note.end);
      else if (note.allSelected) el.select();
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

  AIPE.KeepTyping = { redraw: redraw, replace: replace, done: done, afterPress: afterPress, isEnterDown: isEnterDown };
})(typeof globalThis !== 'undefined' ? globalThis : window);
