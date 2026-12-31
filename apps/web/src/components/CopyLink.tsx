import { useState } from 'react';

/** A link to select or copy. */
export function CopyLink({ label, link }: { label: string; link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <input readOnly aria-label={label} value={link} onFocus={(e) => e.target.select()} />
      <button
        type="button"
        onClick={() =>
          navigator.clipboard.writeText(link).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          })
        }
      >
        <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
      </button>
    </>
  );
}
