/**
 * Day 09: Promises, Chaining, and Promisification
 */

console.log('====================================================');
console.log(' Day 09: Promises & Error Handling');
console.log('====================================================\n');

// 1. Creating and Resolving a Promise
function delay(ms, value) {
  return new Promise((resolve) => {
    setTimeout(() => resolve(value), ms);
  });
}

function simulateError(ms, message) {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error(message)), ms);
  });
}

// 2. Chaining Promises
console.log('--- 1. Promise Chaining ---');
delay(100, 10)
  .then(val => {
    console.log('Step 1:', val);
    return val * 2;
  })
  .then(val => {
    console.log('Step 2 (transformed):', val);
    return delay(100, val + 5); // Returning a new Promise
  })
  .then(val => {
    console.log('Step 3 (delayed result):', val);
  })
  .catch(err => {
    console.error('Chain caught error:', err.message);
  })
  .finally(() => {
    console.log('Chain step complete.\n');
    testPromisify();
  });

// 3. Custom Promisify Utility
function promisify(callbackFn) {
  return function(...args) {
    return new Promise((resolve, reject) => {
      callbackFn(...args, (err, data) => {
        if (err) return reject(err);
        resolve(data);
      });
    });
  };
}

function testPromisify() {
  console.log('--- 2. Custom Promisify Function ---');

  // Legacy callback function
  function legacyReadRecord(id, cb) {
    setTimeout(() => {
      if (id === 0) return cb(new Error('Record not found'));
      cb(null, { id, title: 'Doc #' + id });
    }, 100);
  }

  const promisifiedRead = promisify(legacyReadRecord);

  promisifiedRead(101)
    .then(record => {
      console.log('Promisified call succeeded:', record);
      return promisifiedRead(0);
    })
    .catch(err => {
      console.log('Promisified call caught error:', err.message);
      console.log('\n Day 09 completed successfully!\n');
    });
}
