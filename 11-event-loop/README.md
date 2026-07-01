# Day 11: The Event Loop & Microtasks

## Key Concepts
- **Call Stack**: Executes synchronous scripts until empty.
- **Microtask Queue**:
  - `process.nextTick()` (Node.js microtask priority).
  - `Promise.then()`, `catch()`, `finally()`.
  - `queueMicrotask()`.
  - Drained completely after each synchronous tick before picking the next macrotask.
- **Macrotask (Task) Queue**:
  - `setTimeout()`, `setInterval()`, I/O events, `setImmediate()` (Node.js).
- **Execution Order Rule**:
  `Synchronous Code` -> `process.nextTick` -> `Microtasks` -> `Macrotasks`.

## Running the Code
```bash
node 11-event-loop/index.js
```
