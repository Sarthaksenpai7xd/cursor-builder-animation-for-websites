# Day 10: Async/Await & Concurrency Patterns

## Key Concepts
- **`async` / `await`**:
  - `async` functions always return a Promise.
  - `await` suspends execution of the async function until the Promise settles.
  - Allows asynchronous code to read linearly like synchronous code.
- **Error Handling**: Using standard `try...catch...finally` blocks.
- **Promise Combinators**:
  - `Promise.all()`: All must resolve, rejects immediately if any rejects (fail-fast).
  - `Promise.allSettled()`: Waits for all to finish, never rejects; returns statuses.
  - `Promise.race()`: Resolves or rejects with the first promise that settles.
  - `Promise.any()`: Resolves with the first promise that fulfills.

## Running the Code
```bash
node 10-async-await/index.js
```
