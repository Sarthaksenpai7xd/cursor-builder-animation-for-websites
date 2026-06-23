# Day 03: Functions, Arrow Functions & Context (`this`)

## Key Concepts
- **Function Types**:
  - Declarations vs Expressions vs Arrow Functions.
- **The `this` Binding Rules**:
  1. **Default Binding**: In standalone invocation, `this` refers to global object or `undefined` in strict mode.
  2. **Implicit Binding**: When invoked as an object method (`obj.fn()`), `this` points to the owning object.
  3. **Explicit Binding**: Using `.call()`, `.apply()`, or `.bind()` to explicitly specify the context.
  4. **`new` Binding**: When called with `new`, a new object is created and bound to `this`.
  5. **Lexical Binding (Arrow Functions)**: Arrow functions do not define their own `this`; they resolve `this` lexically from the surrounding execution context.

## Running the Code
```bash
node 03-functions-and-this/index.js
```
