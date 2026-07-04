# Day 14: ES Modules & Dynamic Imports

## Key Concepts
- **ES Modules (ESM)**:
  - The official ECMAScript standard for JavaScript code modularity.
  - Enabled in Node via `"type": "module"` in `package.json` or `.mjs` extension.
- **Exporting and Importing**:
  - **Named Exports**: `export const add = ...` -> `import { add } from './math.js'`.
  - **Default Exports**: `export default logger` -> `import logger from './logger.js'`.
  - **Namespace Imports**: `import * as MathOps from './math.js'`.
  - **Dynamic Imports**: `import('./module.js')` for conditional or on-demand lazy loading.

## Running the Code
```bash
node 14-es-modules/index.js
```
