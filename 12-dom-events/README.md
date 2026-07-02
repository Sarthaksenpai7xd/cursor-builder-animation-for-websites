# Day 12: DOM Events & Delegation Architecture

## Key Concepts
- **Event Flow Phases**:
  1. **Capturing Phase**: Event descends from Window/Document down to the target element.
  2. **Target Phase**: Event arrives at the intended target element.
  3. **Bubbling Phase**: Event bubbles up from target back toward the root.
- **Event Control**:
  - `event.stopPropagation()`: Halts progression up/down the hierarchy.
  - `event.preventDefault()`: Prevents the browser's default user action.
- **Event Delegation**:
  - Attaching a single event listener on a common ancestor to manage dynamic child nodes, saving memory and avoiding manual event listener attachment on dynamic lists.

## Running the Code
```bash
node 12-dom-events/index.js
```
