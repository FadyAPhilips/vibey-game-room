/** Shows or hides the log, and says how many messages arrived while it was hidden. */
export function LogButton({
  isShown,
  unread,
  onClick,
}: {
  isShown: boolean;
  unread: number;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-pressed={isShown} onClick={onClick}>
      Log
      {unread > 0 && (
        <span className="badge" title={unread === 1 ? '1 new message' : `${unread} new messages`}>
          {unread}
        </span>
      )}
    </button>
  );
}
