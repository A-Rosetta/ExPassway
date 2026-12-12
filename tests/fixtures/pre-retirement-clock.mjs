// Legacy feature tests exercise the transition window long after the deployed
// deadline. This clock is installed only in the Node test process.
const testStart = Date.parse("2026-12-12T00:00:00.000Z");
const monotonicStart = performance.now();
Date.now = () => testStart + Math.floor(performance.now() - monotonicStart);
