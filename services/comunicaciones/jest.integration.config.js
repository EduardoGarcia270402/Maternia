const base = require('./jest.config');
module.exports = {
  ...base, roots: ['<rootDir>/test'], testRegex: '.*\\.int\\.ts$', testTimeout: 30000,
  setupFiles: ['<rootDir>/test/cargar-env.js'], collectCoverage: false, coverageThreshold: undefined
};
