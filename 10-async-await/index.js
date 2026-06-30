/**
 * Day 10: Async/Await & Concurrency Patterns
 */

console.log('====================================================');
console.log(' Day 10: Async/Await & Concurrency Patterns');
console.log('====================================================\n');

const wait = (ms, value, shouldFail = false) =>
  new Promise((resolve, reject) => {
    setTimeout(() => {
      if (shouldFail) reject(new Error(`Failed: ${value}`));
      else resolve(value);
    }, ms);
  });

// 1. Sequential vs Concurrent Execution
async function runAsyncExamples() {
  console.log('--- 1. Linear Async/Await & Error Handling ---');
  try {
    const user = await wait(100, { id: 1, name: 'Alice' });
    console.log('Fetched user:', user);

    const posts = await wait(100, ['Post 1', 'Post 2']);
    console.log('Fetched posts:', posts);
  } catch (err) {
    console.error('Error in sequential flow:', err);
  }

  // 2. Promise.all vs Promise.allSettled
  console.log('\n--- 2. Promise Combinators ---');

  // Promise.all
  const allResults = await Promise.all([
    wait(100, 'Service A'),
    wait(150, 'Service B'),
    wait(50, 'Service C')
  ]);
  console.log('Promise.all results (concurrent):', allResults);

  // Promise.allSettled
  const settled = await Promise.allSettled([
    wait(100, 'Success 1'),
    wait(50, 'Failed Task', true),
    wait(80, 'Success 2')
  ]);
  console.log('Promise.allSettled results:');
  settled.forEach((res, i) => {
    console.log(` Task ${i + 1}: status=${res.status}, value/reason=${res.value || res.reason.message}`);
  });

  // 3. Promise.race
  const winner = await Promise.race([
    wait(200, 'Slow runner'),
    wait(50, 'Fast runner')
  ]);
  console.log('\nPromise.race winner:', winner);

  // 4. Async Iteration (for await...of)
  console.log('\n--- 3. for await...of Iteration ---');
  const asyncTasks = [wait(50, 'Chunk 1'), wait(50, 'Chunk 2'), wait(50, 'Chunk 3')];
  for await (const chunk of asyncTasks) {
    console.log('Processed:', chunk);
  }

  console.log('\n Day 10 completed successfully!\n');
}

runAsyncExamples();
