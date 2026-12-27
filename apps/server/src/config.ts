import { printMail, type SendMail, smtpMailer } from './mail.ts';
import { type IsLeaked, isLeakedPassword } from './passwords.ts';

export interface Config {
  databaseUrl: string;
  port: number;
  appUrl: string;
  authSecret: string;
  /** Left out when no email service is set up. Emails are then not verified. */
  sendMail?: SendMail;
  isLeaked: IsLeaked;
  /** The built web app, when this server should serve it too. */
  webFolder?: string;
  /**
   * The header in which the host passes on each visitor's address. Turns on the login limits, which
   * are counted by address.
   */
  addressHeader?: string;
  discord?: { clientId: string; clientSecret: string };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const required = (name: string) => {
    const value = env[name];
    if (!value) throw new Error(`${name} is not set. Run "npm run setup" to create .env.`);
    return value;
  };
  const webFolder = env.WEB_FOLDER || undefined;
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASSWORD: password } = env;
  // Online, printed links would end up in the server's log, where they don't belong.
  let sendMail = webFolder ? undefined : printMail;
  if (host && user && password) {
    sendMail = smtpMailer({ host, user, password, from: env.EMAIL_FROM || user });
  }
  const clientId = env.DISCORD_CLIENT_ID;
  const clientSecret = env.DISCORD_CLIENT_SECRET;
  return {
    databaseUrl: required('DATABASE_URL'),
    port: Number(env.PORT ?? 3001),
    appUrl: required('APP_URL'),
    authSecret: required('AUTH_SECRET'),
    sendMail,
    isLeaked: isLeakedPassword,
    webFolder,
    addressHeader: env.ADDRESS_HEADER || undefined,
    discord: clientId && clientSecret ? { clientId, clientSecret } : undefined,
  };
}
