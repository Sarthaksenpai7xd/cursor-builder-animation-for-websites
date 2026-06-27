/**
 * Day 07: Synchronous vs Asynchronous JS
 */

console.log('====================================================');
console.log(' Day 07: Synchronous vs Asynchronous JS');
console.log('====================================================\n');

// 1. Call Stack Demonstration
console.log('--- 1. Call Stack Execution Order ---');
function first() {
  console.log('Inside first()');
  second();
  console.log('Exiting first()');
}

function second() {
  console.log('Inside second()');
  third();
  console.log('Exiting second()');
}

function third() {
  console.log('Inside third()');
}

first();
console.log();

// 2. Non-blocking Asynchronous Timers
console.log('--- 2. Non-blocking Timer Execution ---');
console.log('[1] Synchronous start');

const timerId = setTimeout(() => {
  console.log('[3] Async timer fired (0ms delay)');
}, 0);

console.log('[2] Synchronous end (runs before timer!)');

// 3. Repeating Intervals and Clearing
setTimeout(() => {
  console.log('\n--- 3. Interval & Cleanup ---');
  let count = 0;
  const intervalId = setInterval(() => {
    count++;
    console.log(`Interval tick: ${count}`);
    if (count >= 3) {
      clearInterval(intervalId);
      console.log('Cleared interval after 3 ticks.');
      console.log('\n Day 07 completed successfully!\n');
    }
  }, 100);
}, 50);
