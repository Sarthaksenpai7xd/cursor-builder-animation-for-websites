/**
 * Logger utility demonstrating default export & named constants
 */
export const LOG_LEVELS = {
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR'
};

export default function createLogger(prefix = 'APP') {
  return {
    info(msg) {
      console.log(`[${prefix}][${LOG_LEVELS.INFO}] ${msg}`);
    },
    warn(msg) {
      console.warn(`[${prefix}][${LOG_LEVELS.WARN}] ${msg}`);
    },
    error(msg) {
      console.error(`[${prefix}][${LOG_LEVELS.ERROR}] ${msg}`);
    }
  };
}
