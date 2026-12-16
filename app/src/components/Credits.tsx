import { useState } from 'react';

/** Where the words and definitions come from (their licenses ask for credit). */
export function Credits() {
  const [notices, setNotices] = useState<string | null>(null);
  const showNotices = async () => {
    try {
      const res = await fetch('/licenses.txt');
      setNotices(res.ok ? await res.text() : "Couldn't load the notices.");
    } catch {
      setNotices("Couldn't load the notices.");
    }
  };
  return (
    <details className="credits">
      <summary>Credits</summary>
      <p>
        Word list: <b>12dicts</b> by Alan Beale (public domain), filtered with SCOWL by Kevin Atkinson and the LDNOOBW
        list (CC BY 4.0).
      </p>
      <p>
        Definitions: <b>Open English WordNet</b> (CC BY 4.0), based on <b>Princeton WordNet 3.0</b>, © 2006 Princeton
        University. Shortened for the game.
      </p>
      {notices === null ? (
        <button type="button" className="link-btn" onClick={showNotices}>
          Show full license notices
        </button>
      ) : (
        <pre className="credits-notices">{notices}</pre>
      )}
    </details>
  );
}
