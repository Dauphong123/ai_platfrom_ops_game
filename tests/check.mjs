// Runs named checks and counts the ones that pass. Used by tests/verify.mjs.
export function createChecker() {
  let passed = 0;
  return {
    check(label, fn) {
      try {
        fn();
      } catch (error) {
        console.error(`FAIL: ${label}`);
        throw error;
      }
      passed += 1;
    },
    passedCount: () => passed
  };
}
