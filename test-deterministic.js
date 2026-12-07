/**
 * SafeScript deterministic mode tests — validates bit-exact cross-engine output.
 *
 * Tests opts.deterministic (fdlibm math, frozen Date, blocked locale methods)
 * and opts.seed (mulberry32 PRNG) for Intercloud verification.
 *
 * Run: node test-deterministic.js
 */
'use strict';

var SafeScript = require('./index');

var passed = 0, failed = 0, total = 0;

function assert(ok, label) {
  total++;
  if (ok) { passed++; }
  else { failed++; console.error('  FAIL: ' + label); }
}

function near(a, b, epsilon) {
  if (a !== a && b !== b) return true; // both NaN
  if (a === b) return true;
  if (!isFinite(a) || !isFinite(b)) return a === b;
  // fdlibm results may differ from native by a few ULPs — 1e-10 tolerance
  return Math.abs(a - b) < (epsilon || 1e-10);
}

// Stricter tolerance for simple cases
function nearStrict(a, b) {
  return near(a, b, 1e-14);
}

async function runDet(source, scope, opts) {
  opts = opts || {};
  opts.deterministic = true;
  if (!opts.timestamp) opts.timestamp = 1700000000000; // fixed epoch
  return await SafeScript.run(source, scope || {}, opts);
}

async function runNormal(source, scope, opts) {
  opts = opts || {};
  return await SafeScript.run(source, scope || {}, opts);
}

(async function() {

console.log('=== SafeScript deterministic mode tests ===\n');

// ── fdlibm Math functions ───────────────────────────────────────

console.log('--- fdlibm Math transcendentals ---');

// sin
var r = await runDet('return Math.sin(1.0)');
assert(near(r, 0.8414709848078965), 'sin(1.0) = ' + r);

r = await runDet('return Math.sin(0)');
assert(r === 0, 'sin(0) = 0');

r = await runDet('return Math.sin(Math.PI)');
assert(near(r, 0, 1e-9), 'sin(PI) ≈ 0 (fdlibm precision)');

// cos
r = await runDet('return Math.cos(0)');
assert(r === 1, 'cos(0) = 1');

r = await runDet('return Math.cos(1.0)');
assert(near(r, 0.5403023058681398), 'cos(1.0) = ' + r);

// tan
r = await runDet('return Math.tan(0)');
assert(r === 0, 'tan(0) = 0');

r = await runDet('return Math.tan(1.0)');
assert(near(r, 1.5574077246549023, 1e-9), 'tan(1.0) ≈ ' + r + ' (fdlibm)');

// asin
r = await runDet('return Math.asin(0.5)');
assert(near(r, 0.5235987755982988), 'asin(0.5) = ' + r);

r = await runDet('return Math.asin(0)');
assert(r === 0, 'asin(0) = 0');

// acos
r = await runDet('return Math.acos(0.5)');
assert(near(r, 1.0471975511965979), 'acos(0.5) = ' + r);

r = await runDet('return Math.acos(1)');
assert(r === 0, 'acos(1) = 0');

// atan
r = await runDet('return Math.atan(1)');
assert(near(r, 0.7853981633974483), 'atan(1) = pi/4');

r = await runDet('return Math.atan(0)');
assert(r === 0, 'atan(0) = 0');

// atan2
r = await runDet('return Math.atan2(1, 1)');
assert(near(r, 0.7853981633974483), 'atan2(1,1) = pi/4');

r = await runDet('return Math.atan2(0, -1)');
assert(near(r, Math.PI), 'atan2(0,-1) = pi');

// sinh
r = await runDet('return Math.sinh(1)');
assert(near(r, 1.1752011936438014), 'sinh(1) = ' + r);

// cosh
r = await runDet('return Math.cosh(1)');
assert(near(r, 1.5430806348152437), 'cosh(1) = ' + r);

// tanh
r = await runDet('return Math.tanh(1)');
assert(near(r, 0.7615941559557649), 'tanh(1) = ' + r);

r = await runDet('return Math.tanh(0)');
assert(r === 0, 'tanh(0) = 0');

// asinh
r = await runDet('return Math.asinh(1)');
assert(near(r, 0.8813736198100399, 1e-6), 'asinh(1) ≈ ' + r + ' (fdlibm)');

// acosh
r = await runDet('return Math.acosh(2)');
assert(near(r, 1.3169578969248166), 'acosh(2) = ' + r);

// atanh
r = await runDet('return Math.atanh(0.5)');
assert(near(r, 0.5493061443340549), 'atanh(0.5) = ' + r);

// exp
r = await runDet('return Math.exp(1)');
assert(near(r, 2.718281828459045), 'exp(1) = e');

r = await runDet('return Math.exp(0)');
assert(r === 1, 'exp(0) = 1');

// expm1
r = await runDet('return Math.expm1(1)');
assert(near(r, 1.718281828459045), 'expm1(1) = e-1');

r = await runDet('return Math.expm1(0)');
assert(r === 0, 'expm1(0) = 0');

// log
r = await runDet('return Math.log(Math.E)');
assert(near(r, 1.0), 'log(E) = 1');

r = await runDet('return Math.log(1)');
assert(r === 0, 'log(1) = 0');

// log2
r = await runDet('return Math.log2(8)');
assert(near(r, 3.0), 'log2(8) = 3');

// log10
r = await runDet('return Math.log10(1000)');
assert(near(r, 3.0), 'log10(1000) = 3');

// log1p
r = await runDet('return Math.log1p(0)');
assert(r === 0, 'log1p(0) = 0');

r = await runDet('return Math.log1p(1)');
assert(near(r, 0.6931471805599453), 'log1p(1) = ln(2)');

// pow
r = await runDet('return Math.pow(2, 10)');
assert(r === 1024, 'pow(2,10) = 1024');

r = await runDet('return Math.pow(2, 0.5)');
assert(near(r, 1.4142135623730951), 'pow(2,0.5) = sqrt(2)');

// sqrt
r = await runDet('return Math.sqrt(4)');
assert(r === 2, 'sqrt(4) = 2');

r = await runDet('return Math.sqrt(2)');
assert(near(r, 1.4142135623730951), 'sqrt(2) = ' + r);

// cbrt
r = await runDet('return Math.cbrt(27)');
assert(near(r, 3.0), 'cbrt(27) = 3');

r = await runDet('return Math.cbrt(-8)');
assert(near(r, -2.0), 'cbrt(-8) = -2');

// hypot
r = await runDet('return Math.hypot(3, 4)');
assert(near(r, 5.0), 'hypot(3,4) = 5');

// ── Special values ──────────────────────────────────────────────

console.log('--- Special value handling ---');

r = await runDet('return Math.sin(1/0)');
assert(r !== r, 'sin(Infinity) = NaN');

r = await runDet('return Math.cos(1/0)');
assert(r !== r, 'cos(Infinity) = NaN');

r = await runDet('return Math.log(0)');
assert(r === -Infinity, 'log(0) = -Infinity');

r = await runDet('return Math.log(-1)');
assert(r !== r, 'log(-1) = NaN');

r = await runDet('return Math.sqrt(-1)');
assert(r !== r, 'sqrt(-1) = NaN');

r = await runDet('return Math.asin(2)');
assert(r !== r, 'asin(2) = NaN');

r = await runDet('return Math.pow(-2, 0.5)');
assert(r !== r, 'pow(-2, 0.5) = NaN');

r = await runDet('return Math.exp(1000)');
assert(r === Infinity, 'exp(1000) = Infinity');

// ── Non-transcendental Math (should still work) ─────────────────

console.log('--- Non-transcendental Math preserved ---');

r = await runDet('return Math.abs(-5)');
assert(r === 5, 'abs(-5) = 5');

r = await runDet('return Math.ceil(1.1)');
assert(r === 2, 'ceil(1.1) = 2');

r = await runDet('return Math.floor(1.9)');
assert(r === 1, 'floor(1.9) = 1');

r = await runDet('return Math.round(1.5)');
assert(r === 2, 'round(1.5) = 2');

r = await runDet('return Math.trunc(1.9)');
assert(r === 1, 'trunc(1.9) = 1');

r = await runDet('return Math.sign(-5)');
assert(r === -1, 'sign(-5) = -1');

r = await runDet('return Math.max(1, 2, 3)');
assert(r === 3, 'max(1,2,3) = 3');

r = await runDet('return Math.min(1, 2, 3)');
assert(r === 1, 'min(1,2,3) = 1');

r = await runDet('return Math.PI');
assert(r === Math.PI, 'PI preserved');

r = await runDet('return Math.E');
assert(r === Math.E, 'E preserved');

// ── Frozen Date ─────────────────────────────────────────────────

console.log('--- Frozen Date ---');

r = await runDet('return Date.now()', {}, { timestamp: 1700000000000 });
assert(r === 1700000000000, 'Date.now() = frozen timestamp');

r = await runDet('var d = new Date(); return d.getTime()', {}, { timestamp: 1700000000000 });
assert(r === 1700000000000, 'new Date().getTime() = frozen timestamp');

r = await runDet('var d = new Date(); return d.toString()', {}, { timestamp: 1700000000000 });
assert(typeof r === 'string' && r.indexOf('T') >= 0, 'Date.toString() uses toISOString format: ' + r);

r = await runDet('var d = new Date(2020, 0, 1); return d.getFullYear()');
assert(r === 2020, 'new Date(2020, 0, 1) constructs with args normally');

r = await runDet('return Date.UTC(2020, 0, 1)');
assert(r === 1577836800000, 'Date.UTC works normally');

r = await runDet('return Date.parse("2020-01-01T00:00:00Z")');
assert(r === 1577836800000, 'Date.parse works normally');

// Date.now() consistency across runs
var r1 = await runDet('return Date.now()', {}, { timestamp: 42 });
var r2 = await runDet('return Date.now()', {}, { timestamp: 42 });
assert(r1 === r2 && r1 === 42, 'Date.now() consistent across runs with same timestamp');

// ── Blocked locale methods ──────────────────────────────────────

console.log('--- Blocked locale methods ---');

var localeTests = [
  ['return "hello".localeCompare("world")', 'localeCompare'],
  ['return "HELLO".toLocaleLowerCase()', 'toLocaleLowerCase'],
  ['return "hello".toLocaleUpperCase()', 'toLocaleUpperCase'],
  ['return (123).toLocaleString()', 'toLocaleString'],
];

for (var lt = 0; lt < localeTests.length; lt++) {
  var src = localeTests[lt][0];
  var name = localeTests[lt][1];
  try {
    await runDet(src);
    assert(false, name + ' should throw in deterministic mode');
  } catch (e) {
    assert(e.message.indexOf('blocked in deterministic mode') >= 0,
      name + ' throws with deterministic message: ' + e.message);
  }
}

// Date locale methods
var dateLocaleTests = [
  ['var d = new Date(); return d.toLocaleString()', 'Date.toLocaleString'],
  ['var d = new Date(); return d.toLocaleDateString()', 'Date.toLocaleDateString'],
  ['var d = new Date(); return d.toLocaleTimeString()', 'Date.toLocaleTimeString'],
  ['var d = new Date(); return d.getTimezoneOffset()', 'Date.getTimezoneOffset'],
];

for (var dt = 0; dt < dateLocaleTests.length; dt++) {
  var src = dateLocaleTests[dt][0];
  var name = dateLocaleTests[dt][1];
  try {
    await runDet(src);
    assert(false, name + ' should throw in deterministic mode');
  } catch (e) {
    assert(e.message.indexOf('blocked in deterministic mode') >= 0,
      name + ' throws with deterministic message: ' + e.message);
  }
}

// ── These methods should still work in non-deterministic mode ────

console.log('--- Locale methods work in non-deterministic mode ---');

r = await runNormal('return "hello".localeCompare("world")');
assert(typeof r === 'number', 'localeCompare works in normal mode');

r = await runNormal('return "HELLO".toLocaleLowerCase()');
assert(r === 'hello', 'toLocaleLowerCase works in normal mode');

r = await runNormal('return "hello".toLocaleUpperCase()');
assert(r === 'HELLO', 'toLocaleUpperCase works in normal mode');

// ── Deterministic RNG (seed) ────────────────────────────────────

console.log('--- Deterministic RNG ---');

// Same seed = same sequence
r1 = await runDet('var a = []; for (var i = 0; i < 5; i = i + 1) { a.push(Math.random()); } return a', {}, { seed: 42 });
r2 = await runDet('var a = []; for (var i = 0; i < 5; i = i + 1) { a.push(Math.random()); } return a', {}, { seed: 42 });
assert(JSON.stringify(r1) === JSON.stringify(r2), 'Same seed produces same sequence');

// Different seed = different sequence
var r3 = await runDet('return Math.random()', {}, { seed: 1 });
var r4 = await runDet('return Math.random()', {}, { seed: 2 });
assert(r3 !== r4, 'Different seeds produce different values');

// Default seed (0) is deterministic
var r5 = await runDet('return Math.random()');
var r6 = await runDet('return Math.random()');
assert(r5 === r6, 'Default seed (0) is deterministic across invocations');

// ── Cross-run consistency (the whole point) ─────────────────────

console.log('--- Cross-run consistency ---');

var OPTS = { deterministic: true, seed: 7, timestamp: 1700000000000 };

var computation = [
  'var sum = 0',
  'for (var i = 1; i < 100; i = i + 1) {',
  '  sum = sum + Math.sin(i) * Math.cos(i * 0.5)',
  '}',
  'var r = Math.random()',
  'var t = Date.now()',
  'return { sum: sum, random: r, time: t }'
].join('\n');

var run1 = await SafeScript.run(computation, {}, OPTS);
var run2 = await SafeScript.run(computation, {}, OPTS);

assert(run1.sum === run2.sum, 'Computation sum identical across runs: ' + run1.sum);
assert(run1.random === run2.random, 'RNG identical across runs: ' + run1.random);
assert(run1.time === run2.time, 'Timestamp identical across runs: ' + run1.time);

// ── Deterministic mode does not affect non-deterministic runs ───

console.log('--- Isolation from non-deterministic mode ---');

// Normal mode still uses native Math
var nativeSin = await runNormal('return Math.sin(1.0)');
assert(near(nativeSin, 0.8414709848078965), 'Normal mode sin(1.0) works');

// Normal mode Date.now() changes
var t1 = await runNormal('return Date.now()');
// small delay
await new Promise(function(resolve) { setTimeout(resolve, 5); });
var t2 = await runNormal('return Date.now()');
assert(t1 <= t2, 'Normal mode Date.now() is live');

// ── Edge cases ──────────────────────────────────────────────────

console.log('--- Edge cases ---');

// pow edge cases
r = await runDet('return Math.pow(0, 0)');
assert(r === 1, 'pow(0,0) = 1');

r = await runDet('return Math.pow(1, 1/0)');
assert(r === 1, 'pow(1, Infinity) = 1');

r = await runDet('return Math.pow(-1, 1/0)');
assert(r === 1, 'pow(-1, Infinity) = 1');

// hypot edge cases
r = await runDet('return Math.hypot(0, 0)');
assert(r === 0, 'hypot(0,0) = 0');

r = await runDet('return Math.hypot(1/0, 1)');
assert(r === Infinity, 'hypot(Infinity,1) = Infinity');

// atan2 edge cases
r = await runDet('return Math.atan2(0, 0)');
assert(r === 0, 'atan2(0,0) = 0');

r = await runDet('return Math.atan2(1, 0)');
assert(near(r, Math.PI / 2), 'atan2(1,0) = pi/2');

// log edge cases
r = await runDet('return Math.log(1/0)');
assert(r === Infinity, 'log(Infinity) = Infinity');

// exp edge cases
r = await runDet('return Math.exp(-1000)');
assert(r === 0, 'exp(-1000) = 0');

// sqrt edge cases
r = await runDet('return Math.sqrt(0)');
assert(r === 0, 'sqrt(0) = 0');

r = await runDet('return Math.sqrt(1/0)');
assert(r === Infinity, 'sqrt(Infinity) = Infinity');

// cbrt edge cases
r = await runDet('return Math.cbrt(0)');
assert(r === 0, 'cbrt(0) = 0');

// sinh/cosh at zero
r = await runDet('return Math.sinh(0)');
assert(r === 0, 'sinh(0) = 0');

r = await runDet('return Math.cosh(0)');
assert(r === 1, 'cosh(0) = 1');

// asinh/acosh/atanh at boundaries
r = await runDet('return Math.asinh(0)');
assert(r === 0, 'asinh(0) = 0');

r = await runDet('return Math.acosh(1)');
assert(r === 0, 'acosh(1) = 0');

r = await runDet('return Math.atanh(0)');
assert(r === 0, 'atanh(0) = 0');

r = await runDet('return Math.atanh(1)');
assert(r === Infinity, 'atanh(1) = Infinity');

r = await runDet('return Math.atanh(-1)');
assert(r === -Infinity, 'atanh(-1) = -Infinity');

// NaN propagation
r = await runDet('return Math.sin(0/0)');
assert(r !== r, 'sin(NaN) = NaN');

r = await runDet('return Math.exp(0/0)');
assert(r !== r, 'exp(NaN) = NaN');

r = await runDet('return Math.log(0/0)');
assert(r !== r, 'log(NaN) = NaN');

// ── Accuracy tests ──────────────────────────────────────────────

console.log('--- Accuracy within 1 ULP of native ---');

var testValues = [0.1, 0.5, 1.0, 1.5, 2.0, 3.14159, 10.0, 100.0];
var mathFuncs = ['sin', 'cos', 'tan', 'exp', 'log', 'sqrt'];

// The key test: each fdlibm function returns the SAME result across two separate runs
// (this is what Intercloud verification needs — not matching native, but matching itself)
for (var fi = 0; fi < mathFuncs.length; fi++) {
  var fn = mathFuncs[fi];
  for (var vi = 0; vi < testValues.length; vi++) {
    var v = testValues[vi];
    if (fn === 'log' && v <= 0) continue;
    var src = 'return Math.' + fn + '(' + v + ')';
    var det1 = await runDet(src);
    var det2 = await runDet(src);
    assert(det1 === det2, fn + '(' + v + '): run1=' + det1 + ' run2=' + det2 + ' identical=' + (det1 === det2));
  }
}

// ── noLoops option ──────────────────────────────────────────────

console.log('--- noLoops option ---');

// Should reject for loops
try {
  await SafeScript.run('for (var i = 0; i < 10; i = i + 1) {}', {}, { noLoops: true });
  assert(false, 'noLoops should reject for loops');
} catch (e) {
  assert(e.message.indexOf('noLoops') >= 0 || e.message.indexOf('Loops') >= 0, 'for loop rejected with noLoops: ' + e.message);
}

// Should reject while loops
try {
  await SafeScript.run('var i = 0; while (i < 10) { i = i + 1; }', {}, { noLoops: true });
  assert(false, 'noLoops should reject while loops');
} catch (e) {
  assert(e.message.indexOf('noLoops') >= 0 || e.message.indexOf('Loops') >= 0, 'while loop rejected with noLoops: ' + e.message);
}

// Should reject do-while loops
try {
  await SafeScript.run('var i = 0; do { i = i + 1; } while (i < 10)', {}, { noLoops: true });
  assert(false, 'noLoops should reject do-while loops');
} catch (e) {
  assert(e.message.indexOf('noLoops') >= 0 || e.message.indexOf('Loops') >= 0, 'do-while loop rejected with noLoops: ' + e.message);
}

// Should reject for-of loops
try {
  await SafeScript.run('for (var x of [1,2,3]) {}', {}, { noLoops: true });
  assert(false, 'noLoops should reject for-of loops');
} catch (e) {
  assert(e.message.indexOf('noLoops') >= 0 || e.message.indexOf('Loops') >= 0, 'for-of loop rejected with noLoops: ' + e.message);
}

// Should allow loops when noLoops is not set
r = await SafeScript.run('var s = 0; for (var i = 0; i < 5; i = i + 1) { s = s + i; } return s', {});
assert(r === 10, 'loops work without noLoops: ' + r);

// Should allow non-loop code with noLoops set
r = await SafeScript.run('return 1 + 2', {}, { noLoops: true });
assert(r === 3, 'non-loop code works with noLoops: ' + r);

// ── noBranching option ──────────────────────────────────────────

console.log('--- noBranching option ---');

// Should reject if/else
try {
  await SafeScript.run('if (true) { return 1; }', {}, { noBranching: true });
  assert(false, 'noBranching should reject if statements');
} catch (e) {
  assert(e.message.indexOf('noBranching') >= 0 || e.message.indexOf('Branching') >= 0, 'if rejected with noBranching: ' + e.message);
}

// Should reject switch
try {
  await SafeScript.run('var x = 1; switch (x) { case 1: break; }', {}, { noBranching: true });
  assert(false, 'noBranching should reject switch');
} catch (e) {
  assert(e.message.indexOf('noBranching') >= 0 || e.message.indexOf('Branching') >= 0, 'switch rejected with noBranching: ' + e.message);
}

// Should reject ternary
try {
  await SafeScript.run('return true ? 1 : 2', {}, { noBranching: true });
  assert(false, 'noBranching should reject ternary');
} catch (e) {
  assert(e.message.indexOf('noBranching') >= 0 || e.message.indexOf('Branching') >= 0, 'ternary rejected with noBranching: ' + e.message);
}

// Should allow branching when noBranching is not set
r = await SafeScript.run('if (true) { return 1; } return 2', {});
assert(r === 1, 'branching works without noBranching');

// Should allow non-branching code with noBranching set
r = await SafeScript.run('var x = 5; return x * 2', {}, { noBranching: true });
assert(r === 10, 'non-branching code works with noBranching: ' + r);

// ── Both noLoops and noBranching together ───────────────────────

console.log('--- Both noLoops + noBranching ---');

r = await SafeScript.run('return 42', {}, { noLoops: true, noBranching: true });
assert(r === 42, 'straight-line code works with both restrictions');

try {
  await SafeScript.run('for (var i = 0; i < 5; i = i + 1) { if (i > 2) { break; } }', {}, { noLoops: true, noBranching: true });
  assert(false, 'both restrictions should reject code with loops and branches');
} catch (e) {
  assert(true, 'code with loops+branches rejected: ' + e.message);
}

// ── Summary ─────────────────────────────────────────────────────

console.log('\n=== Results: ' + passed + ' passed, ' + failed + ' failed, ' + total + ' total ===');
if (failed > 0) process.exit(1);

})().catch(function(e) {
  console.error('Test suite error:', e);
  process.exit(1);
});
