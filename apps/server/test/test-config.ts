import type { Config } from '../src/config.ts';

export const TEST_DATABASE_URL = 'postgres://gameroom:gameroom@localhost:5433/gameroom_test';

export const testConfig: Config = {
  databaseUrl: TEST_DATABASE_URL,
  port: 0,
  appUrl: 'http://localhost:5173',
  authSecret: 'only-used-by-automated-tests-0123456789',
  isLeaked: async (password) => password === 'password123456',
};
