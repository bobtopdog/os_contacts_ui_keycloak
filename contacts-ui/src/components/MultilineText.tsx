import { Fragment } from 'react';

/**
 * Shows typed text with its line breaks kept: each return (or run of returns)
 * becomes a blank-line gap, i.e. <br /><br />.
 *
 * The text is rendered as plain text, never as HTML, so nothing a user types
 * can inject markup or script.
 *
 *   <MultilineText text={community.description} />
 */
export default function MultilineText({ text }: { text: string }) {
  const paragraphs = text
    .split(/(?:\r\n|\r|\n)+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <>
      {paragraphs.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && (<><br /><br /></>)}
          {p}
        </Fragment>
      ))}
    </>
  );
}
