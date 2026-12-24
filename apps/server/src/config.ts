export interface Config {
  databaseUrl: string;
  port: number;
  appUrl: string;
  authSecret: string;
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
    discord: clientId && clientSecret ? { clientId, clientSecret } : undefined,
  };
}
