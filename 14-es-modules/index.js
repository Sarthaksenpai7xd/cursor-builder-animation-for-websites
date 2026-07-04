/**
 * Day 14: ES Modules and Dynamic Imports
 */
import createLogger, { LOG_LEVELS } from './logger.js';
import * as MathUtils from './math.js';
import { add, PI } from './math.js';

console.log('====================================================');
console.log(' Day 14: ES Modules & Dynamic Imports');
console.log('====================================================\n');

const logger = createLogger('ESM');

logger.info('Named export add(10, 20) = ' + add(10, 20));
logger.info('Exported constant PI = ' + PI);
logger.info('Namespace import multiply(4, 5) = ' + MathUtils.multiply(4, 5));

// Dynamic Import demonstration
async function testDynamicImport() {
  logger.info('\n--- Dynamic Import (Lazy Loading) ---');
  const mathMod = await import('./math.js');
  console.log('Dynamically loaded subtract(100, 30):', mathMod.subtract(100, 30));
  console.log('\n Day 14 completed successfully!\n');
}

testDynamicImport();
