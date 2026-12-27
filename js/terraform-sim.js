(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // Simulated terraform (F19). The configuration is platform/terraform/main.tf in the Working Tree;
  // the "cloud" state lives in world.deployState.tf and only changes through terraform apply.
  var TF_PATH = 'platform/terraform/main.tf';
  var NODE_GROUP = 'aws_eks_node_group.gpu';
  var CLUSTER = 'aws_eks_cluster.main';
  var MAX_POOL_SIZE = 64;
  var INSTANCE_TYPES = ['g6.12xlarge', 'g5.12xlarge', 'p4d.24xlarge', 'p5.48xlarge'];
  var CAPACITY_TYPES = ['on-demand', 'spot'];
  var USAGE = 'Usage: terraform init | terraform plan [-out=<name>] | terraform apply [<name>]';
  var COMMAND_USAGE = { init: 'terraform init', plan: 'terraform plan -out=<name>', apply: 'terraform apply <name>' };

  function isWholeNumber(v) { return /^\d+$/.test(v) && parseInt(v, 10) <= MAX_POOL_SIZE; }

  // key -> resource it belongs to, whether a change forces replacement, and the value rule.
  var SCHEMA = {
    cluster_name: { resource: CLUSTER, replaces: true, rule: 'a lowercase name (letters, digits, hyphens)', valid: function (v) { return /^[a-z][a-z0-9-]{0,38}$/.test(v); } },
    gpu_pool_instance_type: { resource: NODE_GROUP, rule: 'one of ' + INSTANCE_TYPES.join(', '), valid: function (v) { return INSTANCE_TYPES.indexOf(v) !== -1; } },
    gpu_pool_min_size: { resource: NODE_GROUP, rule: 'a whole number 0-' + MAX_POOL_SIZE, valid: isWholeNumber },
    gpu_pool_max_size: { resource: NODE_GROUP, rule: 'a whole number 0-' + MAX_POOL_SIZE, valid: isWholeNumber },
    gpu_pool_capacity_type: { resource: NODE_GROUP, rule: 'one of ' + CAPACITY_TYPES.join(', '), valid: function (v) { return CAPACITY_TYPES.indexOf(v) !== -1; } }
  };
  var KEYS = Object.keys(SCHEMA);

  function pickSettings(kv) {
    var out = {};
    KEYS.forEach(function (k) { if (kv[k] != null) out[k] = String(kv[k]); });
    return out;
  }

  function fingerprint(settings) {
    var text = KEYS.map(function (k) { return k + '=' + (settings[k] == null ? '' : settings[k]); }).join('\n');
    var h = 5381;
    for (var i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
    return ('00000000' + h.toString(16)).slice(-8);
  }

  function validationErrors(kv) {
    var errs = [];
    Object.keys(kv).forEach(function (k) {
      if (!SCHEMA[k]) {
        errs.push('Error: Unsupported argument "' + k + '" in ' + TF_PATH + '. Supported: ' + KEYS.join(', ') + '.');
      } else if (!SCHEMA[k].valid(String(kv[k]))) {
        errs.push('Error: Invalid value "' + kv[k] + '" for ' + k + ' in ' + TF_PATH + ': expected ' + SCHEMA[k].rule + '.');
      }
    });
    if (!errs.length && kv.gpu_pool_min_size != null && kv.gpu_pool_max_size != null
      && parseInt(kv.gpu_pool_min_size, 10) > parseInt(kv.gpu_pool_max_size, 10)) {
      errs.push('Error: Invalid node pool: gpu_pool_min_size (' + kv.gpu_pool_min_size + ') must be <= gpu_pool_max_size (' + kv.gpu_pool_max_size + ').');
    }
    return errs;
  }

  function parseConfig(world, parseKV) {
    return parseKV((world.workingFiles && world.workingFiles[TF_PATH]) || (world.files && world.files[TF_PATH]) || '');
  }

  // Normalizes deployState.tf; a missing or corrupt value (old saves) resets to the repo baseline.
  function ensureState(world, parseKV) {
    if (!world.deployState) world.deployState = {};
    var tf = world.deployState.tf;
    var sound = tf && typeof tf === 'object' && tf.applied && typeof tf.applied === 'object';
    if (!sound) {
      tf = { initialized: false, applied: pickSettings(parseKV((world.files && world.files[TF_PATH]) || '')), plan: null };
    }
    tf.initialized = tf.initialized === true;
    tf.driftPending = tf.driftPending === true;
    tf.driftDone = tf.driftDone === true;
    if (!tf.plan || typeof tf.plan !== 'object' || typeof tf.plan.fingerprint !== 'string') tf.plan = null;
    if (tf.plan && typeof tf.plan.file !== 'string') delete tf.plan.file;
    world.deployState.tf = tf;
    return tf;
  }

  function diff(applied, wanted) {
    var changes = [];
    KEYS.forEach(function (k) {
      if (applied[k] !== wanted[k]) changes.push({ key: k, from: applied[k], to: wanted[k], resource: SCHEMA[k].resource, replaces: !!SCHEMA[k].replaces });
    });
    return changes;
  }

  function renderPlan(changes) {
    var out = ['Terraform used the selected providers to generate the following execution plan.', ''];
    var add = 0;
    var change = 0;
    var destroy = 0;
    [CLUSTER, NODE_GROUP].forEach(function (res) {
      var mine = changes.filter(function (c) { return c.resource === res; });
      if (!mine.length) return;
      var replaced = mine.some(function (c) { return c.replaces; });
      var parts = res.split('.');
      out.push('  # ' + res + (replaced ? ' must be replaced' : ' will be updated in-place'));
      out.push((replaced ? '-/+' : '  ~') + ' resource "' + parts[0] + '" "' + parts[1] + '" {');
      mine.forEach(function (c) {
        out.push('      ~ ' + c.key + ' = "' + c.from + '" -> "' + c.to + '"' + (c.replaces ? ' # forces replacement' : ''));
      });
      out.push('    }', '');
      if (replaced) { add += 1; destroy += 1; } else { change += 1; }
    });
    out.push('Plan: ' + add + ' to add, ' + change + ' to change, ' + destroy + ' to destroy.');
    return { lines: out, add: add, change: change, destroy: destroy };
  }

  // Scripted drift: after the first apply someone raises the node pool max in the cloud console.
  // The next valid plan refreshes state, which makes the change visible. It happens once per save.
  function takeDrift(tf) {
    if (!tf.driftPending) return null;
    var from = tf.applied.gpu_pool_max_size;
    var cur = parseInt(from, 10);
    if (!isFinite(cur)) return null;
    var to = cur + 2 <= MAX_POOL_SIZE ? cur + 2 : cur - 2;
    if (to < parseInt(tf.applied.gpu_pool_min_size || '0', 10)) return null;
    tf.applied.gpu_pool_max_size = String(to);
    tf.driftPending = false;
    tf.driftDone = true;
    return { key: 'gpu_pool_max_size', from: from, to: String(to), resource: NODE_GROUP };
  }

  function renderDrift(drift) {
    var parts = drift.resource.split('.');
    return ['Note: Objects have changed outside of Terraform', '',
      'Terraform detected the following changes made outside of Terraform since the last "terraform apply":', '',
      '  # ' + drift.resource + ' has changed',
      '  ~ resource "' + parts[0] + '" "' + parts[1] + '" {',
      '      ~ ' + drift.key + ' = "' + drift.from + '" -> "' + drift.to + '"',
      '    }', ''];
  }

  function doInit(tf) {
    tf.initialized = true;
    return { ok: true, output: ['Initializing the backend...', 'Initializing provider plugins...', '- Installing hashicorp/aws...', '',
      'Terraform has been successfully initialized!'], stateChanged: true };
  }

  // Keeps the plan, under planFile when -out gave a name, and returns what to do next.
  function savePlan(tf, plan, planFile) {
    tf.plan = plan;
    if (!planFile) return 'Saved the plan. Review it, then run terraform apply.';
    tf.plan.file = planFile;
    return 'Saved the plan to "' + planFile + '". Review it, then run terraform apply ' + planFile + '.';
  }

  function doPlan(tf, kv, planFile) {
    if (!tf.initialized) {
      return { ok: false, output: ['Error: Backend initialization required, please run "terraform init".'], stateChanged: false };
    }
    var errs = validationErrors(kv);
    if (errs.length) {
      tf.plan = null;
      return { ok: false, output: errs, stateChanged: true };
    }
    var wanted = pickSettings(kv);
    var drift = takeDrift(tf);
    var head = drift ? renderDrift(drift) : [];
    var changes = diff(tf.applied, wanted);
    if (!changes.length) {
      var saved = savePlan(tf, { fingerprint: fingerprint(wanted), add: 0, change: 0, destroy: 0 }, planFile);
      var noChanges = ['No changes. Your infrastructure matches the configuration.'].concat(planFile ? [saved] : []);
      return { ok: true, output: head.concat(noChanges), stateChanged: true, drift: drift };
    }
    var rendered = renderPlan(changes);
    var plan = { fingerprint: fingerprint(wanted), add: rendered.add, change: rendered.change, destroy: rendered.destroy };
    rendered.lines.push('', savePlan(tf, plan, planFile));
    return { ok: true, output: head.concat(rendered.lines), stateChanged: true, drift: drift };
  }

  function doApply(tf, kv, planFile) {
    if (!tf.initialized) {
      return { ok: false, output: ['Error: Backend initialization required, please run "terraform init".'], stateChanged: false };
    }
    if (planFile && (!tf.plan || tf.plan.file !== planFile)) {
      return { ok: false, output: ['Error: No plan file "' + planFile + '". The Desk keeps only the last plan: run terraform plan -out=' + planFile + ' first.'], stateChanged: false };
    }
    if (!tf.plan) {
      return { ok: false, output: ['Error: No saved plan for this configuration. Run terraform plan, review it, then terraform apply.'], stateChanged: false };
    }
    var wanted = pickSettings(kv);
    if (tf.plan.fingerprint !== fingerprint(wanted) || validationErrors(kv).length) {
      return { ok: false, output: ['Error: The saved plan is stale: ' + TF_PATH + ' changed since terraform plan. Run terraform plan again.'], stateChanged: false };
    }
    var p = tf.plan;
    tf.applied = wanted;
    tf.plan = null;
    if (!tf.driftDone) tf.driftPending = true;
    return { ok: true, output: ['Acquiring state lock. This may take a few moments...',
      'Apply complete! Resources: ' + p.add + ' added, ' + p.change + ' changed, ' + p.destroy + ' destroyed.'], stateChanged: true };
  }

  // Quotes and a leading ./ do not change which plan file a name means.
  function cleanPlanName(name) {
    return String(name || '').replace(/^(["'])(.*)\1$/, '$2').replace(/^(\.\/)+/, '');
  }

  // The words after init, plan or apply. planFile is the plan's name or ''; problem says why the command is refused, or ''.
  function parseArguments(sub, words) {
    var planFile = '';
    for (var i = 0; i < words.length; i++) {
      var word = words[i];
      var out = sub === 'plan' && word.match(/^--?out(?:=(.*))?$/);
      if (out) {
        var next = words[i + 1];
        if (out[1] == null && next && next[0] !== '-') i++;
        planFile = cleanPlanName(out[1] != null ? out[1] : (next && next[0] !== '-' ? next : ''));
        if (!planFile) return { planFile: '', problem: 'error: -out needs a name. Use ' + COMMAND_USAGE.plan + '.' };
      } else if (sub === 'apply' && !planFile && word[0] !== '-') {
        planFile = cleanPlanName(word) || word;
      } else if (!(sub === 'apply' && /^--?auto-approve$/.test(word))) {
        return { planFile: '', problem: 'error: the Desk does not support "' + word + '" in terraform ' + sub + '. Use ' + COMMAND_USAGE[sub] + '.' };
      }
    }
    return { planFile: planFile, problem: '' };
  }

  // args: the text after "terraform". parseKV: WorldSim.parseKeyValues.
  function run(world, args, parseKV) {
    var words = String(args || '').split(/\s+/).filter(Boolean);
    var sub = (words.shift() || '').toLowerCase();
    if (['init', 'plan', 'apply'].indexOf(sub) === -1) return { ok: false, output: [USAGE], stateChanged: false };
    var parsed = parseArguments(sub, words);
    if (parsed.problem) return { ok: false, output: [parsed.problem], stateChanged: false };
    var tf = ensureState(world, parseKV);
    if (sub === 'init') return doInit(tf);
    var config = parseConfig(world, parseKV);
    return sub === 'plan' ? doPlan(tf, config, parsed.planFile) : doApply(tf, config, parsed.planFile);
  }

  AIPE.TerraformSim = { TF_PATH: TF_PATH, SCHEMA: SCHEMA, ensureState: ensureState, run: run };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.TerraformSim;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
