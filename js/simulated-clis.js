(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // Commands the game invents for teaching. They look like real tools but have no real-world binary,
  // so every place that shows one to the player tags it as simulated.
  var SIMULATED_CLIS = [
    'gateway-cli',
    'langfuse-cli',
    'mlflow eval compare',
    'mlflow inspect',
    'lm-eval-serving',
    'litellm top-spenders',
    'audit-log query'
  ];

  // True when any segment of a shell line (split on &&, ||, | and ;) starts with a simulated CLI.
  function isSimulated(cmd) {
    return String(cmd || '')
      .toLowerCase()
      .split(/&&|\|\||\||;/)
      .some(function (seg) {
        var s = seg.trim();
        return SIMULATED_CLIS.some(function (name) {
          return s === name || s.indexOf(name + ' ') === 0;
        });
      });
  }

  AIPE.SimulatedClis = { SIMULATED_CLIS: SIMULATED_CLIS, isSimulated: isSimulated };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.SimulatedClis;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
