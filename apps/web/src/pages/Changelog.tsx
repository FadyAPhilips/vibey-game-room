import { useEffect } from 'react';
import { Link } from 'react-router';
import { releases } from '../changelog.ts';

// The dates are days, so they must not shift with the reader's time zone.
const day = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });

export function Changelog() {
  // The link is at the end of the home page, and the browser would stay scrolled down.
  useEffect(() => window.scrollTo(0, 0), []);
  return (
    <>
      <Link to="/">← All games</Link>
      <h1>Changelog</h1>
      {releases.map(({ version, date, title, changes }, index) => (
        <article key={version} className="release" aria-labelledby={`v${version}`}>
          <header>
            <h2 id={`v${version}`}>
              <span className="version">{version}</span> {title}
            </h2>
            <p>
              <time dateTime={date}>{day.format(new Date(date))}</time>
              {index === 0 && ' · the version you are playing'}
            </p>
          </header>
          {changes.map(({ about, items }) => (
            <section key={about}>
              <h3>{about}</h3>
              <ul>
                {items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </article>
      ))}
    </>
  );
}
