(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // F25 pretend terminal for the Primers. It runs nothing: it compares one typed line with the
  // current task and answers in plain words. A session is plain data ({ primerId, taskIdx, misses }),
  // and submit() returns a new one, so a view can keep and save it however it likes.
  var MISSES_BEFORE_HINT_GLOWS = 2;
  var MAX_TYPO_DISTANCE = 2;

  // Programs a curious beginner may try that no Primer asks for.
  var OTHER_REAL_PROGRAMS = ['cp', 'mv', 'rm', 'mkdir', 'touch', 'echo', 'man', 'nano', 'vim', 'vi', 'less', 'head', 'tail',
    'grep', 'find', 'sudo', 'exit', 'ssh', 'python', 'python3', 'pip', 'node', 'npm', 'make', 'whoami', 'date', 'top', 'ps', 'dir', 'cls'];

  function getPrimers() {
    if (AIPE.PRIMERS) return AIPE.PRIMERS;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      return require('../data/primers.js').PRIMERS;
    }
    return [];
  }

  function getPrimer(id) {
    return getPrimers().find(function (p) { return p.id === id; }) || null;
  }

  // Forgive what a beginner cannot see: extra spaces, a copied "$" prompt and curly quotes.
  function normalize(line) {
    return String(line == null ? '' : line)
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2018\u2019]/g, "'")
      .trim()
      .replace(/^\$\s+/, '')
      .replace(/\s+/g, ' ');
  }

  function clampTaskIdx(primer, raw) {
    if (typeof raw !== 'number' || !isFinite(raw)) return 0;
    return Math.max(0, Math.min(primer.tasks.length, Math.floor(raw)));
  }

  function createSession(primerId, saved) {
    var primer = getPrimer(primerId);
    if (!primer) return null;
    return { primerId: primerId, taskIdx: clampTaskIdx(primer, saved && saved.taskIdx), misses: 0 };
  }

  function currentTask(session) {
    return getPrimer(session.primerId).tasks[session.taskIdx] || null;
  }

  function isFinished(session) {
    return currentTask(session) === null;
  }

  function hintGlows(session) {
    return !isFinished(session) && session.misses >= MISSES_BEFORE_HINT_GLOWS;
  }

  function hint(session) {
    var task = currentTask(session);
    return task ? task.command : '';
  }

  function spellings(task) {
    return [task.command].concat(task.accept || []).map(normalize);
  }

  function solves(task, line) {
    return spellings(task).indexOf(line) !== -1;
  }

  function program(line) {
    return line.split(' ')[0];
  }

  // Number of single-letter edits (a swap of two neighbours counts as one) between two words.
  function editDistance(a, b) {
    var rows = [];
    for (var i = 0; i <= a.length; i++) {
      rows[i] = [i];
      for (var j = 1; j <= b.length; j++) {
        if (i === 0) { rows[0][j] = j; continue; }
        var cost = a[i - 1] === b[j - 1] ? 0 : 1;
        rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
        var swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
        if (swapped) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
    return rows[a.length][b.length];
  }

  function closestProgram(word, known) {
    var best = null;
    var bestDistance = Math.min(MAX_TYPO_DISTANCE, word.length - 1) + 1;
    known.forEach(function (name) {
      var d = editDistance(word.toLowerCase(), name);
      if (d < bestDistance) { best = name; bestDistance = d; }
    });
    return best;
  }

  function explainSameProgram(line, task) {
    var name = program(line);
    if (line === name) {
      return '"' + name + '" is right, but it needs more after it. Tell it what to work on, then press Enter.';
    }
    if (/^git commit\b/.test(line)) {
      return 'On a real computer any message works. For this lesson, use the -m part with the message "first commit", in quotes.';
    }
    var wanted = spellings(task).join(' ').split(' ');
    var odd = line.split(' ').find(function (word) { return wanted.indexOf(word) === -1; });
    return '"' + name + '" is right, but ' +
      (odd ? '"' + odd + '" is not what this task needs.' : 'something is missing or in a different order.') +
      ' Read the task again and check each word.';
  }

  // Why a line did not solve the task. Most specific reason first.
  function explainMiss(primer, session, line) {
    var task = primer.tasks[session.taskIdx];
    var answers = spellings(task);
    var lower = line.toLowerCase();
    var squashed = line.replace(/ /g, '');

    if (answers.some(function (a) { return a.toLowerCase() === lower; })) {
      return 'Almost! Capital and small letters matter in a terminal: "README.txt" and "readme.txt" are two different names. Check your letters.';
    }
    if (answers.some(function (a) { return a.replace(/ /g, '') === squashed; })) {
      return 'Almost! Check the spaces. The terminal uses spaces to tell where one word ends and the next begins.';
    }
    var otherIdx = primer.tasks.findIndex(function (t) { return solves(t, line); });
    if (otherIdx !== -1) {
      return otherIdx < session.taskIdx
        ? 'You already did that one, and it worked. Now look at the current task.'
        : 'Good command, but it belongs to a later task. Do the current task first.';
    }

    var name = program(line);
    if (name === program(answers[0])) return explainSameProgram(line, task);

    var known = getPrimers().reduce(function (names, p) {
      return names.concat(p.tasks.map(function (t) { return program(t.command); }));
    }, []);
    if (known.indexOf(name) !== -1 || OTHER_REAL_PROGRAMS.indexOf(name) !== -1) {
      return '"' + name + '" is a real command, but not the one for this task. Nothing is broken: read the task again.';
    }
    var guess = closestProgram(name, known);
    if (guess) return 'The terminal does not know "' + name + '". Did you mean "' + guess + '"? One wrong letter is enough to confuse it.';
    return 'The terminal does not know a command called "' + name + '". The first word must be the name of a program. Press Hint if you are stuck.';
  }

  function answer(session, kind, message) {
    return { kind: kind, message: message || '', output: [], simulated: false, session: session };
  }

  // Judge one typed line. kind: 'correct' | 'wrong' | 'help' | 'clear' | 'empty' | 'finished'.
  function submit(session, rawLine) {
    var line = normalize(rawLine);
    var primer = getPrimer(session.primerId);
    var task = currentTask(session);
    if (!task) return answer(session, 'finished', 'All tasks are done. Go on to the quick check.');
    if (!line) return answer(session, 'empty');
    if (line.toLowerCase() === 'clear') return answer(session, 'clear');
    if (line.toLowerCase() === 'help') {
      return answer(session, 'help', 'Your task: ' + task.goal + ' Type a command and press Enter. Press Hint to have it typed for you.');
    }
    if (solves(task, line)) {
      return {
        kind: 'correct',
        message: task.explain,
        output: task.output.slice(),
        simulated: !task.real,
        session: { primerId: session.primerId, taskIdx: session.taskIdx + 1, misses: 0 }
      };
    }
    var missed = { primerId: session.primerId, taskIdx: session.taskIdx, misses: session.misses + 1 };
    return answer(missed, 'wrong', explainMiss(primer, session, line));
  }

  var api = {
    getPrimer: getPrimer,
    createSession: createSession,
    currentTask: currentTask,
    isFinished: isFinished,
    hintGlows: hintGlows,
    hint: hint,
    submit: submit
  };
  AIPE.PrimerEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
