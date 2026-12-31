import { Refusal } from './http.ts';

/** Of anything that players save under a name. */
const LONGEST_NAME = 40;

export function readName(name: string, noun: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Refusal(400, `Give your ${noun} a name.`);
  if (trimmed.length > LONGEST_NAME) {
    throw new Refusal(400, `Use at most ${LONGEST_NAME} characters for the name.`);
  }
  return trimmed;
}

/** The same name, or "Lake 2" and so on if it is taken. */
export function freeName(name: string, taken: string[]) {
  let free = name;
  for (let i = 2; taken.includes(free); i++) {
    const ending = ` ${i}`;
    free = name.slice(0, LONGEST_NAME - ending.length).trimEnd() + ending;
  }
  return free;
}
