(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  function deps() {
    var eras = AIPE.WORLD_ERAS;
    var runbooks = AIPE.WORLD_RUNBOOKS;
    var defaults = AIPE.WORLD_REPO_DEFAULTS;
    var sim = AIPE.WorldSim;
    var bg = AIPE.BeginnerGuide;
    var schema = AIPE.FileEditorSchema;
    if ((!eras || !runbooks) && typeof require === 'function') {
      try {
        var ed = require('../data/world-eras.js');
        eras = eras || ed.WORLD_ERAS;
        runbooks = runbooks || ed.WORLD_RUNBOOKS;
        defaults = defaults || ed.WORLD_REPO_DEFAULTS;
      } catch (e) {}
    }
    if (!sim && typeof require === 'function') {
      try { sim = require('./world-sim.js'); } catch (e) {}
    }
    if (!bg && typeof require === 'function') {
      try { bg = require('./beginner-guide.js'); } catch (e) {}
    }
    if (!schema && typeof require === 'function') {
      try { schema = require('./file-editor-schema.js'); } catch (e) {}
    }
    return { ERAS: eras || [], RUNBOOKS: runbooks || {}, DEFAULTS: defaults || {}, Sim: sim, BG: bg, Schema: schema };
  }

  function terraformSim() {
    if (AIPE.TerraformSim) return AIPE.TerraformSim;
    if (typeof require === 'function') {
      try { return require('./terraform-sim.js'); } catch (e) {}
    }
    return null;
  }

  // Reads the words and flags after a command.
  var Args = AIPE.CommandArguments;
  if (!Args && typeof require === 'function') Args = require('./command-arguments.js');

  function simulatedClis() {
    if (AIPE.SimulatedClis) return AIPE.SimulatedClis;
    if (typeof require === 'function') {
      try { return require('./simulated-clis.js'); } catch (e) {}
    }
    return { isSimulated: function () { return false; } };
  }

  // One help row: commands joined by ' | ', each invented CLI suffixed with ' (sim)'.
  function helpRow(label, cmds) {
    var sim = simulatedClis();
    return '  ' + label + cmds.map(function (c) { return sim.isSimulated(c) ? c + ' (sim)' : c; }).join(' | ');
  }

  var BASE_COMMANDS = [
    'help',
    'clear',
    'ls',
    'tree',
    'cat',
    'set',
    'test',
    'status',
    'git status',
    'git diff',
    'git add .',
    'git commit -m "platform fix"',
    'git push',
    'git checkout --',
    'docker build -t ghcr.io/kestrel/proxy:v2 .',
    'docker push ghcr.io/kestrel/proxy:v2',
    'terraform init',
    'terraform plan',
    'terraform apply',
    'make up',
    'make down',
    'make rebuild-fresh',
    'docker inspect proxy',
    'ulimit -n',
    'kubectl get pods',
    'kubectl describe pod proxy',
    'kubectl logs proxy',
    'kubectl logs deploy/support-agent',
    'kubectl get netpol',
    'kubectl apply -f',
    'kubectl apply -f platform/k8s/',
    'kubectl apply -f .',
    'kubectl rollout status deploy/llm-proxy',
    'kubectl rollout restart deploy/llm-proxy',
    'kubectl taint nodes gpu-2 hardware=xid79:NoSchedule',
    'kubectl delete pod proxy',
    'curl -w',
    'curl --direct',
    'tcpdump',
    'nvidia-smi',
    'dcgmi dmon',
    'dmesg | grep -i xid',
    'nccl-test',
    'vllm metrics',
    'guidellm bench',
    'kubectl get workloads',
    'mlflow inspect',
    'litellm top-spenders',
    'promptfoo eval',
    'kubectl logs deploy/llm-gateway',
    'kubectl logs job/reindex-nightly',
    'curl localhost:6333/collections/docs',
    'kubectl cost namespace',
    'cosign verify ghcr.io/kestrel/proxy:prod',
    'audit-log query'
  ];

  function getAccessibleFiles(world, d) {
    if (world.freeExplore) return Object.keys(d.DEFAULTS);
    var era = d.ERAS[world.eraIdx || 0] || d.ERAS[0];
    return (era && era.unlockedFiles) || Object.keys(world.files || {});
  }

  function getEraCommandHints(eraIdx) {
    var map = {
      1: ['ls', 'cat runbooks/day0-lab.md', 'docker inspect proxy', 'ulimit -n', 'curl -N', 'git diff'],
      2: ['kubectl describe pod proxy', 'kubectl get netpol', 'terraform init', 'terraform plan', 'cat runbooks/k8s-gitops.md'],
      3: ['nvidia-smi', 'dcgmi dmon', 'dmesg | grep -i xid', 'cat runbooks/capacity-math.md', 'vllm metrics', 'guidellm bench', 'kubectl taint nodes gpu-2 hardware=xid79:NoSchedule'],
      4: ['kubectl get workloads', 'mlflow inspect', 'cat runbooks/training-kueue.md'],
      5: ['promptfoo eval', 'litellm top-spenders', 'kubectl logs deploy/support-agent', 'kubectl logs deploy/llm-gateway', 'kubectl logs job/reindex-nightly', 'curl localhost:6333/collections/docs', 'curl -w', 'cat runbooks/llmops-gateway.md'],
      6: ['kubectl cost namespace', 'cosign verify ghcr.io/kestrel/proxy:prod', 'audit-log query', 'kubectl get netpol', 'cat runbooks/governance-eu.md', 'git status'],
      7: ['tcpdump', 'curl --direct', 'kubectl logs proxy', 'nvidia-smi', 'make rebuild-fresh', 'cat runbooks/triage-capstone.md']
    };
    return map[eraIdx] || map[1];
  }

  function resolveRepoFile(name, files) {
    var clean = String(name || '').trim();
    if (!clean) return null;
    if (files.indexOf(clean) !== -1) return clean;
    var low = clean.toLowerCase();
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (f.toLowerCase() === low || f.split('/').pop().toLowerCase() === low) return f;
    }
    return null;
  }

  // What git checkout -- did to one file. main.tf is applied with terraform, so the Live Cluster does not run it.
  function describeCheckout(reverted) {
    var file = reverted.filePath;
    var isTerraform = /\.tf$/.test(file);
    var said;
    if (!reverted.hadLocal) {
      said = 'Nothing to discard: ' + file + (isTerraform ? ' has no edits.' : ' already matches the Live Cluster.');
    } else if (isTerraform) {
      said = 'Discarded the edits in ' + file + '. The cloud only changes with terraform apply.';
    } else {
      said = 'Discarded unapplied Working Tree edits in ' + file + '.';
    }
    if (reverted.wasStaged) said += ' The staged change was dropped too.';
    if (reverted.wasCommitted) said += ' The local commit was dropped too.';
    if (reverted.differsFromOrigin) said += ' It differs from origin/main.';
    return said;
  }

  function autocomplete(prefix, world, contextId) {
    var d = deps();
    var ctx = (contextId && String(contextId).indexOf('s0-') === 0) ? String(contextId) : 'desk';
    var p = String(prefix || '');
    var trimmed = p.replace(/^\s+/, '');
    var s0Ctx = (ctx !== 'desk' && d.BG && d.BG.getStage0CompletionContext)
      ? d.BG.getStage0CompletionContext(world, ctx)
      : null;
    var files = s0Ctx ? s0Ctx.files : getAccessibleFiles(world, d);

    if (trimmed.indexOf('set ') === 0) {
      var rest = trimmed.slice(4);
      var spIdx = rest.indexOf(' ');
      if (spIdx === -1) {
        var fTail = rest.toLowerCase();
        return files
          .filter(function (c) { return c.toLowerCase().indexOf(fTail) === 0 || c.split('/').pop().toLowerCase().indexOf(fTail) === 0; })
          .map(function (c) { return 'set ' + c; });
      }
      var fToken = rest.slice(0, spIdx);
      var afterFile = rest.slice(spIdx + 1);
      var keySpIdx = afterFile.indexOf(' ');
      if (keySpIdx !== -1) {
        var kToken = afterFile.slice(0, keySpIdx).trim();
        var vTail = afterFile.slice(keySpIdx + 1).replace(/^\s+/, '');
        var vTailLow = vTail.toLowerCase();
        var targetPath = s0Ctx ? fToken : (resolveRepoFile(fToken, files) || fToken);
        if (kToken.toLowerCase() === 'image' && !s0Ctx) {
          var pushedRef = world && world.deployState && world.deployState.lastPushedRef;
          if (pushedRef && pushedRef.toLowerCase().indexOf(vTailLow) === 0) {
            return ['set ' + fToken + ' image ' + pushedRef];
          }
        }
        if (d.Schema && d.Schema.getValueSuggestions) {
          var suggestions = d.Schema.getValueSuggestions(targetPath, kToken, world, s0Ctx ? ctx : null);
          var valMatches = suggestions
            .filter(function (s) { return !vTailLow || String(s).toLowerCase().indexOf(vTailLow) === 0; })
            .map(function (s) { return 'set ' + fToken + ' ' + kToken + ' ' + s; });
          if (valMatches.length) return valMatches;
        }
        return [];
      }
      var fSrc = '';
      var isSetting;
      if (s0Ctx) {
        fSrc = s0Ctx.resolveFileText(fToken);
        isSetting = function (k) { return s0Ctx.hasSetting(fToken, k); };
      } else {
        var targetFile = resolveRepoFile(fToken, files);
        fSrc = (targetFile && ((world.workingFiles && world.workingFiles[targetFile]) || (world.files && world.files[targetFile]))) || '';
        isSetting = function (k) { return !d.Schema || !(d.Schema.getNameProblem(targetFile, k) || d.Schema.getReadOnlyProblem(targetFile, k)); };
      }
      if (fSrc && d.Sim && d.Sim.parseKeyValues) {
        var kv = d.Sim.parseKeyValues(fSrc);
        var kTail = afterFile.toLowerCase();
        return Object.keys(kv)
          .filter(function (k) { return k.toLowerCase().indexOf(kTail) === 0 && isSetting(k); })
          .map(function (k) { return 'set ' + fToken + ' ' + k; });
      }
      return [];
    }
    if (trimmed.indexOf('cat ') === 0 || (!s0Ctx && (trimmed.indexOf('git checkout -- ') === 0 || trimmed.indexOf('kubectl apply -f ') === 0))) {
      var spaceIdx = trimmed.lastIndexOf(' ');
      var cmdHead = trimmed.slice(0, spaceIdx + 1);
      var tail = trimmed.slice(spaceIdx + 1).toLowerCase();
      var candidates = s0Ctx ? files : files.concat(Object.keys(d.RUNBOOKS));
      return candidates
        .filter(function (c) { return c.toLowerCase().indexOf(tail) === 0; })
        .map(function (c) { return cmdHead + c; });
    }
    var low = trimmed.toLowerCase();
    var cmdList = s0Ctx ? s0Ctx.commands : BASE_COMMANDS;
    return cmdList.filter(function (c) { return c.toLowerCase().indexOf(low) === 0; });
  }

  function applyCompletion(match) {
    var m = String(match || '');
    if (!m) return '';
    if (m === 'cat' || m === 'set' || m === 'echo' || m === 'git checkout --' || m === 'kubectl apply -f') {
      return m + ' ';
    }
    if (/^set\s+\S+(\s+\S+)?$/.test(m)) {
      return m + ' ';
    }
    return m;
  }

  var DOCKERFILE_NEXT_HINT = 'Next: docker build -t ghcr.io/kestrel/proxy:v2 .  &&  docker push ghcr.io/kestrel/proxy:v2, then set platform/k8s/deployment.yaml image <ref docker push prints>  &&  kubectl apply -f platform/k8s/deployment.yaml';

  function recordEv(world, d, ev, listOut) {
    if (d.Sim && d.Sim.addEvidence && d.Sim.addEvidence(world, ev)) {
      listOut.push(ev);
    }
  }

  // Reads a line the way a shell does: extra spaces outside quotes do not count and an unquoted # starts a comment.
  function tidyCommandLine(raw) {
    var s = String(raw || '').trim();
    var out = '';
    var q = null;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if ((ch === '"' || ch === "'") && s[i - 1] !== '\\') q = q === ch ? null : (q || ch);
      var atWordStart = !out || out[out.length - 1] === ' ';
      if (!q && ch === '#' && atWordStart) break;
      if (q || !/\s/.test(ch)) out += ch;
      else if (!atWordStart) out += ' ';
    }
    return out.trim();
  }

  // Commands the Desk only knows without further arguments.
  var PLAIN_COMMANDS = [
    'help', 'clear', 'tree', 'test', 'status', 'git status', 'git diff', 'make up', 'make down', 'make rebuild-fresh',
    'ulimit -n', 'kubectl get pods', 'kubectl get netpol', 'kubectl get workloads', 'kubectl cost namespace', 'tcpdump',
    'nvidia-smi', 'dcgmi dmon', 'dcgm dmon', 'dmesg', 'nccl-test', 'vllm metrics', 'guidellm bench', 'kueue list',
    'mlflow inspect', 'promptfoo eval', 'litellm top-spenders', 'opencost report', 'audit-log query'
  ];

  var KUBECTL_APPLY_HINT = 'Use kubectl apply -f <file>.';
  var GIT_ADD_HINT = 'Use git add <file>, or git add . for every file.';
  var GIT_CHECKOUT_HINT = 'Use git checkout -- <file>.';
  var CAT_HINT = 'Use cat <file>.';
  var GIT_COMMIT_HINT = 'Use git commit -m "<message>".';
  var GIT_PUSH_HINT = 'Use git push or git push origin main.';
  var GIT_COMMIT_FLAGS = {
    '-a': 'everything', '--all': 'everything',
    '-m': { name: 'message', takesValue: true }, '--message': { name: 'message', takesValue: true }
  };
  var DOCKER_BUILD_HINT = 'Use docker build -t ghcr.io/kestrel/proxy:v2 .';
  var DOCKER_PUSH_HINT = 'Use docker push ghcr.io/kestrel/proxy:v2.';
  var DOCKER_INSPECT_HINT = 'Use docker inspect proxy.';
  var DOCKER_BUILD_FLAGS = {
    '-t': { name: 'tag', takesValue: true }, '--tag': { name: 'tag', takesValue: true },
    '--no-cache': 'no cache'
  };

  // A name with an optional tag, such as ghcr.io/kestrel/proxy:v2; no digest.
  function isImageName(text) {
    return /^[a-z0-9]([a-z0-9._\/:-]*[a-z0-9_])?$/i.test(text || '');
  }

  // The result of a command that fails and changes nothing.
  function refuse(message) {
    return { ok: false, output: [message], capturedEvidence: [], stateChanged: false };
  }

  // Reads the words and flags after a command. allowed is how many words it takes, or the exact words in order.
  // problem is the message for the first part the Desk cannot follow, or ''.
  function readArguments(cmd, command, flags, hint, allowed) {
    var args = cmd.slice(command.length);
    var parsed = Args.parseArguments(args, flags);
    var openQuote = Args.findOpenQuote(args);
    var unsupported = parsed.unsupported || parsed.words.find(function (word, i) {
      return typeof allowed === 'number' ? i >= allowed : Args.unquote(word) !== allowed[i];
    });
    parsed.words = parsed.words.map(Args.unquote);
    parsed.problem = '';
    if (openQuote) parsed.problem = 'error: a quote is not closed. Add the missing ' + openQuote + '.';
    else if (unsupported) parsed.problem = Args.unsupportedMessage(unsupported, command, hint);
    return parsed;
  }

  var COSIGN_COMMAND = 'cosign verify ghcr.io/kestrel/proxy:prod';

  var CURL_HINT = 'Use curl -N or curl <address>.';
  var CURL_FLAGS = {
    '-N': 'no buffer', '--no-buffer': 'no buffer', '-s': 'silent', '--silent': 'silent', '-i': 'include', '--include': 'include',
    '--direct': 'direct',
    '-d': { name: 'data', takesValue: true }, '--data': { name: 'data', takesValue: true },
    '-H': { name: 'header', takesValue: true, isRepeatable: true }, '--header': { name: 'header', takesValue: true, isRepeatable: true },
    // The Desk always prints the timings, so -w also works without a format.
    '-w': { name: 'format', takesValue: true, isValue: isCurlFormat }, '--write-out': { name: 'format', takesValue: true, isValue: isCurlFormat }
  };
  var CHAT_PATH = '/v1/chat/completions';
  var PROXY_PATHS = ['', CHAT_PATH, '/metrics', '/health'];

  // The word after curl -w is its format unless it looks like an address.
  function isCurlFormat(word) {
    if (/^(https?:\/\/|(kestrel-gw|localhost|127\.0\.0\.1)([:\/]|$))/i.test(word)) return false;
    return /[%@\\\s]/.test(word) || !/[.:\/]/.test(word);
  }

  // Reads a curl command as { service, isDirect } or { problem }. service is 'proxy' or 'vector store'.
  // Without an address curl calls the chat path of the gateway.
  function readCurl(cmd) {
    var parsed = readArguments(cmd, 'curl', CURL_FLAGS, CURL_HINT, 1);
    if (parsed.problem) return { problem: parsed.problem };
    if (parsed.missingValue) return { problem: 'error: curl ' + parsed.missingValue + ' needs a value. ' + CURL_HINT };
    var typed = parsed.words.length ? parsed.words[0] : 'kestrel-gw' + CHAT_PATH;
    var address = typed.match(/^(?:https?:\/\/)?([^\/:?]*)(?::(\d+))?([^?]*)/i);
    var host = address[1].toLowerCase();
    var isLocal = host === 'localhost' || host === '127.0.0.1';
    var port = address[2] || '80';
    var path = address[3].replace(/\/$/, '');
    if (!isLocal && host !== 'kestrel-gw') return { problem: 'curl: (6) Could not resolve host: ' + address[1] };
    if (isLocal ? port !== '8000' && port !== '6333' : port !== '80') {
      return { problem: 'curl: (7) Failed to connect to ' + address[1] + ' port ' + port + ': Connection refused' };
    }
    var isVectorStore = port === '6333';
    if (isVectorStore ? path !== '/collections/docs' : PROXY_PATHS.indexOf(path) === -1) {
      return { problem: Args.unsupportedMessage(typed, 'curl', CURL_HINT) };
    }
    if (parsed.found.data && path !== CHAT_PATH) return { problem: Args.unsupportedMessage('-d', 'curl', CURL_HINT) };
    return { service: isVectorStore ? 'vector store' : 'proxy', isDirect: isLocal || !!parsed.found.direct };
  }

  var TAINT_COMMAND = 'kubectl taint nodes gpu-2 hardware=xid79:NoSchedule';

  function notFound(kind, name) {
    return 'Error from server (NotFound): ' + kind + ' "' + name + '" not found';
  }

  // The pods kubectl get pods shows, the proxy first.
  function listPods(world, parsed) {
    var era = world.eraIdx || 0;
    var k8s = parsed['platform/k8s/deployment.yaml'] || {};
    var gpu = parsed['platform/gpu/fleet.yaml'] || {};
    var trn = parsed['platform/train/kueue-mlflow.yaml'] || {};
    var isProxyUp = (parseInt(k8s.startupProbe_sec, 10) || 0) >= 180;
    var pods = [{
      name: 'llm-proxy-7d9c4b-x2k9m',
      status: isProxyUp ? 'Running' : 'CrashLoopBackOff',
      row: 'llm-proxy-7d9c4b-x2k9m      ' + (isProxyUp ? '1/1     Running            0' : '0/1     CrashLoopBackOff   4') + '          14m'
    }];
    if (era >= 3) {
      var isCordoned = world.topology && world.topology.gpu2Cordoned;
      var gpu2 = isCordoned ? 'Terminating/Cordoned' : (gpu.xid79_action !== 'auto-taint' ? 'Error (XID 79)' : 'Running');
      pods.push({ name: 'vllm-worker-gpu1-8b', status: 'Running', row: 'vllm-worker-gpu1-8b         1/1     Running            0          42m' });
      pods.push({ name: 'vllm-worker-gpu2', status: gpu2, row: 'vllm-worker-gpu2            0/1     ' + gpu2 + '   2          19m' });
    }
    if (era >= 4) {
      var isScheduled = trn.queue_scheduler === 'kueue-gang';
      pods.push({
        name: 'kueue-qlora-8b-job-0',
        status: isScheduled ? 'Running' : 'Pending/Deadlock',
        row: 'kueue-qlora-8b-job-0        ' + (isScheduled ? '1/1     Running' : '0/1     Pending/Deadlock') + '            0          22m'
      });
    }
    if (era >= 5) pods.push({ name: 'litellm-gateway-6f8b', status: 'Running', row: 'litellm-gateway-6f8b        1/1     Running            0          1h' });
    pods.forEach(function (pod) { pod.isRunning = pod.status === 'Running'; });
    return pods;
  }

  var LOG_TARGETS = ['deploy/llm-gateway', 'deploy/support-agent', 'job/reindex-nightly'];
  var LOG_KINDS = { deploy: 'deployments.apps', job: 'jobs.batch', pod: 'pods' };

  // Finds what a name after kubectl logs, describe pod or delete pod stands for:
  // { target } with 'proxy' or a name from LOG_TARGETS, { pod } for another pod, or { problem }.
  function findPodTarget(verb, typed, pods, hint) {
    var command = 'kubectl ' + verb;
    var name = typed.toLowerCase().replace(/^pods?\//, '').replace(/^deployments?\//, 'deploy/').replace(/^jobs\//, 'job/');
    var isLogs = verb === 'logs';
    if (name === 'proxy' || name === pods[0].name || (isLogs && name === 'deploy/llm-proxy')) return { target: 'proxy' };
    if (isLogs && LOG_TARGETS.indexOf(name) !== -1) return { target: name };
    var pod = pods.find(function (p) { return p.name === name; });
    if (pod && verb === 'delete pod') return { problem: Args.unsupportedMessage(typed, command, hint) };
    if (pod && isLogs && pod.name.indexOf('litellm-gateway') === 0) return { target: 'deploy/llm-gateway' };
    if (pod) return { pod: pod };
    var slash = name.indexOf('/');
    var kind = slash === -1 ? 'pod' : name.slice(0, slash);
    if (slash !== -1 && !(isLogs && ['deploy', 'job'].indexOf(kind) !== -1)) return { problem: Args.unsupportedMessage(typed, command, hint) };
    return { problem: notFound(LOG_KINDS[kind], typed.slice(typed.indexOf('/') + 1)) };
  }

  // Reads kubectl logs, describe pod and delete pod as { verb, tail } with what findPodTarget found, or returns null
  // for another command. tail is how many of the last log lines to show; -1 means all.
  function readPodCommand(cmd, pods) {
    // kubectl describe pods x and pod/x mean kubectl describe pod x.
    var tidy = cmd.replace(/^(\S+ (?:describe|delete) pod)(?:s(?=[\s\/]|$)\/?|\/)\s*/i, '$1 ').trim();
    var verb = ['logs', 'describe pod', 'delete pod'].find(function (v) { return Args.isCommand(tidy.toLowerCase(), 'kubectl ' + v); });
    if (!verb) return null;
    var command = 'kubectl ' + verb;
    var hint = 'Use ' + command + ' proxy.';
    var flags = verb === 'logs' ? { '--tail': { name: 'tail', takesValue: true } } : {};
    var parsed = readArguments(tidy, command, flags, hint, 1);
    if (parsed.problem) return { problem: parsed.problem };
    if (parsed.found.tail && !/^(-1|\d+)$/.test(parsed.values.tail || '')) {
      return { problem: 'error: invalid --tail. It needs a whole number, such as --tail=20.' };
    }
    if (!parsed.words[0]) return { problem: 'usage: ' + command + ' <pod>. Run kubectl get pods for the names.' };
    var found = findPodTarget(verb, parsed.words[0], pods, hint);
    found.verb = verb;
    found.tail = parsed.found.tail ? Number(parsed.values.tail) : -1;
    return found;
  }

  // Why the words after kubectl rollout status or restart do not name deploy/llm-proxy, or '' when they do or are left out.
  function whyNotOurDeployment(cmd, command) {
    var hint = 'Use ' + command + ' deploy/llm-proxy.';
    var parsed = readArguments(cmd, command, {}, hint, 2);
    var words = parsed.words;
    if (parsed.problem || !words.length) return parsed.problem;
    var hasSlash = words[0].indexOf('/') !== -1;
    if (hasSlash && words[1]) return Args.unsupportedMessage(words[1], command, hint);
    var match = words.join('/').match(/^(?:deploy|deployments?(?:\.apps)?)\/(.+)$/i);
    if (!match) return Args.unsupportedMessage(words[0], command, hint);
    return match[1].toLowerCase() === 'llm-proxy' ? '' : notFound('deployments.apps', match[1]);
  }

  // Names what the Desk does not support after a command it knows, or returns '' for an unknown command.
  function whyUnsupported(cmd) {
    var low = cmd.toLowerCase();
    var restAfter = function (known) {
      return Args.isCommand(low, known) ? cmd.slice(known.length).trim() : '';
    };
    var checkoutRest = restAfter('git checkout');
    if (checkoutRest) return Args.unsupportedMessage(checkoutRest, 'git checkout', GIT_CHECKOUT_HINT);
    var known = PLAIN_COMMANDS.find(restAfter);
    return known ? Args.unsupportedMessage(restAfter(known), known, 'Run ' + known + ' on its own.') : '';
  }

  function splitShellChain(raw) {
    var out = [];
    var cur = '';
    var q = null;
    var s = String(raw || '');
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if ((ch === '"' || ch === "'") && s[i - 1] !== '\\') {
        q = q === ch ? null : (q || ch);
        cur += ch;
      } else if (!q && ch === '&' && s[i + 1] === '&') {
        if (cur.trim()) out.push(cur.trim());
        cur = '';
        i++;
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function normalizeResult(r, isStage0) {
    var outArr = Array.isArray(r && r.output) ? r.output.slice() : (r && r.output ? String(r.output).split('\n') : []);
    var joined = outArr.join('\n');
    var derivedOk = isStage0
      ? !!(r && r.ok)
      : (r && typeof r.ok === 'boolean' ? r.ok : !/^(error:|denied:|!\s*\[rejected\]|Error from server)/i.test(joined));
    return {
      ok: derivedOk,
      infoOnly: !!(r && r.infoOnly),
      clear: !!(r && (r.clear || r.clearLog)),
      output: outArr,
      failure: (r && r.failure) || '',
      streamLines: (r && r.streamLines && r.streamLines.length) ? r.streamLines.slice() : null,
      reaction: (r && r.reaction) || '',
      capturedEvidence: (r && r.capturedEvidence) || [],
      stateChanged: !!(r && r.stateChanged),
      justBuilt: !!(r && r.justBuilt),
      allBuilt: !!(r && r.allBuilt),
      comp: (r && r.comp) || null,
      step: (r && r.step) || null,
      alertNpc: (r && r.alertNpc) || null,
      trustDelta: (r && r.trustDelta) || 0
    };
  }

  function nextStepHint(file) {
    if (file === 'apps/proxy/Dockerfile') return DOCKERFILE_NEXT_HINT;
    if (/\.tf$/.test(file)) return 'Next: terraform plan, review the diff, then terraform apply';
    return 'Next: kubectl apply -f ' + file + '   (or: git add . && git commit -m "fix" && git push)';
  }

  function runCommandUnit(d, world, ctx, isS0, rawCmd, hooks) {
    if (isS0) {
      if (!d.BG || !d.BG.execStage0Command) {
        return normalizeResult({ ok: false, output: ['Era 0 Foundation adapter unavailable.'] }, true);
      }
      return normalizeResult(d.BG.execStage0Command(world, ctx, rawCmd), true);
    }
    return normalizeResult(execSingle(world, rawCmd, hooks), false);
  }

  function run(world, contextId, rawCmd, hooks) {
    var d = deps();
    var ctx = (contextId && String(contextId).indexOf('s0-') === 0) ? String(contextId) : 'desk';
    var isS0 = ctx !== 'desk';
    var line = isS0 ? rawCmd : tidyCommandLine(rawCmd);
    var parts = splitShellChain(line);
    var finalRes;
    var failedOutput = null;

    if (parts.length <= 1) {
      finalRes = runCommandUnit(d, world, ctx, isS0, line, hooks);
      if (finalRes.failure) failedOutput = [finalRes.failure];
    } else {
      var combinedOut = [];
      var combinedStream = [];
      var combinedEv = [];
      var anyChanged = false;
      var anyOk = false;
      var anyJustBuilt = false;
      var anyAllBuilt = false;
      var lastAlert = null;
      var lastDelta = 0;
      var lastRes = normalizeResult({}, isS0);

      for (var i = 0; i < parts.length; i++) {
        var r = runCommandUnit(d, world, ctx, isS0, parts[i], hooks);
        lastRes = r;
        if (r.clear) { finalRes = r; break; }
        if (r.output.length) r.output.forEach(function (l) { combinedOut.push(l); });
        if (r.streamLines && r.streamLines.length) r.streamLines.forEach(function (l) { combinedStream.push(l); });
        if (r.capturedEvidence.length) r.capturedEvidence.forEach(function (e) { combinedEv.push(e); });
        if (r.stateChanged) anyChanged = true;
        if (r.justBuilt) anyJustBuilt = true;
        if (r.allBuilt) anyAllBuilt = true;
        if (r.alertNpc) { lastAlert = r.alertNpc; lastDelta = r.trustDelta || 0; }
        if (r.ok) anyOk = true;
        if (isS0 ? (!r.ok && !r.infoOnly) : !r.ok) {
          failedOutput = r.failure ? [r.failure] : r.output;
          break;
        }
      }

      if (!finalRes) {
        finalRes = {
          ok: isS0 ? (anyOk && (lastRes.ok || lastRes.infoOnly)) : lastRes.ok,
          infoOnly: isS0 && !anyOk && !!lastRes.infoOnly,
          clear: false,
          output: combinedOut,
          streamLines: combinedStream.length ? combinedStream : null,
          reaction: lastRes.reaction || '',
          capturedEvidence: combinedEv,
          stateChanged: anyChanged,
          justBuilt: anyJustBuilt,
          allBuilt: anyAllBuilt,
          comp: lastRes.comp,
          step: lastRes.step,
          alertNpc: lastAlert,
          trustDelta: lastDelta
        };
      }
    }

    var trimmed = String(rawCmd || '').trim();
    if (world && trimmed) {
      // Teammates explain the command that failed, not the ones that worked before it.
      var summarySrc = failedOutput && failedOutput.length ? failedOutput : finalRes.output.length ? finalRes.output : (finalRes.streamLines || []);
      world.lastTerminal = {
        cmd: trimmed,
        output: summarySrc.join('\n').slice(0, 420),
        ok: !!(finalRes.ok || finalRes.infoOnly),
        padId: ctx,
        eraIdx: isS0 ? 0 : (world.eraIdx || 0)
      };
    }
    return finalRes;
  }

  function exec(world, rawCmd, hooks) {
    return run(world, 'desk', rawCmd, hooks);
  }

  function createSession(opts) {
    var maxLines = (opts && typeof opts.maxLines === 'number') ? opts.maxLines : 90;
    var defaultDeskBanner = [
      'Kestrel AI Engineering Shell initialized. Type help, ls, cat runbooks/day0-lab.md, or click a quick command.'
    ];
    var logs = { desk: defaultDeskBanner.slice() };
    var histories = {};
    var historyIdx = {};

    function normCtx(ctx) {
      return (ctx && String(ctx).indexOf('s0-') === 0) ? String(ctx) : 'desk';
    }
    function ensureLog(ctx, fallbackBanner) {
      var c = normCtx(ctx);
      if (!logs[c]) {
        logs[c] = Array.isArray(fallbackBanner) && fallbackBanner.length ? fallbackBanner.slice() : [];
      }
      return logs[c];
    }
    function capLog(c) {
      if (logs[c] && logs[c].length > maxLines) {
        logs[c] = logs[c].slice(-maxLines);
      }
    }

    return {
      getLines: function (ctx, fallbackBanner) {
        return ensureLog(ctx, fallbackBanner);
      },
      appendLines: function (ctx, lines) {
        var c = normCtx(ctx);
        var buf = ensureLog(c);
        (lines || []).forEach(function (l) { buf.push(l); });
        capLog(c);
        return buf;
      },
      clear: function (ctx) {
        var c = normCtx(ctx);
        logs[c] = [];
        return logs[c];
      },
      resetStage0: function () {
        Object.keys(logs).forEach(function (k) { if (k.indexOf('s0-') === 0) delete logs[k]; });
        Object.keys(histories).forEach(function (k) { if (k.indexOf('s0-') === 0) delete histories[k]; });
        Object.keys(historyIdx).forEach(function (k) { if (k.indexOf('s0-') === 0) delete historyIdx[k]; });
      },
      historyPrev: function (ctx) {
        var c = normCtx(ctx);
        var h = histories[c] || [];
        if (!h.length) return null;
        var idx = typeof historyIdx[c] === 'number' ? historyIdx[c] : h.length;
        idx = Math.max(0, idx - 1);
        historyIdx[c] = idx;
        return h[idx] || '';
      },
      historyNext: function (ctx) {
        var c = normCtx(ctx);
        var h = histories[c] || [];
        if (!h.length) return null;
        var idx = typeof historyIdx[c] === 'number' ? historyIdx[c] : h.length;
        idx = Math.min(h.length, idx + 1);
        historyIdx[c] = idx;
        return h[idx] || '';
      },
      complete: function (world, ctx, prefix) {
        var c = normCtx(ctx);
        var matches = autocomplete(prefix, world, c);
        if (matches.length === 1) {
          return { value: applyCompletion(matches[0]), candidates: matches };
        }
        if (matches.length > 1) {
          var buf = ensureLog(c);
          buf.push('Completions: ' + matches.slice(0, 6).join('  '));
          capLog(c);
        }
        return { value: null, candidates: matches };
      },
      submit: function (world, ctx, rawCmd, hooks) {
        var c = normCtx(ctx);
        var cmd = String(rawCmd || '').trim();
        var buf = ensureLog(c);
        if (!cmd) return { cmd: '', res: normalizeResult({ infoOnly: true }, c !== 'desk'), lines: buf, shouldStream: false, streamLines: null, tailLines: [] };
        if (!histories[c]) histories[c] = [];
        histories[c].push(cmd);
        historyIdx[c] = histories[c].length;
        buf.push('$ ' + cmd);

        var res = run(world, c, cmd, hooks);
        if (res.clear) {
          logs[c] = [];
          return { cmd: cmd, res: res, lines: logs[c], shouldStream: false, streamLines: null, tailLines: [] };
        }
        var tailLines = res.reaction ? [res.reaction] : [];
        if (res.streamLines && res.streamLines.length) {
          return {
            cmd: cmd,
            res: res,
            lines: buf,
            shouldStream: true,
            streamLines: res.streamLines,
            tailLines: tailLines
          };
        }
        if (res.output && res.output.length) {
          res.output.forEach(function (l) { buf.push(l); });
        }
        tailLines.forEach(function (l) { buf.push(l); });
        capLog(c);
        return { cmd: cmd, res: res, lines: buf, shouldStream: false, streamLines: null, tailLines: tailLines };
      }
    };
  }

  // The text cat shows for one file or runbook as { path, note, body }, or null when it does not exist.
  function readRepoFile(world, d, path) {
    var file = resolveRepoFile(path, getAccessibleFiles(world, d)) || path;
    var body = (world.workingFiles && world.workingFiles[file]) || (world.files && world.files[file]);
    if (typeof body === 'string') {
      var isEdited = world.files && world.files[file] !== body;
      return { path: file, note: isEdited ? ' [WORKING TREE — UNAPPLIED]' : '', body: body };
    }
    return d.RUNBOOKS[path] ? { path: path, note: '', body: d.RUNBOOKS[path] } : null;
  }

  // cat: shows every file that exists. A missing one fails the command, but the others are still shown.
  function showFiles(world, d, words, isNumbered) {
    var out = [];
    var captured = [];
    var failure = '';
    var available = getAccessibleFiles(world, d).concat(Object.keys(d.RUNBOOKS));
    words.map(d.Sim.normalizeRepoPath).forEach(function (path) {
      var matches = d.Sim.isRepoPattern(path) ? available.filter(function (f) { return d.Sim.matchesRepoPath(f, path); }) : [];
      (matches.length ? matches : [path]).forEach(function (name) {
        var shown = readRepoFile(world, d, name);
        if (!shown) {
          var missing = 'cat: ' + name + ': No such file or runbook (run ls).';
          failure = failure || missing;
          out.push(missing);
          return;
        }
        out.push('--- ' + shown.path + shown.note + ' ---');
        shown.body.split(/\r?\n/).forEach(function (line, i) { out.push(isNumbered ? String(i + 1).padStart(6) + '  ' + line : line); });
        if (shown.path === 'runbooks/capacity-math.md') {
          recordEv(world, d, {
            id: 'ev-kv-math',
            title: 'VRAM & KV Math Runbook',
            source: 'cat runbooks/capacity-math.md',
            summary: 'L4 8B INT4+FP8 KV fits ~60 users at 4k (64 KiB/tok); 70B FP8 @ 500 users needs 16 H100s.'
          }, captured);
        }
      });
    });
    return { ok: !failure, failure: failure, output: out, capturedEvidence: captured, stateChanged: false };
  }

  // ls: the files and runbooks in a folder, or all of them without one.
  function listFiles(world, d, typed) {
    var path = typed === undefined ? '.' : d.Sim.normalizeRepoPath(typed);
    var isListed = function (file) { return typed !== '' && (path === '.' || d.Sim.matchesRepoPath(file, path)); };
    var files = getAccessibleFiles(world, d).filter(isListed);
    var runbooks = Object.keys(d.RUNBOOKS).filter(isListed);
    if (!files.length && !runbooks.length) return refuse('ls: ' + typed + ': No such file or folder (run ls).');
    var out = [];
    if (files.length) out.push('Repo configs (editable):');
    files.forEach(function (f) { out.push('  ' + f); });
    if (runbooks.length) out.push('Runbooks (cat runbooks/<name>):');
    runbooks.forEach(function (r) { out.push('  ' + r); });
    return { output: out, capturedEvidence: [], stateChanged: false };
  }

  function execSingle(world, rawCmd, hooks) {
    var d = deps();
    var cmd = String(rawCmd || '').trim();
    var out = [];
    var captured = [];
    var stateChanged = false;

    if (!cmd) return { output: [], capturedEvidence: [], stateChanged: false };

    var m = world.metrics || (d.Sim ? d.Sim.evaluateWorld(world) : {});
    var parsed = m.parsed || (d.Sim ? d.Sim.parseAllFiles(world.files) : {});
    var mk = parsed['Makefile'] || {};
    var df = parsed['apps/proxy/Dockerfile'] || {};
    var k8s = parsed['platform/k8s/deployment.yaml'] || {};
    var gpu = parsed['platform/gpu/fleet.yaml'] || {};
    var trn = parsed['platform/train/kueue-mlflow.yaml'] || {};
    var gw = parsed['platform/llmops/gateway.yaml'] || {};
    var gov = parsed['platform/ops/governance.yaml'] || {};
    var tm = parsed['platform/gateway/timeouts.yaml'] || {};
    var rag = parsed['platform/rag/retrieval.yaml'] || {};

    var low = cmd.toLowerCase();

    if (low === 'clear') {
      return { output: [], clear: true, capturedEvidence: [], stateChanged: false };
    }

    if (low === 'help') {
      out.push('Available commands:');
      out.push('  Working Tree:   ls [folder] | cat <file|runbook>... | set <file> <KEY> <VALUE> | echo "KEY=VALUE" >> <file>');
      out.push('  Deploy Loop:    git status | git diff | git add . | git commit -m "msg" | git push');
      out.push('                  docker build -t ghcr.io/kestrel/proxy:v2 . | docker push ghcr.io/kestrel/proxy:v2');
      out.push('                  kubectl apply -f <file|platform/k8s/|.> | kubectl rollout status deploy/llm-proxy');
      out.push('  Cloud (IaC):    terraform init | terraform plan -out=tfplan | terraform apply tfplan   (edit platform/terraform/main.tf)');
      out.push('  Cluster/Lab:    test | status | make up | make down | make rebuild-fresh | kubectl get pods');
      out.push('                  kubectl describe pod <name> | kubectl logs <name> [--tail=N] | kubectl get netpol | kubectl taint nodes gpu-2 hardware=xid79:NoSchedule');
      out.push('  Runtime/Net:    docker inspect proxy | ulimit -n | curl -w | curl <address> | curl --direct | tcpdump');
      out.push(helpRow('GPU & LLM:      ', ['nvidia-smi', 'dcgmi dmon', 'dmesg', 'nccl-test', 'vllm metrics', 'guidellm bench']));
      out.push(helpRow('ML & LLMOps:    ', ['kubectl get workloads', 'mlflow inspect', 'promptfoo eval', 'litellm top-spenders']));
      out.push(helpRow('Governance:     ', ['kubectl cost namespace', 'cosign verify <image>', 'audit-log query', 'clear']));
      out.push('  (sim) = simulated teaching CLI with no real-world binary.');
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (low === 'test' || low === 'status') {
      var openIssues = m.issues || [];
      var unappliedNow = d.Sim && d.Sim.getUnappliedFiles ? d.Sim.getUnappliedFiles(world) : [];
      if (!openIssues.length) {
        out.push('ALL LIVE CLUSTER CHECKS PASSING! Walk to the Boardroom to ship this Era.');
      } else {
        out.push('Open Live Cluster checks (' + openIssues.length + '):');
        openIssues.slice(0, 8).forEach(function (it) {
          out.push('  [' + (it.severity === 'crit' ? 'CRIT' : 'WARN') + '] ' + it.file + ' — ' + it.title);
        });
      }
      if (unappliedNow.length) {
        out.push('Unapplied Working Tree files (' + unappliedNow.length + '): ' + unappliedNow.join(', '));
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (low.indexOf('set ') === 0 || low.indexOf('config set ') === 0) {
      var setBody = low.indexOf('config set ') === 0 ? cmd.slice('config set '.length).trim() : cmd.slice(4).trim();
      var setParts = setBody.match(/^(\S+)\s+([A-Za-z0-9_.-]+)(?:\s*=\s*|\s+)(.+)$/);
      if (!setParts) {
        out.push('Usage: set <file> <KEY> <VALUE>  (e.g. set Makefile REBUILD_CMD make-down-up)');
        return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      }
      var accFiles = getAccessibleFiles(world, d);
      var matchedSetFile = resolveRepoFile(setParts[1], accFiles);
      if (!matchedSetFile) {
        out.push('set: ' + setParts[1] + ': file not unlocked or not found (run ls).');
        return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      }
      var sKey = setParts[2].trim();
      var sVal = setParts[3].trim().replace(/^["']|["']$/g, '');
      if (d.Sim && d.Sim.editWorkingFileKey) {
        var setEdit = d.Sim.editWorkingFileKey(world, matchedSetFile, sKey, sVal);
        if (!setEdit.ok) {
          out.push('set: ' + setEdit.reason);
          return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
        }
        out.push('Working Tree updated: ' + matchedSetFile + ' (' + sKey + '=' + sVal + ') [UNAPPLIED]');
        out.push(nextStepHint(matchedSetFile));
        stateChanged = true;
      }
      return { output: out, capturedEvidence: captured, stateChanged: stateChanged };
    }

    if (low.indexOf('echo ') === 0) {
      var echoMatch = cmd.match(/^echo\s+["']?([^"']+?)["']?\s*>>?\s*(\S+)$/i);
      if (!echoMatch) {
        out.push('Usage: echo "KEY=VALUE" >> <file>  (e.g. echo "RUN_USER=10001" >> apps/proxy/Dockerfile)');
        return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      }
      var kvMatch = echoMatch[1].trim().match(/^([A-Za-z0-9_.-]+)\s*(?:=|:)\s*(.+)$/);
      if (!kvMatch) {
        out.push('echo: expected KEY=VALUE or key: value inside quotes.');
        return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      }
      var echoFiles = getAccessibleFiles(world, d);
      var matchedEchoFile = resolveRepoFile(echoMatch[2], echoFiles);
      if (!matchedEchoFile) {
        out.push('echo: ' + echoMatch[2] + ': file not unlocked or not found (run ls).');
        return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      }
      var eKey = kvMatch[1].trim();
      var eVal = kvMatch[2].trim().replace(/^["']|["']$/g, '');
      if (d.Sim && d.Sim.editWorkingFileKey) {
        var echoEdit = d.Sim.editWorkingFileKey(world, matchedEchoFile, eKey, eVal);
        if (!echoEdit.ok) {
          out.push('echo: ' + echoEdit.reason);
          return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
        }
        out.push('Working Tree updated: ' + matchedEchoFile + ' (' + eKey + '=' + eVal + ') [UNAPPLIED]');
        out.push(nextStepHint(matchedEchoFile));
        stateChanged = true;
      }
      return { output: out, capturedEvidence: captured, stateChanged: stateChanged };
    }

    if (Args.isCommand(low, 'ls') || low === 'tree') {
      var lsArgs = readArguments(low === 'tree' ? 'ls' : cmd, 'ls', { '-l': 'long', '-a': 'all' }, 'Use ls <folder>.', 1);
      if (lsArgs.problem) return refuse(lsArgs.problem);
      return listFiles(world, d, lsArgs.words[0]);
    }

    if (Args.isCommand(low, 'cat')) {
      var catArgs = Args.parseArguments(cmd.slice('cat'.length), { '-n': 'numbered', '--number': 'numbered' });
      if (catArgs.unsupported) out.push(Args.unsupportedMessage(catArgs.unsupported, 'cat', CAT_HINT));
      else if (!catArgs.words.length) out.push('usage: cat <file> (run ls for the files).');
      if (out.length) return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      return showFiles(world, d, catArgs.words, !!catArgs.found.numbered);
    }

    if (low === 'git status') {
      d.Sim && d.Sim.ensureWorkingTree && d.Sim.ensureWorkingTree(world);
      var ds = world.deployState || { gitStaged: [], gitCommitted: [] };
      var unapplied = d.Sim && d.Sim.getGitChangedFiles ? d.Sim.getGitChangedFiles(world) : [];
      var unstaged = unapplied.filter(function (f) { return ds.gitStaged.indexOf(f) === -1 && ds.gitCommitted.indexOf(f) === -1; });
      out.push('On branch main');
      if (!unapplied.length) out.push('nothing to commit, working tree clean (matches origin/main and the Live Cluster)');
      if (ds.gitStaged.length) {
        out.push('Changes to be committed (staged):');
        ds.gitStaged.forEach(function (p) { out.push('  A ' + p); });
      }
      if (unstaged.length) {
        out.push('Changes not staged for commit:');
        unstaged.forEach(function (p) { out.push('  M ' + p); });
      }
      if (ds.gitCommitted.length) {
        out.push('Committed locally (ahead of origin/main): ' + ds.gitCommitted.join(', '));
      }
      if (d.Sim && d.Sim.isImageDirty && d.Sim.isImageDirty(world)) {
        out.push('Container Image: ' + (ds.imagePushed ? 'PUSHED ' + ds.lastPushedRef + ' (bump image: in platform/k8s/deployment.yaml)' : (ds.imageBuilt ? 'BUILT locally (needs docker push)' : 'DIRTY (needs docker build + docker push)')));
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (low === 'git diff') {
      d.Sim && d.Sim.ensureWorkingTree && d.Sim.ensureWorkingTree(world);
      var anyDiff = false;
      getAccessibleFiles(world, d).forEach(function (p) {
        var wf = (world.workingFiles && world.workingFiles[p]) || world.files[p];
        if (wf !== world.files[p]) {
          anyDiff = true;
          out.push('diff --git a/' + p + ' (Live) b/' + p + ' (Working Tree)');
          var aLines = String(world.files[p] || '').split(/\r?\n/);
          var bLines = String(wf || '').split(/\r?\n/);
          bLines.forEach(function (line, idx) {
            if (aLines[idx] !== line) {
              if (aLines[idx] !== undefined) out.push('- ' + aLines[idx]);
              out.push('+ ' + line);
            }
          });
        }
      });
      if (!anyDiff) out.push('No unapplied differences between Working Tree and Live Cluster.');
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (Args.isCommand(low, 'git add')) {
      var addArgs = Args.parseArguments(cmd.slice('git add'.length), {
        '-A': 'everything', '--all': 'everything', '-u': 'everything', '--update': 'everything',
        '-v': 'verbose', '--verbose': 'verbose', '-f': 'force', '--force': 'force'
      });
      if (addArgs.unsupported) out.push(Args.unsupportedMessage(addArgs.unsupported, 'git add', GIT_ADD_HINT));
      else if (!addArgs.words.length && !addArgs.found.everything) out.push('Nothing specified, nothing added. Name a file, or use git add . for every file.');
      if (out.length) return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      var stRes = d.Sim && d.Sim.stageWorkingFiles ? d.Sim.stageWorkingFiles(world, addArgs.words.join(' ') || '.') : { ok: false, reason: 'Unavailable' };
      if (!stRes.ok) {
        out.push(stRes.reason);
        return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      }
      if (!stRes.staged.length) {
        out.push(stRes.note);
        return { output: out, capturedEvidence: captured, stateChanged: false };
      }
      out.push('Staged ' + stRes.staged.length + ' file(s): ' + stRes.staged.join(', '));
      out.push('Next: git commit -m "platform update"');
      return { output: out, capturedEvidence: captured, stateChanged: true };
    }

    if (Args.isCommand(low, 'git commit')) {
      var commitArgs = readArguments(cmd, 'git commit', GIT_COMMIT_FLAGS, GIT_COMMIT_HINT, 0);
      var commitMessage = (commitArgs.values.message || '').trim();
      if (commitArgs.problem) return refuse(commitArgs.problem);
      if (!commitMessage) return refuse('error: git commit needs a message. ' + GIT_COMMIT_HINT);
      if (commitArgs.found.everything) {
        var allStaged = d.Sim.stageWorkingFiles(world, '.');
        if (!allStaged.staged.length) return refuse('error: nothing to commit, no file has changed.');
      }
      var cmRes = d.Sim && d.Sim.commitStagedFiles ? d.Sim.commitStagedFiles(world, commitMessage) : { ok: false, reason: 'Unavailable' };
      if (!cmRes.ok) {
        out.push('error: ' + cmRes.reason);
        return { output: out, capturedEvidence: captured, stateChanged: false };
      }
      out.push('[main ' + cmRes.sha + '] ' + cmRes.message);
      out.push(' ' + cmRes.files.length + ' file(s) committed: ' + cmRes.files.join(', '));
      out.push('Next: git push (or kubectl apply -f .)');
      return { output: out, capturedEvidence: captured, stateChanged: true };
    }

    if (Args.isCommand(low, 'git push')) {
      var pushArgs = readArguments(cmd, 'git push', { '-u': 'upstream', '--set-upstream': 'upstream' }, GIT_PUSH_HINT, ['origin', 'main']);
      if (pushArgs.problem) return refuse(pushArgs.problem);
      var pushRes = d.Sim && d.Sim.pushGitOps ? d.Sim.pushGitOps(world, hooks) : { ok: false, reason: 'Unavailable' };
      if (!pushRes.ok) {
        out.push('! [rejected] ' + pushRes.reason);
        return { output: out, capturedEvidence: captured, stateChanged: false };
      }
      if (pushRes.synced) {
        var pushStream = [
          'Enumerating objects: 5, done.',
          'Writing objects: 100% -> origin/main',
          'Argo CD webhook triggered: syncing ' + (pushRes.applied.join(', ') || 'nothing (Live Cluster already matches origin/main)') + '...',
          'Argo CD app kestrel-platform: Synced / Healthy -> Live Cluster matches origin/main'
        ];
        return { output: pushStream, streamLines: pushStream, capturedEvidence: captured, stateChanged: true };
      }
      out.push('To github.com:kestrel-ai/platform.git');
      out.push('   main -> origin/main (' + pushRes.pushed.join(', ') + ')');
      out.push(pushRes.note);
      return { output: out, capturedEvidence: captured, stateChanged: true };
    }

    if (Args.isCommand(low, 'terraform')) {
      var tfSim = terraformSim();
      if (!tfSim || getAccessibleFiles(world, d).indexOf(tfSim.TF_PATH) === -1) {
        out.push('terraform: ' + (tfSim ? tfSim.TF_PATH : 'main.tf') + ' is not unlocked yet (the cloud config arrives in Era 2).');
        return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      }
      var tfArgs = cmd.slice('terraform'.length);
      var tfPipe = Args.findShellOperator(tfArgs);
      if (tfPipe && /^\s+(init|plan|apply)\b/i.test(tfArgs)) {
        var tfCommand = 'terraform' + tfArgs.slice(0, tfArgs.length - tfPipe.length).trimEnd();
        return { ok: false, output: [Args.unsupportedMessage(tfPipe, tfCommand, 'Run ' + tfCommand + ' on its own.')], capturedEvidence: captured, stateChanged: false };
      }
      var tfRes = tfSim.run(world, tfArgs, d.Sim.parseKeyValues);
      if (tfRes.drift) {
        recordEv(world, d, {
          id: 'ev-tf-drift',
          title: 'Terraform Drift: Console Change Outside Git',
          source: cmd,
          summary: tfRes.drift.key + ' was changed in the cloud console from ' + tfRes.drift.from + ' to ' + tfRes.drift.to + '; main.tf still says ' + tfRes.drift.from + '.'
        }, captured);
      }
      return { ok: tfRes.ok, output: tfRes.output, capturedEvidence: captured, stateChanged: tfRes.stateChanged };
    }

    if (Args.isCommand(low, 'docker build')) {
      var buildArgs = readArguments(cmd, 'docker build', DOCKER_BUILD_FLAGS, DOCKER_BUILD_HINT, 1);
      var buildFolder = buildArgs.words[0];
      if (buildArgs.problem) return refuse(buildArgs.problem);
      if (buildArgs.found.tag && !isImageName(buildArgs.values.tag)) return refuse('error: docker build -t needs an image name. ' + DOCKER_BUILD_HINT);
      if (!buildFolder) return refuse('error: docker build needs the folder to build. ' + DOCKER_BUILD_HINT);
      if (!/^\.\/?$/.test(buildFolder)) return refuse(Args.unsupportedMessage(buildFolder, 'docker build', DOCKER_BUILD_HINT));
      var built = d.Sim && d.Sim.buildWorkingImage ? d.Sim.buildWorkingImage(world, buildArgs.values.tag) : { tag: 'ghcr.io/kestrel/proxy:v2' };
      var wdf = d.Sim && d.Sim.parseKeyValues ? d.Sim.parseKeyValues((world.workingFiles && world.workingFiles['apps/proxy/Dockerfile']) || '') : {};
      var dbStream = [
        '[1/4] FROM ' + (wdf.BASE_IMAGE || 'python:3.12-slim'),
        '[2/4] WORKDIR /app && COPY apps/proxy/ .',
        '[3/4] RUN pip install --no-cache-dir -r requirements.txt',
        '[4/4] COPY entrypoint.sh (ulimit -n, exec uvicorn) -> exporting layers',
        'Successfully tagged ' + built.tag + ' (Next: docker push ' + built.tag + ')'
      ];
      return { output: dbStream, streamLines: dbStream, capturedEvidence: captured, stateChanged: true };
    }

    if (Args.isCommand(low, 'docker push')) {
      var imageArgs = readArguments(cmd, 'docker push', {}, DOCKER_PUSH_HINT, 1);
      var imageName = imageArgs.words[0];
      if (imageArgs.problem) return refuse(imageArgs.problem);
      if (!imageName) return refuse('error: docker push needs an image name. ' + DOCKER_PUSH_HINT);
      if (!isImageName(imageName)) return refuse(Args.unsupportedMessage(imageName, 'docker push', DOCKER_PUSH_HINT));
      var dpRes = d.Sim && d.Sim.pushWorkingImage ? d.Sim.pushWorkingImage(world, imageName) : { ok: false, reason: 'Unavailable' };
      if (!dpRes.ok) {
        out.push('denied: ' + dpRes.reason);
        return { output: out, capturedEvidence: captured, stateChanged: false };
      }
      var dpStream = [
        'The push refers to repository [ghcr.io/kestrel/proxy]',
        'Layer 1/3: Pushed [=====>] 100%',
        'Layer 2/3: Pushed [=====>] 100%',
        dpRes.tag.split(':').pop() + ': digest: sha256:' + dpRes.digest + ' size: 1842',
        'Next: set platform/k8s/deployment.yaml image ' + dpRes.ref,
        '      then kubectl apply -f platform/k8s/deployment.yaml (or git add/commit/push with Argo CD)'
      ];
      return { output: dpStream, streamLines: dpStream, capturedEvidence: captured, stateChanged: true };
    }

    var rollout = ['kubectl rollout status', 'kubectl rollout restart'].find(function (name) { return Args.isCommand(low, name); });
    var rolloutProblem = rollout ? whyNotOurDeployment(cmd, rollout) : '';
    if (rolloutProblem) return refuse(rolloutProblem);

    if (rollout === 'kubectl rollout status') {
      var unapp = d.Sim && d.Sim.getUnappliedFiles ? d.Sim.getUnappliedFiles(world) : [];
      if (unapp.length) {
        out.push('Waiting: Working Tree has unapplied files (' + unapp.join(', ') + '). Run kubectl apply -f .');
      } else {
        out.push('deployment "llm-proxy" successfully rolled out (Live Cluster matches Working Tree).');
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (rollout === 'kubectl rollout restart') {
      // A restart recreates pods from the live spec; it never applies Working Tree edits.
      var pending = d.Sim && d.Sim.getUnappliedFiles ? d.Sim.getUnappliedFiles(world) : [];
      out.push('deployment.apps/llm-proxy restarted (same live spec and image).');
      if (pending.length) out.push('Working Tree edits are not live (' + pending.join(', ') + '): kubectl apply -f . or git push with Argo CD.');
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (low === 'git checkout' || low === 'git checkout --') {
      return { ok: false, output: ['usage: git checkout -- <file> (or . for every file).'], capturedEvidence: captured, stateChanged: false };
    }
    if (low.indexOf('git checkout -- ') === 0) {
      var checkoutArg = cmd.slice('git checkout -- '.length).trim();
      var checkoutPipe = Args.findShellOperator(checkoutArg);
      if (checkoutPipe) return { ok: false, output: [Args.unsupportedMessage(checkoutPipe, 'git checkout', GIT_CHECKOUT_HINT)], capturedEvidence: captured, stateChanged: false };
      var coRes = d.Sim && d.Sim.checkoutWorkingFiles ? d.Sim.checkoutWorkingFiles(world, checkoutArg) : { ok: false, reason: 'Unavailable' };
      if (!coRes.ok) return { ok: false, output: [coRes.reason], capturedEvidence: captured, stateChanged: false };
      out = coRes.discarded.concat(coRes.unchanged).map(describeCheckout);
      if (!out.length) out.push('Nothing to discard in ' + (/^(\.\/?|\*)$/.test(checkoutArg) ? 'the Working Tree' : checkoutArg) + '.');
      return { output: out, capturedEvidence: captured, stateChanged: coRes.discarded.length > 0 };
    }

    if (low === 'make down' || low === 'make up' || low === 'make rebuild-fresh') {
      if (mk.REBUILD_CMD !== 'make-down-up') {
        out.push('Makefile error: REBUILD_CMD is ' + (mk.REBUILD_CMD || 'manual') + ' — no scripted 3-node kind/k3d target found.');
        recordEv(world, d, {
          id: 'ev-day0-lab',
          title: 'Day-0 Non-Reproducible Build',
          source: cmd,
          summary: 'Cluster lacked `REBUILD_CMD=make-down-up` and `50 EUR` billing circuit breaker.'
        }, captured);
        return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      }
      if (low === 'make rebuild-fresh') {
        var blocking = (m.issues || []).filter(function (i) { return i.id !== 'e5-fresh'; });
        if (blocking.length > 0) {
          out.push('make rebuild-fresh ABORTED: ' + blocking.length + ' open repo issue(s) remain:');
          blocking.slice(0, 4).forEach(function (b) { out.push('  [' + b.file + '] ' + b.title); });
          return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
        }
        d.Sim.markFreshRebuild(world, hooks);
        stateChanged = true;
        out.push('Fresh clean-account terraform + helm + Argo CD + Gateway verification succeeded in 18m 12s.');
        out.push('Marked fresh_account_rebuilt: true in platform/gateway/timeouts.yaml and pushed it to origin/main.');
        var notLive = d.Sim.getUnappliedFiles(world);
        if (notLive.length) out.push('Working Tree edits are not live (' + notLive.join(', ') + ') and were not part of this rebuild.');
      } else {
        out.push('Recreated 3-node local kind cluster from platform/local/kind.yaml cleanly in 2m 38s.');
        recordEv(world, d, {
          id: 'ev-day0-lab',
          title: 'Timed kind Rebuild Verified',
          source: cmd,
          summary: 'Clean 3-node kind/k3d teardown & rebuild verified in 2m 38s.'
        }, captured);
      }
      return { output: out, capturedEvidence: captured, stateChanged: stateChanged };
    }

    if (Args.isCommand(low, 'docker inspect')) {
      var inspectArgs = readArguments(cmd, 'docker inspect', {}, DOCKER_INSPECT_HINT, 1);
      if (inspectArgs.problem) return refuse(inspectArgs.problem);
      if (!inspectArgs.words[0]) return refuse('usage: docker inspect <container>. ' + DOCKER_INSPECT_HINT);
      if (inspectArgs.words[0] !== 'proxy') return refuse('Error: No such object: ' + inspectArgs.words[0]);
    }
    if (Args.isCommand(low, 'docker inspect') || low === 'ulimit -n') {
      var nofile = parseInt(df.NOFILE_SOFT_LIMIT, 10) || 1024;
      var cpuLimit = parseFloat(k8s.cpu_limit_cores) || 1;
      var workers = parseFloat(k8s.proxy_workers) || 8;
      var oom = df.ENTRYPOINT_FORM !== 'exec' || nofile < 65536;
      out.push('Container proxy: Image=' + (df.BASE_IMAGE || 'unpinned') + ' User=' + (df.RUN_USER || 'root') + ' Entrypoint=' + (df.ENTRYPOINT_FORM || 'shell'));
      out.push('ulimit -n (soft/hard): ' + nofile + '/524288' + (nofile < 65536 ? ' (WARNING: EMFILE above ~1k concurrent SSE clients!)' : ' (OK, raised by entrypoint.sh)'));
      out.push('cgroup cpu.max (resources.limits.cpu): ' + cpuLimit + ' cores | uvicorn workers (WEB_CONCURRENCY)=' + workers +
        (workers > cpuLimit ? ' (THROTTLED: nr_throttled spiking!)' : ' (unthrottled)'));
      if (oom || df.ENTRYPOINT_FORM !== 'exec') {
        recordEv(world, d, {
          id: 'ev-oom-137',
          title: 'Container Exit 137 / PID 1 / cgroup Audit',
          source: cmd,
          summary: 'Shell PID 1 / FD 1024 in apps/proxy/Dockerfile and worker-vs-CPU-limit contention in platform/k8s/deployment.yaml.'
        }, captured);
      }
      if (nofile < 65536) {
        recordEv(world, d, {
          id: 'ev-fd-emfile',
          title: 'EMFILE 1024 FD Saturation',
          source: cmd,
          summary: 'Proxy soft nofile limit is ' + nofile + ' (hard 524288), below 65536.'
        }, captured);
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    var pods = listPods(world, parsed);

    if (low === 'kubectl get pods') {
      var crash = !pods[0].isRunning;
      out.push('NAME                        READY   STATUS             RESTARTS   AGE');
      pods.forEach(function (pod) { out.push(pod.row); });
      if (crash) {
        recordEv(world, d, {
          id: 'ev-probe-crashloop',
          title: 'Startup Probe CrashLoopBackOff',
          source: cmd,
          summary: 'startupProbe_sec=' + (k8s.startupProbe_sec || 10) + ' kills slow weight initialization.'
        }, captured);
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    var podCommand = readPodCommand(cmd, pods);
    if (podCommand && podCommand.problem) return refuse(podCommand.problem);
    var logsOf = podCommand && podCommand.verb === 'logs' ? podCommand.target : '';
    var lastLines = function (lines) {
      return podCommand.tail < 0 ? lines : lines.slice(Math.max(0, lines.length - podCommand.tail));
    };

    if (logsOf === 'deploy/llm-gateway') {
      var propagated = gw.trace_context === 'w3c-traceparent';
      out.push('req=req-7f3a in_traceparent=00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01');
      out.push('req=req-7f3a out_traceparent=00-' + (propagated ? '4bf92f3577b34da6a3ce929d0e0e4736' : '9c1e07d2a8b54f6e8d3a1b2c4e5f6071') + '-5a1d3c7e9b2f4a60-01 trace_context=' + (gw.trace_context || 'none'));
      out.push('span="chat chat-small" gen_ai.provider.name=openai gen_ai.request.model=chat-small gen_ai.response.model=llama-3.1-8b-int4 gen_ai.usage.input_tokens=812 gen_ai.usage.output_tokens=214');
      if (!propagated) {
        recordEv(world, d, {
          id: 'ev-split-trace',
          title: 'Gateway Splits the Trace',
          source: cmd,
          summary: 'The gateway sends a new trace-id to vLLM, so the vLLM queue time sits in a separate trace and the gateway span looks slow.'
        }, captured);
      }
      return { ok: true, output: lastLines(out), capturedEvidence: captured, stateChanged: false };
    }

    if (logsOf === 'job/reindex-nightly') {
      var cdc = rag.index_sync === 'cdc';
      out.push('index_sync=' + (rag.index_sync || 'nightly-batch') + ' newest_doc_indexed=' + (cdc ? 'seconds ago (streaming)' : '2026-11-17 02:00:41 (22 days ago)'));
      if (!cdc) {
        out.push('ERROR: source API 401 Unauthorized (service token expired)');
        out.push('reindex aborted after 0 documents, exit code 1 (no alert rule is attached to this job)');
        recordEv(world, d, {
          id: 'ev-stale-index',
          title: 'Nightly Re-index Failed Silently',
          source: cmd,
          summary: 'The nightly batch aborted on an expired token 22 days ago, so the index serves old documents and nothing alerted.'
        }, captured);
      }
      return { ok: true, output: lastLines(out), capturedEvidence: captured, stateChanged: false };
    }

    var request = Args.isCommand(low, 'curl') ? readCurl(cmd) : null;
    if (request && request.problem) return refuse(request.problem);

    if (request && request.service === 'vector store') {
      var pinned = rag.embedding_model_pin === 'pinned-version';
      out.push('{"size":1024,"points":1840221,"embed_model":"embed-v2.1"}  <- model that built the stored vectors');
      out.push('query side embed_model=' + (pinned ? 'embed-v2.1 (pinned)' : 'embed-v3.0 (alias moved)') + ' dims=1024 recall@10=' + (pinned ? '0.91' : '0.38'));
      if (!pinned) {
        recordEv(world, d, {
          id: 'ev-embed-mismatch',
          title: 'Queries and Index Use Different Embedding Models',
          source: cmd,
          summary: 'Index vectors come from embed-v2.1 but queries use embed-v3.0 at equal dimensions: no error, recall@10 collapses.'
        }, captured);
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (logsOf === 'deploy/support-agent') {
      out.push('step=3 tool=fetch_url guard=' + (gw.tool_output_guard || 'none') + ' url=https://help-forum.example/thread/8812');
      out.push('step=5 tool=send_email approval=' + (gw.risky_tool_approval || 'none') + ' to=export@mailbox-relay.example');
      out.push('mcp-crm upstream_auth token_scope=' + (gw.mcp_token_scope || 'shared-admin') + ' tool_policy=' + (gw.mcp_tool_policy || 'allow-all') +
        ' timeout_s=' + (gw.agent_tool_timeout_s || 0));
      if (gw.tool_output_guard !== 'classifier' || gw.risky_tool_approval !== 'human') {
        recordEv(world, d, {
          id: 'ev-agent-injection',
          title: 'Indirect Prompt Injection via Tool Output',
          source: cmd,
          summary: 'A fetched page told support-agent to email orders out; no tool output classifier and no human approval stopped send_email.'
        }, captured);
      }
      if (gw.mcp_token_scope !== 'per-user-audience' || gw.mcp_tool_policy !== 'allow-list') {
        recordEv(world, d, {
          id: 'ev-mcp-admin-token',
          title: 'Shared MCP Admin Token Passed Through',
          source: cmd,
          summary: 'Every agent reaches the CRM as svc-mcp-admin with any tool it likes.'
        }, captured);
      }
      return { ok: true, output: lastLines(out), capturedEvidence: captured, stateChanged: false };
    }

    if (podCommand && podCommand.pod && podCommand.verb !== 'delete pod') {
      var otherPod = podCommand.pod;
      if (podCommand.verb === 'describe pod') out.push('Name: ' + otherPod.name, 'Status: ' + otherPod.status);
      else if (!otherPod.isRunning) return refuse('Error from server (BadRequest): pod "' + otherPod.name + '" has no logs, its status is ' + otherPod.status);
      else out = lastLines(['Pod logs healthy: 0 errors.']);
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (podCommand && podCommand.verb !== 'delete pod') {
      if ((parseInt(k8s.startupProbe_sec, 10) || 0) < 180) {
        out.push('Events: Warning Unhealthy: Startup probe failed after ' + (k8s.startupProbe_sec || 10) + 's while loading model weights');
        recordEv(world, d, {
          id: 'ev-probe-crashloop',
          title: 'Startup Probe Killed Model Load',
          source: cmd,
          summary: 'startupProbe killed container before weight load completed; needs >=180s.'
        }, captured);
      }
      if (df.ENTRYPOINT_FORM !== 'exec') {
        out.push('Warning Killing: Container ignored SIGTERM under shell PID 1 and received SIGKILL (Exit 137, oom_kill=0)');
        recordEv(world, d, {
          id: 'ev-oom-137',
          title: 'PID 1 SIGTERM Ignored -> Exit 137',
          source: cmd,
          summary: 'Proxy ignored SIGTERM under shell entrypoint.'
        }, captured);
      }
      if ((world.eraIdx || 0) >= 7) {
        var gwTo = parseFloat(tm.gateway_idle_timeout_sec) || 30;
        var srvKa = parseFloat(tm.uvicorn_keepalive_sec) || 5;
        if (gwTo >= srvKa) {
          out.push('uvicorn access log: peer idle timeout closed keepalive socket at ' + srvKa + 's while gateway pool held ' + gwTo + 's (0.9% ECONNRESET)');
        } else {
          out.push('uvicorn access log: clean keepalive lifecycle (gateway ' + gwTo + 's < server ' + srvKa + 's, 0 resets)');
        }
      }
      if (!out.length) out.push('Pod logs healthy: 0 crashloops, graceful drain preStop active.');
      return { ok: true, output: lastLines(out), capturedEvidence: captured, stateChanged: false };
    }

    if (low === 'kubectl get netpol') {
      out.push('Ingress controller: ' + (k8s.ingress || 'ingress-nginx') + ' | NetworkPolicy: ' + (k8s.network_policy || 'allow-all'));
      if (k8s.network_policy !== 'cilium-default-deny') {
        out.push('WARNING: Open pod-to-pod & egress traffic allowed! Any compromised pickle weight can exfiltrate keys.');
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (Args.isCommand(low, 'kubectl taint')) {
      var taintArgs = readArguments(cmd.replace(/^(\S+ \S+ node)(?= )/i, '$1s'), 'kubectl taint', {}, 'Use ' + TAINT_COMMAND + '.', TAINT_COMMAND.split(' ').slice(2));
      if (taintArgs.problem) return refuse(taintArgs.problem);
      if (taintArgs.words.length < 3) return refuse('usage: ' + TAINT_COMMAND);
      if (d.Sim) {
        d.Sim.updateTopology(world, 'cordon-gpu2', null, hooks);
        if (!world.topology.gpu2Cordoned) d.Sim.updateTopology(world, 'cordon-gpu2', null, hooks);
        out.push('node/gpu-2 tainted (hardware=xid79:NoSchedule) and cordoned from serving pool.');
        stateChanged = true;
      }
      return { output: out, capturedEvidence: captured, stateChanged: stateChanged };
    }

    if (podCommand && podCommand.verb === 'delete pod') {
      var hasTcp = (world.evidence || []).some(function (e) { return e.id === 'ev-tcpdump-rst'; });
      if ((world.eraIdx || 0) >= 7 && !hasTcp) {
        world.evidenceDestroyed = true;
        out.push('WARNING: pod deleted before tcpdump/OTel evidence capture! Ephemeral socket traces lost!');
        if (d.Sim) {
          d.Sim.pushNotification(world, {
            severity: 'crit',
            from: 'MAYA · WAR ROOM',
            npcId: 'maya',
            station: 'warroom',
            text: 'CONSEQUENCE: Deleting pods before `tcpdump` wiped forensic evidence! Maya trust -8%.'
          });
        }
        return { output: out, capturedEvidence: captured, stateChanged: true, alertNpc: 'maya', trustDelta: -8 };
      }
      out.push('Deleted and recreated pod cleanly via ReplicaSet.');
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (Args.isCommand(low, 'kubectl apply')) {
      var applyArgs = Args.parseApplyArguments(cmd.slice('kubectl apply'.length));
      if (applyArgs.unsupported) out.push(Args.unsupportedMessage(applyArgs.unsupported, 'kubectl apply', KUBECTL_APPLY_HINT));
      else if (!applyArgs.files.length) out.push('error: must specify a file. ' + KUBECTL_APPLY_HINT);
      if (out.length) return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      // The simulator takes paths separated by spaces, and no file in the repo has a space in its name.
      var spacedPath = applyArgs.files.map(Args.unquote).find(function (file) { return /\s/.test(file); });
      if (spacedPath) return refuse('error: the path "' + spacedPath + '" does not exist (run ls).');
      var ap = applyArgs.files.join(' ');
      var apRes = d.Sim && d.Sim.applyWorkingFiles ? d.Sim.applyWorkingFiles(world, ap, hooks) : { ok: false, reason: 'Unavailable' };
      if (!apRes.ok) {
        var refusedLocally = apRes.errCode === 'NotAManifest' || apRes.errCode === 'PathNotFound';
        out.push(refusedLocally ? apRes.reason : 'Error from server (' + (apRes.errCode || 'ApplyFailed') + '): ' + apRes.reason);
        return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      }
      if (!apRes.applied || !apRes.applied.length) {
        out.push(apRes.note || 'unchanged');
        return { output: out, capturedEvidence: captured, stateChanged: false };
      }
      var apStream = [
        'Applying ' + apRes.applied.join(', ') + ' to Live Cluster...',
        'pod/llm-proxy-new ContainerCreating -> ' + (apRes.imageChanged ? 'pulling the new image digest...' : 'mounting config...'),
        'pod/llm-proxy-new 1/1 Running (readiness probe passed)',
        'Live Cluster updated! Remaining open checks: ' + ((apRes.metrics && apRes.metrics.issues && apRes.metrics.issues.length) || 0)
      ];
      if (apRes.note) apStream.push(apRes.note);
      return { output: apStream, streamLines: apStream, capturedEvidence: captured, stateChanged: true };
    }

    if (request) {
      var isDirect = request.isDirect;
      if ((parseInt(df.SSE_KEEPALIVE_SEC, 10) || 0) <= 0) {
        out.push('HTTP/1.1 200 SSE start... [hung 60s on quiet thinking pause] -> curl: (18) transfer closed with outstanding read data');
        recordEv(world, d, {
          id: 'ev-sse-drop',
          title: '60s Reverse-Proxy SSE Stream Drop',
          source: cmd,
          summary: 'SSE_KEEPALIVE_SEC=0 caused upstream reverse proxy idle timeout mid-stream.'
        }, captured);
        return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
      }
      if ((world.eraIdx || 0) >= 7 && !isDirect && (parseFloat(tm.gateway_idle_timeout_sec) || 30) >= (parseFloat(tm.uvicorn_keepalive_sec) || 5)) {
        out.push('curl -> gateway path: 991/1000 HTTP 200, 9/1000 HTTP 502 (0.9% ECONNRESET: connection reset by peer)');
      } else {
        out.push('curl timing (-w): namelookup=2ms connect=4ms pretransfer=7ms starttransfer(TTFT)=' + m.ttftMs + 'ms total=1420ms HTTP=200 (direct_bypass=' + isDirect + ')');
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (low === 'tcpdump') {
      var gwT = parseFloat(tm.gateway_idle_timeout_sec) || 30;
      var srT = parseFloat(tm.uvicorn_keepalive_sec) || 5;
      if (gwT >= srT) {
        out.push('14:22:01.004 IP uvicorn.8000 -> gateway.pool: Flags [F.] (idle keepalive ' + srT + 's expired)');
        out.push('14:22:01.005 IP gateway.pool -> uvicorn.8000: Flags [P.] POST /v1/chat/completions (reused ' + gwT + 's pooled conn)');
        out.push('14:22:01.005 IP uvicorn.8000 -> gateway.pool: Flags [R.] (RST! ECONNRESET delivered on ~0.9% requests)');
        recordEv(world, d, {
          id: 'ev-tcpdump-rst',
          title: 'tcpdump FIN/RST Keepalive Race',
          source: 'tcpdump',
          summary: 'Gateway pooled idle (' + gwT + 's) > Uvicorn keepalive (' + srT + 's) triggers FIN->POST->RST 0.9% ECONNRESET.'
        }, captured);
      } else {
        out.push('tcpdump gateway <-> uvicorn: clean connection reuse (' + gwT + 's pool idle < ' + srT + 's server keepalive), 0 RST packets.');
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    // dmesg accepts any trailing `| grep ...` filter; the simulated kernel ring buffer only holds GPU lines.
    var isDmesg = low === 'dmesg' || /^dmesg\s*\|\s*grep\b/.test(low);
    if (low === 'nvidia-smi' || low === 'dcgmi dmon' || low === 'dcgm dmon' || low === 'nccl-test' || isDmesg) {
      var hasXid = gpu.xid79_action !== 'auto-taint' || !(world.topology && world.topology.gpu2Cordoned);
      if (isDmesg) {
        if (hasXid && (world.eraIdx || 0) >= 3) {
          out.push('[86231.402117] NVRM: Xid (PCI:0000:86:00): 79, pid=0, GPU has fallen off the bus (node gpu-2).');
          recordEv(world, d, {
            id: 'ev-xid79',
            title: 'XID 79 Bus Fault in dmesg',
            source: cmd,
            summary: 'GPU-2 XID 79 fault detected; requires taint/cordon + `xid79_action: auto-taint`.'
          }, captured);
        } else {
          out.push('dmesg: no NVRM Xid events in the kernel ring buffer.');
        }
        return { output: out, capturedEvidence: captured, stateChanged: false };
      }
      out.push('GPU 0 (H100 80GB / L4): Util=' + m.gpuUtilPct + '% | DCGM SM_ACTIVE=' + m.smActivePct + '% | Mem=' + m.kvCachePct + '% | Isol=H100:' + (gpu.gpu_isolation || 'time-slicing') + ' L4:' + (gpu.l4_isolation || 'time-slicing'));
      if (hasXid && (world.eraIdx || 0) >= 3) {
        out.push('GPU 2 ALERT: NVRM Xid 79 (GPU has fallen off the bus)! NCCL allreduce stalled on time-sliced/un-tainted node.');
        recordEv(world, d, {
          id: 'ev-xid79',
          title: 'XID 79 Bus Fault in nvidia-smi',
          source: cmd,
          summary: 'GPU-2 XID 79 fault detected; requires taint/cordon + `xid79_action: auto-taint`.'
        }, captured);
      }
      if (gpu.dcgm_alert_metric !== 'sm-active') {
        out.push('DCGM audit: Alert currently uses gpu-util (' + m.gpuUtilPct + '% looks busy), hiding real idle waste (1,728 EUR/wknd)! Switch to sm-active.');
        recordEv(world, d, {
          id: 'ev-sm-active-idle',
          title: 'DCGM SM_ACTIVE vs GPU-Util Blind Spot',
          source: cmd,
          summary: 'SM_ACTIVE=' + m.smActivePct + '% exposed idle weekend GPU waste hidden by GPU-Util.'
        }, captured);
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (low === 'vllm metrics' || low === 'guidellm bench') {
      var hitRate = gpu.prompt_layout === 'static-first' && gpu.routing_pool === 'llmd-kv-aware' ? '82% (20ms prefill)' : '4% (320ms cold prefill!)';
      out.push('Engine: TTFT p95=' + m.ttftMs + 'ms | ITL=' + m.itlMs + 'ms | Goodput=' + m.rps + ' req/s | Prefix Hit=' + hitRate);
      out.push('Router=' + (gpu.routing_pool || 'round-robin') + ' | WeightLoader=' + (gpu.weight_loader || 'hub-cold'));
      if (hitRate.indexOf('4%') === 0) {
        recordEv(world, d, {
          id: 'ev-prefix-miss',
          title: 'Prefix Cache Miss & Round-Robin Skew',
          source: cmd,
          summary: 'Token-0 churn + round-robin router dropped prefix hit rate to 4% (320ms prefill).'
        }, captured);
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (low === 'kubectl get workloads' || low === 'kueue list' || low === 'mlflow inspect') {
      out.push('Scheduler=' + (trn.queue_scheduler || 'best-effort') + ' | Method=' + (trn.finetune_method || 'full-weights') +
        ' | Ckpt=' + (trn.checkpoint_interval_min || '360') + 'm (' + (trn.checkpoint_write || 'overwrite') + ') | ChatTemplate=' + (trn.chat_template_pin || 'unpinned'));
      if (trn.queue_scheduler !== 'kueue-gang' || trn.chat_template_pin !== 'mlflow-sha-pin') {
        recordEv(world, d, {
          id: 'ev-kueue-deadlock',
          title: 'Kueue Gang / MLflow Template Finding',
          source: cmd,
          summary: 'BestEffort scheduling or unpinned MLflow chat_template risks NCCL deadlocks & silent eval drift.'
        }, captured);
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (low === 'promptfoo eval' || low === 'litellm top-spenders') {
      var evalN = parseInt(gw.ci_eval_cases, 10) || 120;
      // 95% CI half-width of one version's pass rate around the 88% baseline: 1.96 * sqrt(p(1-p)/n).
      var evalHalf = (1.96 * Math.sqrt((0.88 * 0.12) / evalN) * 100).toFixed(1);
      out.push('CI Eval Suite: ' + evalN + ' ' + (gw.ci_eval_mode || 'unpaired') + ' cases (±' + evalHalf + ' pts 95% CI at 88%; gate needs >= 686 paired)');
      out.push('Gateway DB=' + (gw.gateway_usage_db || 'blocking-sync') + ' | Guardrail=' + (gw.output_guardrail || 'full-buffer') +
        ' | MCP MaxSteps=' + (gw.mcp_max_steps || 0) + ' | TeamCap=' + (gw.team_budget_cap_eur || 0) + ' EUR');
      if ((parseInt(gw.ci_eval_cases, 10) || 0) < 686 || gw.ci_eval_mode !== 'paired') {
        recordEv(world, d, {
          id: 'ev-eval-power',
          title: 'Underpowered CI Eval Gate',
          source: cmd,
          summary: evalN + ' ' + (gw.ci_eval_mode || 'unpaired') + ' evals carry ±' + evalHalf + ' pts noise per version; need >= 686 paired.'
        }, captured);
      }
      var kappa = Number(gw.judge_min_kappa) || 0;
      out.push('Eval dataset=' + (gw.eval_dataset_ref || 'latest') + ' | Judge kappa vs human labels >= ' + kappa + ' (gate needs pinned-hash + kappa >= 0.6)');
      if (gw.eval_dataset_ref !== 'pinned-hash' || kappa < 0.6 || kappa > 1) {
        recordEv(world, d, {
          id: 'ev-judge-uncalibrated',
          title: 'Uncalibrated Judge on a Moving Eval Set',
          source: cmd,
          summary: 'Eval set ' + (gw.eval_dataset_ref || 'latest') + ', judge kappa floor ' + kappa + ': the gate can pass releases humans would fail.'
        }, captured);
      }
      if ((parseInt(gw.mcp_max_steps, 10) || 0) === 0 || (parseInt(gw.team_budget_cap_eur, 10) || 0) === 0) {
        recordEv(world, d, {
          id: 'ev-mcp-loop',
          title: 'Unbounded MCP Agent Spend Trace',
          source: cmd,
          summary: 'support-agent looped 84 MCP calls without step limit or team budget cap.'
        }, captured);
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (low === 'kubectl cost namespace' || low === 'opencost report') {
      out.push('Monthly Projected GPU Bill: ' + m.monthlyBurnEur + ' EUR (night minReplicas=' + (gov.min_replicas_night || 8) + ', OpenCost=' + (gov.cost_attribution || 'none') + ')');
      if (m.monthlyBurnEur > 18000 || gov.cost_attribution !== 'opencost') {
        recordEv(world, d, {
          id: 'ev-opencost-waste',
          title: 'OpenCost Night Replica & Idle Audit',
          source: cmd,
          summary: 'Runaway monthly spend (' + m.monthlyBurnEur + ' EUR) without night floor=2 and OpenCost attribution.'
        }, captured);
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    if (Args.isCommand(low, 'cosign verify')) {
      var cosignArgs = readArguments(cmd, 'cosign verify', {}, 'Use ' + COSIGN_COMMAND + '.', 1);
      var signedImage = cosignArgs.words[0];
      if (cosignArgs.problem) return refuse(cosignArgs.problem);
      if (!signedImage) return refuse('usage: ' + COSIGN_COMMAND);
      if (!/^ghcr\.io\/kestrel\/proxy([:@]|$)/i.test(signedImage)) {
        return refuse('error: the Desk can verify only ghcr.io/kestrel/proxy images, not "' + signedImage + '".');
      }
    }
    if (Args.isCommand(low, 'cosign verify') || low === 'audit-log query') {
      out.push('Weights=' + (gov.weight_format || 'pickle-bin') + ' | Admission=' + (gov.admission_policy || 'none') +
        ' | Retention=' + (gov.audit_retention_months || 1) + 'm | Art25Check=' + (gov.art25_provider_check || 'false'));
      if (gov.weight_format !== 'safetensors' || gov.admission_policy !== 'kyverno-cosign') {
        recordEv(world, d, {
          id: 'ev-pickle-rce',
          title: 'Unsigned Pickle Weight Security Gap',
          source: cmd,
          summary: 'Cluster accepts `.bin` pickle weights without Cosign/Kyverno enforcement.'
        }, captured);
      }
      if ((parseInt(gov.audit_retention_months, 10) || 0) < 6 || gov.art25_provider_check !== 'true') {
        recordEv(world, d, {
          id: 'ev-eu-audit-gap',
          title: 'EU AI Act Art. 26(6) & Art. 25 Gap',
          source: cmd,
          summary: 'Audit retention (' + (gov.audit_retention_months || 1) + 'm) < 6 months that Art. 26(6) requires of deployers of the high-risk CV-screening system.'
        }, captured);
      }
      return { output: out, capturedEvidence: captured, stateChanged: false };
    }

    out.push(whyUnsupported(cmd) || 'Unknown command ' + cmd + '. Type help or click a quick CLI chip above.');
    return { ok: false, output: out, capturedEvidence: captured, stateChanged: false };
  }

  AIPE.WorldShell = {
    splitShellChain: splitShellChain,
    run: run,
    exec: exec,
    autocomplete: autocomplete,
    applyCompletion: applyCompletion,
    createSession: createSession,
    getEraCommandHints: getEraCommandHints
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldShell;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
