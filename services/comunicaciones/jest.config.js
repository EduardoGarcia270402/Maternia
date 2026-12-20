module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testRegex: '.*\\.spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { isolatedModules: true, tsconfig: { experimentalDecorators: true, emitDecoratorMetadata: true, esModuleInterop: true } }] },
  moduleNameMapper: {
    '^@maternia/shared/nest$': '<rootDir>/../../packages/shared/src/nest/index.ts',
    '^@maternia/shared$': '<rootDir>/../../packages/shared/src/index.ts'
  },
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.spec.ts', '!src/main.ts', '!src/**/*.module.ts', '!src/**/*.controller.ts', '!src/**/dto.ts', '!src/prisma/**', '!src/testing/**', '!src/**/mail.service.ts'],
  setupFiles: ['<rootDir>/jest.setup.js'],
  coverageDirectory: 'coverage',
  coverageReporters: ['text-summary', 'lcov'],
  coverageThreshold: { global: { statements: 80, branches: 70, functions: 80, lines: 80 } }
};
