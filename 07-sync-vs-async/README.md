# Day 07: Synchronous vs Asynchronous JS

## Key Concepts
- **Single-Threaded Call Stack**: JavaScript executes code sequentially on a single thread.
- **Blocking Operations**: CPU-intensive loops stall the call stack, halting UI rendering and other events.
- **Asynchronous Timers**:
  - `setTimeout(fn, delay)`: Schedules execution after at least `delay` milliseconds.
  - `setInterval(fn, interval)`: Repeatedly schedules execution.
  - `setImmediate(fn)`: Schedules execution on Node's check phase.
- **Timer Drift & Clearing**: Timers are not guaranteed to fire at the exact millisecond due to queue congestion.

## Running the Code
```bash
node 07-sync-vs-async/index.js
```
