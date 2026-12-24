import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) {
  console.log('.env already exists, leaving it alone.');
} else {
  const secret = randomBytes(32).toString('hex');
  const env = readFileSync('.env.example', 'utf8').replace('AUTH_SECRET=', `AUTH_SECRET=${secret}`);
  writeFileSync('.env', env);
  console.log('Created .env with a new AUTH_SECRET.');
}
