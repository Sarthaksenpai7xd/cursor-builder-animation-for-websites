/**
 * Day 08: Callbacks & Asynchronous Control Flow
 */

console.log('====================================================');
console.log(' Day 08: Callbacks & Asynchronous Control Flow');
console.log('====================================================\n');

// Simulated async database call with error-first callback
function fetchUser(userId, callback) {
  setTimeout(() => {
    if (userId <= 0) {
      return callback(new Error('Invalid user ID: must be > 0'));
    }
    callback(null, { id: userId, username: 'dev_' + userId });
  }, 100);
}

function fetchUserPosts(user, callback) {
  setTimeout(() => {
    callback(null, [
      { id: 101, title: 'JavaScript Mastery', author: user.username },
      { id: 102, title: 'Async Control Flow', author: user.username }
    ]);
  }, 100);
}

// 1. Error-First Callback Execution
console.log('--- 1. Error Handling with Error-First Callbacks ---');
fetchUser(-1, (err, user) => {
  if (err) {
    console.log('Caught expected error correctly:', err.message);
  }
});

// 2. Sequential Async Workflow
setTimeout(() => {
  console.log('\n--- 2. Sequential Callback Flow ---');
  fetchUser(42, (err, user) => {
    if (err) return console.error('Error fetching user:', err);
    console.log('User retrieved:', user);

    fetchUserPosts(user, (err, posts) => {
      if (err) return console.error('Error fetching posts:', err);
      console.log('Posts retrieved:', posts);

      // 3. Parallel Execution Barrier
      testParallelCallbacks();
    });
  });
}, 200);

// 3. Parallel Execution with Countdown Barrier
function testParallelCallbacks() {
  console.log('\n--- 3. Parallel Callback Barrier ---');

  const userIds = [1, 2, 3];
  const results = [];
  let completed = 0;

  userIds.forEach(id => {
    fetchUser(id, (err, user) => {
      if (!err) results.push(user);
      completed++;

      if (completed === userIds.length) {
        console.log('All parallel fetches finished:', results);
        console.log('\n Day 08 completed successfully!\n');
      }
    });
  });
}
