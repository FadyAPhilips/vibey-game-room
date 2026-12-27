import { createHash } from 'node:crypto';

export type IsLeaked = (password: string) => Promise<boolean>;

/**
 * Looks a password up among those known from data leaks. Only the first 5 characters of its hash are
 * sent, which thousands of passwords share. If the service is down, players can still sign up.
 */
export const isLeakedPassword: IsLeaked = async (password) => {
  const hash = createHash('sha1').update(password).digest('hex').toUpperCase();
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'add-padding': 'true' },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`Status ${res.status}`);
    // Lines look like "REST-OF-HASH:TIMES-SEEN". Made-up ones, for padding, were seen 0 times.
    return (await res.text())
      .split(/\r?\n/)
      .some((line) => line.startsWith(`${hash.slice(5)}:`) && !line.endsWith(':0'));
  } catch (error) {
    console.error('Could not check for leaked passwords', error);
    return false;
  }
};

export const SHORTEST_PASSWORD = 10;

/** Why a new password is too weak, if it is. */
export async function weakness(
  password: string,
  { name = '', email = '' }: { name?: string; email?: string },
  isLeaked: IsLeaked,
) {
  if (password.length < SHORTEST_PASSWORD) {
    return `Use at least ${SHORTEST_PASSWORD} characters for your password.`;
  }
  const lower = password.toLowerCase();
  const personal = [name, email.split('@')[0] ?? ''].map((part) => part.trim().toLowerCase());
  // Very short names turn up inside ordinary words.
  if (personal.some((part) => part.length >= 4 && lower.includes(part))) {
    return "Don't use your name or email in your password.";
  }
  if (await isLeaked(password)) {
    return 'That password is in a list of leaked passwords, so it is easy to guess. Choose another.';
  }
}
