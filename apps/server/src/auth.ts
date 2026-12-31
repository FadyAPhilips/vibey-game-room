import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import type { Config } from './config.ts';
import type { Database } from './db/index.ts';
import * as schema from './db/schema.ts';
import { limitEach } from './http.ts';
import { alreadyJoinedMail, type Mail, resetMail, verifyMail } from './mail.ts';
import { SHORTEST_PASSWORD, weakness } from './passwords.ts';

const HOUR = 60 * 60;

export function createAuth(config: Config, db: Database) {
  const { sendMail, discord } = config;
  const limitMail = limitEach(5, HOUR * 1000, 'Too many emails to one address.');

  /** Nobody waits for it, because the delay would show whether an address has an account. */
  async function send(mail: Mail) {
    Promise.try(() => {
      limitMail(mail.to);
      return sendMail?.(mail);
    }).catch((error) => console.error('Could not send an email.', error.message));
  }

  return betterAuth({
    baseURL: config.appUrl,
    basePath: '/api/auth',
    secret: config.authSecret,
    trustedOrigins: [config.appUrl],
    // Names and pictures are changed through our own routes, which check them.
    disabledPaths: ['/update-user'],
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: SHORTEST_PASSWORD,
      // Without a way to send emails, nobody could get in.
      requireEmailVerification: sendMail !== undefined,
      onExistingUserSignUp: ({ user }) => send(alreadyJoinedMail(user.email, config.appUrl)),
      sendResetPassword: sendMail && (({ user, url }) => send(resetMail(user.email, url))),
      resetPasswordTokenExpiresIn: HOUR,
      revokeSessionsOnPasswordReset: true,
      // The link was sent to their address, so this proves it is theirs.
      onPasswordReset: async ({ user }) => {
        await db
          .update(schema.user)
          .set({ emailVerified: true })
          .where(eq(schema.user.id, user.id));
      },
    },
    emailVerification: {
      sendVerificationEmail: sendMail && (({ user, url }) => send(verifyMail(user.email, url))),
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: HOUR,
    },
    hooks: {
      before: createAuthMiddleware(async ({ path, body }) => {
        const password = path === '/sign-up/email' ? body?.password : body?.newPassword;
        const isNew = ['/sign-up/email', '/reset-password', '/change-password'].includes(path);
        if (!isNew || typeof password !== 'string') return;
        const about = path === '/sign-up/email' ? body : {};
        const message = await weakness(
          password,
          { name: String(about.name ?? ''), email: String(about.email ?? '') },
          config.isLeaked,
        );
        if (message) throw new APIError('BAD_REQUEST', { message, code: 'WEAK_PASSWORD' });
      }),
    },
    // Someone who has a password account with the same email gets into that account, but only if both
    // we and Discord have verified the address. See docs/decisions/0014-verified-emails.md.
    socialProviders: discord
      ? {
          discord: {
            ...discord,
            // Without a verified email, it is as if there were none, which is refused.
            mapProfileToUser: (profile) => (profile.verified ? {} : { email: undefined }),
          },
        }
      : {},
    // Kept in memory, which is enough for one server.
    rateLimit: {
      enabled: config.addressHeader !== undefined,
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        // People in one home share an address.
        '/sign-up/email': { window: HOUR, max: 10 },
        '/send-verification-email': { window: 60, max: 3 },
        '/request-password-reset': { window: 60, max: 3 },
      },
    },
    advanced: {
      ipAddress: config.addressHeader ? { ipAddressHeaders: [config.addressHeader] } : {},
    },
    telemetry: { enabled: false },
  });
}
