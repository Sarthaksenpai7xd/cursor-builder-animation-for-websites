/**
 * Day 06: Closures, Currying, and Memoization Patterns
 */

console.log('====================================================');
console.log(' Day 06: Closures & Higher-Order Functions');
console.log('====================================================\n');

// 1. Data Encapsulation & Private Variables
function createBankAccount(initialBalance = 0) {
  let balance = initialBalance; // Private variable retained via closure

  return {
    deposit(amount) {
      if (amount <= 0) throw new Error('Deposit must be positive');
      balance += amount;
      return balance;
    },
    withdraw(amount) {
      if (amount > balance) throw new Error('Insufficient funds');
      balance -= amount;
      return balance;
    },
    getBalance() {
      return balance;
    }
  };
}

function testEncapsulation() {
  console.log('--- 1. Private State with Closures ---');
  const account = createBankAccount(100);
  console.log('Initial balance:', account.getBalance());
  account.deposit(50);
  console.log('After deposit $50:', account.getBalance());
  account.withdraw(30);
  console.log('After withdraw $30:', account.getBalance());
  console.log('Direct balance access undefined:', account.balance);
  console.log();
}

// 2. Function Currying
function testCurrying() {
  console.log('--- 2. Function Currying ---');

  // Generic curry helper
  function curry(fn) {
    return function curried(...args) {
      if (args.length >= fn.length) {
        return fn.apply(this, args);
      }
      return function(...nextArgs) {
        return curried.apply(this, args.concat(nextArgs));
      };
    };
  }

  function multiply(a, b, c) {
    return a * b * c;
  }

  const curriedMultiply = curry(multiply);
  console.log('curriedMultiply(2)(3)(4):', curriedMultiply(2)(3)(4));
  console.log('curriedMultiply(2, 3)(4):', curriedMultiply(2, 3)(4));

  const doubleAndTriple = curriedMultiply(2)(3); // specialized partial application
  console.log('doubleAndTriple(5) =', doubleAndTriple(5));
  console.log();
}

// 3. Memoization Utility
function testMemoization() {
  console.log('--- 3. Memoization with Closures ---');

  function memoize(fn) {
    const cache = new Map(); // Closure holds cache across calls
    return function(...args) {
      const key = JSON.stringify(args);
      if (cache.has(key)) {
        console.log(`[Cache HIT] for args: ${key}`);
        return cache.get(key);
      }
      console.log(`[Computing...] for args: ${key}`);
      const result = fn(...args);
      cache.set(key, result);
      return result;
    };
  }

  // Expensive computation simulation
  function fibonacci(n) {
    if (n <= 1) return n;
    return fibonacci(n - 1) + fibonacci(n - 2);
  }

  const memoizedFib = memoize(fibonacci);
  console.log('fib(10) first call:', memoizedFib(10));
  console.log('fib(10) second call:', memoizedFib(10));
  console.log();
}

testEncapsulation();
testCurrying();
testMemoization();

console.log(' Day 06 completed successfully!\n');
