# Day 04: Objects, Prototypes & Inheritance

## Key Concepts
- **Object Manipulation**: Computed property keys, Property descriptors, `Object.freeze`, `Object.seal`.
- **Prototypal Inheritance**:
  - Every JavaScript object has an internal `[[Prototype]]` reference accessed via `Object.getPrototypeOf()`.
  - Prototype chain traversal: if a property is not found on an object, JavaScript walks up its prototype chain until reaching `null`.
- **ES6 Classes**:
  - Syntactic sugar over prototypal inheritance.
  - `class`, `constructor`, `super`, `static` methods, and `#privateField` syntax.
- **Deep Cloning vs Shallow Copying**:
  - Shallow copy: `Object.assign`, spread operator `{ ...obj }`.
  - Deep clone: `structuredClone()` or recursive cloning.

## Running the Code
```bash
node 04-objects-and-prototypes/index.js
```
