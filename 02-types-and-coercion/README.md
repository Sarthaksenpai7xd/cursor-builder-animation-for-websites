# Day 02: Types, Coercion & Equality Comparisons

## Key Concepts
- **JavaScript Types**:
  - 7 Primitive types: `string`, `number`, `boolean`, `null`, `undefined`, `symbol`, `bigint`.
  - 1 Reference type: `object` (includes Plain Objects, Arrays, Functions, Dates, etc.).
- **Type Coercion**:
  - Implicit conversion happens when operations involve mixed types.
  - Addition with strings converts other operands to string (`1 + "2" === "12"`).
  - Arithmetic operators (`-`, `*`, `/`) coerce strings to numbers (`"6" - 2 === 4`).
- **Equality Comparison**:
  - Loose equality (`==`): performs type coercion before comparison.
  - Strict equality (`===`): checks both type and value without coercion.
  - `Object.is()`: handles edge cases like `NaN` and `-0` vs `+0`.

## Running the Code
```bash
node 02-types-and-coercion/index.js
```
