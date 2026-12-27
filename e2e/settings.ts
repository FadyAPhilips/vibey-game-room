import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const DATABASE_URL = 'postgres://gameroom:gameroom@localhost:5433/gameroom_e2e';
/** Different from the development port, so both can run at once. */
/** The latest email to each address, in place of sending it. */
export const MAIL_FOLDER = join(tmpdir(), 'vibey-e2e-mail');
export const PORT = 5183;
export const APP_URL = `http://localhost:${PORT}`;
