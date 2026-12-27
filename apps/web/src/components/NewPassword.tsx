/** The server checks the rest, such as whether the password has leaked. */
export function NewPassword({ label }: { label: string }) {
  return (
    <label>
      {label}
      <input
        name="password"
        type="password"
        required
        minLength={10}
        maxLength={128}
        autoComplete="new-password"
        aria-describedby="password-hint"
      />
      <small id="password-hint">
        At least 10 characters. A few unrelated words are strong and easy to remember.
      </small>
    </label>
  );
}
