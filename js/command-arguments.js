(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // The words and flags after a Desk command. This file only reads text; it knows nothing about the world.

  function unsupportedMessage(part, command, hint) {
    return 'error: the Desk does not support "' + part + '" in ' + command + '. ' + hint;
  }

  // True when low is the command itself or the command with something after it.
  function isCommand(low, name) {
    return low.indexOf(name) === 0 && (low.length === name.length || /[\s|<>;&]/.test(low[name.length]));
  }

  // Calls visit(character, index) for every character outside quotes. Returns the quote that is never closed, or ''.
  function eachUnquoted(text, visit) {
    var quote = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if ((ch === '"' || ch === "'") && text[i - 1] !== '\\') quote = quote === ch ? '' : (quote || ch);
      else if (!quote) visit(ch, i);
    }
    return quote;
  }

  // The first pipe, redirect or separator outside quotes and everything after it, or ''.
  function findShellOperator(args) {
    var at = -1;
    eachUnquoted(args, function (ch, i) { if (at === -1 && /[|<>;&]/.test(ch)) at = i; });
    return at === -1 ? '' : args.slice(at);
  }

  function findOpenQuote(args) {
    return eachUnquoted(args, function () {});
  }

  // Splits at spaces outside quotes. The words keep their quotes.
  function splitWords(args) {
    var words = [];
    var start = 0;
    eachUnquoted(args, function (ch, i) {
      if (!/\s/.test(ch)) return;
      words.push(args.slice(start, i));
      start = i + 1;
    });
    words.push(args.slice(start));
    return words.filter(Boolean);
  }

  // The text a shell passes on: "it's" becomes it's.
  function unquote(word) {
    return word.replace(/\\(["'])|"((?:\\.|[^"\\])*)"|'([^']*)'/g, function (all, escaped, inDouble, inSingle) {
      if (escaped) return escaped;
      return inDouble !== undefined ? inDouble.replace(/\\(["\\])/g, '$1') : inSingle;
    });
  }

  // Reads one word that starts with a dash as [{ flag, value }], or null when the Desk does not support it.
  // A flag that still needs its value gets value: null.
  function readFlagWord(word, flags) {
    var has = function (flag) { return Object.prototype.hasOwnProperty.call(flags, flag); };
    if (word.indexOf('--') === 0) {
      var equals = word.indexOf('=');
      var flag = equals === -1 ? word : word.slice(0, equals);
      if (!has(flag) || (equals !== -1 && !flags[flag].takesValue)) return null;
      return [{ flag: flag, value: equals === -1 ? null : unquote(word.slice(equals + 1)) }];
    }
    var found = [];
    // -am "x" means -a -m "x", and -mx means -m x.
    for (var i = 1; i < word.length; i++) {
      var short = '-' + word[i];
      if (!has(short)) return null;
      var rest = word.slice(i + 1);
      var takesRest = flags[short].takesValue && rest !== '';
      found.push({ flag: short, value: takesRest ? unquote(rest) : null });
      if (takesRest) break;
    }
    return found.length ? found : null;
  }

  // Splits the text after a command into words. flags maps each supported flag to the name it gets in found, or to
  // { name, takesValue, isRepeatable, isValue } when it has a value; values then holds the text of that flag.
  // isValue tells whether the next word is the value; with it the value is optional.
  // unsupported is the first part the Desk does not support, or ''. After -- every word is a path.
  // missingValue is a flag that got no value, or ''.
  function parseArguments(args, flags) {
    var parsed = { words: [], found: {}, values: {}, unsupported: findShellOperator(args), missingValue: '' };
    if (parsed.unsupported) return parsed;
    var rules = {};
    Object.keys(flags).forEach(function (flag) {
      rules[flag] = typeof flags[flag] === 'string' ? { name: flags[flag] } : flags[flag];
    });
    var onlyPaths = false;
    var words = splitWords(args);
    for (var i = 0; i < words.length && !parsed.unsupported; i++) {
      var word = words[i];
      if (onlyPaths || word[0] !== '-') { parsed.words.push(word); continue; }
      if (word === '--') { onlyPaths = true; continue; }
      var read = readFlagWord(word, rules);
      if (!read) { parsed.unsupported = word; break; }
      for (var j = 0; j < read.length; j++) {
        var rule = rules[read[j].flag];
        if (rule.takesValue) {
          if (parsed.found[rule.name] && !rule.isRepeatable) { parsed.unsupported = word; break; }
          var value = read[j].value;
          var next = i + 1 < words.length ? unquote(words[i + 1]) : null;
          if (value === null && next !== null && (!rule.isValue || rule.isValue(next))) {
            value = next;
            i++;
          }
          if (value === null) parsed.missingValue = parsed.missingValue || (rule.isValue ? '' : read[j].flag);
          else parsed.values[rule.name] = value;
        }
        parsed.found[rule.name] = true;
      }
    }
    return parsed;
  }

  // The files kubectl apply names with -f or --filename; none when one of them has no file.
  // unsupported is the first part the Desk does not support, or ''.
  function parseApplyArguments(args) {
    var parsed = { files: [], unsupported: findShellOperator(args) };
    var isFileMissing = false;
    var words = splitWords(args);
    for (var i = 0; i < words.length && !parsed.unsupported; i++) {
      var word = words[i];
      var withValue = word.match(/^(?:-f|--filename)=(.*)$/);
      var value = null;
      if (withValue) value = withValue[1];
      else if (word === '-f' || word === '--filename') {
        value = words[i + 1] && words[i + 1][0] !== '-' ? words[++i] : '';
      } else if (word !== '-R' && word !== '--recursive') parsed.unsupported = word;
      if (value === '') isFileMissing = true;
      if (value) parsed.files = parsed.files.concat(value.split(',').filter(Boolean));
    }
    if (isFileMissing) parsed.files = [];
    return parsed;
  }

  AIPE.CommandArguments = {
    unsupportedMessage: unsupportedMessage,
    isCommand: isCommand,
    findShellOperator: findShellOperator,
    findOpenQuote: findOpenQuote,
    unquote: unquote,
    parseArguments: parseArguments,
    parseApplyArguments: parseApplyArguments
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.CommandArguments;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
