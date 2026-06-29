# Day 09: Promises & Error Handling

## Key Concepts
- **Promise States**:
  - `pending`: Initial state, neither fulfilled nor rejected.
  - `fulfilled`: The operation succeeded, has a value.
  - `rejected`: The operation failed, has a reason (error).
- **Promise Chaining**:
  - Each `.then()` returns a new Promise.
  - Returning a value inside `.then()` resolves the chained promise with that value.
  - Returning a promise waits for that inner promise to settle.
- **Error Propagation**:
  - `.catch()` catches rejections from anywhere upstream in the promise chain.
  - `.finally()` runs regardless of fulfillment or rejection.
- **Promisification**: Converting callback-based APIs into Promise-returning functions.

## Running the Code
```bash
node 09-promises/index.js
```
