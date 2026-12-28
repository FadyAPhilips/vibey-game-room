/** Tracks who has each room open right now. Kept in memory, so it assumes a single server. */
export class Presence {
  #rooms = new Map<string, Map<string, number>>();

  /** One player may have the same room open in several tabs, so connections are counted. */
  add(code: string, userId: string) {
    const users = this.#rooms.get(code) ?? new Map<string, number>();
    users.set(userId, (users.get(userId) ?? 0) + 1);
    this.#rooms.set(code, users);
  }

  remove(code: string, userId: string) {
    const users = this.#rooms.get(code);
    if (!users) return;
    const left = (users.get(userId) ?? 0) - 1;
    if (left > 0) users.set(userId, left);
    else users.delete(userId);
    if (users.size === 0) this.#rooms.delete(code);
  }

  isOnline(code: string, userId: string) {
    return this.#rooms.get(code)?.has(userId) ?? false;
  }

  usersIn(code: string) {
    return [...(this.#rooms.get(code)?.keys() ?? [])];
  }

  roomsOf(userId: string) {
    return this.activeRooms().filter((code) => this.isOnline(code, userId));
  }

  activeRooms() {
    return [...this.#rooms.keys()];
  }
}
