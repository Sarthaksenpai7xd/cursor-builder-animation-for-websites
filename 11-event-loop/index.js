/**
 * Day 11: The Event Loop, Microtasks & Macrotasks
 */

console.log('====================================================');
console.log(' Day 11: The Event Loop & Task Priorities');
console.log('====================================================\n');

console.log('--- Event Loop Priority Demonstration ---');
console.log('1. [Sync] Script start');

// Macrotask (Timer)
setTimeout(() => {
  console.log('6. [Macrotask] setTimeout callback');
}, 0);

// Node.js specific microtask queue (runs before Promise microtasks)
process.nextTick(() => {
  console.log('3. [Microtask - nextTick] process.nextTick executed');
});

// Standard Microtask
Promise.resolve().then(() => {
  console.log('4. [Microtask - Promise] Promise.then executed');
});

// queueMicrotask
queueMicrotask(() => {
  console.log('5. [Microtask - queueMicrotask] queueMicrotask executed');
});

// Macrotask (setImmediate)
setImmediate(() => {
  console.log('7. [Macrotask] setImmediate callback');
  console.log('\n Day 11 completed successfully!\n');
});

console.log('2. [Sync] Script end');
