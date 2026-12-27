import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Config } from './config.ts';
import type { Database } from './db/index.ts';
import * as schema from './db/schema.ts';

export function createAuth(config: Config, db: Database) {
  return betterAuth({
    baseURL: config.appUrl,
    basePath: '/api/auth',
    secret: config.authSecret,
    trustedOrigins: [config.appUrl],
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    emailAndPassword: { enabled: true },
    socialProviders: config.discord ? { discord: config.discord } : {},
    account: {
      // Emails are not verified yet, so a matching address does not prove it is the same person.
      // See docs/decisions/0004-accounts.md.
      accountLinking: { disableImplicitLinking: true },
    },
    // Kept in memory, which is enough for one server.
    rateLimit: {
      enabled: config.addressHeader !== undefined,
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        // People in one home share an address.
        '/sign-up/email': { window: 60 * 60, max: 10 },
      },
    },
    advanced: {
      ipAddress: config.addressHeader ? { ipAddressHeaders: [config.addressHeader] } : {},
    },
    telemetry: { enabled: false },
  });
}
