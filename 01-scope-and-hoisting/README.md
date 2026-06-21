# Day 01: Scope, Hoisting & Variable Declarations

## Key Concepts
- **Scope Hierarchy**: Global scope, Function scope, and Block scope.
- **Variable Declarations**:
  - `var`: Function-scoped, hoisted and initialized to `undefined`, can be re-declared.
  - `let`: Block-scoped, hoisted into the Temporal Dead Zone (TDZ), cannot be re-declared in the same scope.
  - `const`: Block-scoped, immutable binding (identifier cannot be reassigned, though object contents can mutate).
- **Hoisting**:
  - Variable declarations are hoisted during the memory creation phase.
  - Function declarations are hoisted completely with their definitions.
  - Function expressions are only hoisted according to their variable declaration rule.
- **Temporal Dead Zone (TDZ)**: The period between entering scope and variable declaration execution where accessing `let` or `const` throws a `ReferenceError`.

## Running the Code
```bash
node 01-scope-and-hoisting/index.js
```
