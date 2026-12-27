export interface Config {
  databaseUrl: string;
  port: number;
  appUrl: string;
  authSecret: string;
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
  const clientId = env.DISCORD_CLIENT_ID;
  const clientSecret = env.DISCORD_CLIENT_SECRET;
  return {
    databaseUrl: required('DATABASE_URL'),
    port: Number(env.PORT ?? 3001),
    appUrl: required('APP_URL'),
    authSecret: required('AUTH_SECRET'),
    webFolder: env.WEB_FOLDER || undefined,
    addressHeader: env.ADDRESS_HEADER || undefined,
    discord: clientId && clientSecret ? { clientId, clientSecret } : undefined,
  };
}
