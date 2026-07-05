# Day 15: Mini Project: Reactive State Store

## Key Concepts
- **Predictable State Container**:
  - Implements a Redux/Zustand-style reactive state management architecture.
  - Immutability: State is read-only and modified solely through pure reducer functions.
- **Store Capabilities**:
  - `getState()`: Access current state snapshot.
  - `dispatch(action)`: Send actions to update state.
  - `subscribe(listener)`: Notify listeners whenever state transitions occur, returning an `unsubscribe()` function.
- **Middleware Pipeline**:
  - Intercepting dispatches for logging, telemetry, and handling async functions (thunks).

## Running the Code
```bash
node 15-mini-project-store/index.js
```
