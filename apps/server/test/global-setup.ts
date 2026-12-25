import { recreateDatabase } from './recreate-database.ts';
import { TEST_DATABASE_URL } from './test-config.ts';

export default () => recreateDatabase(TEST_DATABASE_URL);
