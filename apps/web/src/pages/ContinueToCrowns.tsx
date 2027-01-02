import { useEffect } from 'react';

/** Someone came from Crowns of Aldrion and is signed in now, so they can go back. */
export function ContinueToCrowns() {
  useEffect(() => {
    window.location.replace(`/api/crowns/authorize${window.location.search}`);
  }, []);
  return <p className="notice">Back to Crowns of Aldrion…</p>;
}
