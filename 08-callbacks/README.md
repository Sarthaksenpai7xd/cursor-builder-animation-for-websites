# Day 08: Callbacks & Asynchronous Control Flow

## Key Concepts
- **Callback Convention**: Functions passed as arguments to be executed once an asynchronous operation finishes.
- **Node.js Error-First Standard**: `callback(err, data)`. The first argument is reserved for an error object (or `null` on success).
- **Callback Hell**: Deeply nested callbacks that make error propagation and control flow difficult to read.
- **Flow Control**:
  - Sequential execution: executing tasks in series.
  - Parallel execution: starting tasks concurrently and aggregating results with a countdown barrier.

## Running the Code
```bash
node 08-callbacks/index.js
```
