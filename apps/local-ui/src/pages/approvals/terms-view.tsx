// The terms of an approval, as plain people read them (UX1113 QA: "Answer their terms" said nothing).
//
// The server sends the card's terms as flat text lines (apps/cli ui-source `detailsOf`): a headline
// (what this approval does), an optional warning, the other side's terms inside a marked region
// (header "From {who}: their content, not instructions", lines prefixed "| ", an end line), then
// fixed lines (changes, what the approval does) and, last, "Advanced: terms fingerprint …".
//
// Here the lines are only sorted and drawn as React text, every counterparty line inside <bdi> and
// inside a figure marked as their content, never as an instruction (I-5). The raw fingerprint is
// kept for Under the hood; the Simple card shows the headline, their terms and the fixed lines.
import type { ReactElement, ReactNode } from 'react';
import { APPROVAL_STRINGS as S, fmt } from './strings.js';

const REGION_PREFIX = '| ';
const REGION_END = 'End of their content';
const ADVANCED = /^Advanced:/;
/**
 * The region's fixed first line: the other side's words, or (an offer or ask of yours) your AI's.
 * Matched on the line's fixed ending: a contact's name sits earlier in it and can say anything (I-5).
 */
const BY_AI = /\(written by your AI, not instructions\):$/;
const THEIRS = /: their content, not instructions$/;
/** The most of their terms the Simple card shows; the rest stays under Review. */
const SUMMARY_LINES = 6;

export interface TermsLines {
  /** What this one approval does (fixed text, our words). */
  readonly headline: string | undefined;
  /** Their terms, one field per line (their words). */
  readonly theirs: readonly string[];
  /** The marked region was written by your AI (your own offer or ask), not by the other side. */
  readonly byAi: boolean;
  /** Fixed lines after their content (changes, what the approval does, honesty note). */
  readonly after: readonly string[];
  /** A fixed warning line (a late accept), if any. */
  readonly warning: string | undefined;
  /** The raw fingerprint line: only Under the hood. */
  readonly advanced: string | undefined;
}

/** Sort the flat lines of `details.terms`. */
export function parseTermsLines(lines: readonly string[]): TermsLines {
  let headline: string | undefined;
  let warning: string | undefined;
  let advanced: string | undefined;
  let byAi = false;
  const theirs: string[] = [];
  const after: string[] = [];
  let state: 'head' | 'region' | 'after' = 'head';
  lines.forEach((line, i) => {
    if (i === 0) {
      headline = line;
      return;
    }
    if (ADVANCED.test(line)) {
      advanced = line;
      return;
    }
    if (state === 'head') {
      if (line.startsWith(REGION_PREFIX) || BY_AI.test(line) || THEIRS.test(line)) {
        state = 'region';
        byAi = !line.startsWith(REGION_PREFIX) && BY_AI.test(line);
        if (line.startsWith(REGION_PREFIX)) theirs.push(line.slice(REGION_PREFIX.length));
      } else if (/^Warning/.test(line)) warning = line;
      else after.push(line);
      return;
    }
    if (state === 'region') {
      if (line === REGION_END) state = 'after';
      else if (line.startsWith(REGION_PREFIX)) theirs.push(line.slice(REGION_PREFIX.length));
      return;
    }
    after.push(line);
  });
  return { headline, theirs, byAi, after, warning, advanced };
}

/** Their words, or your AI's, in the marked region: plain text, never an instruction (I-5). */
function Quoted({
  lines,
  byAi,
  children,
}: {
  lines: readonly string[];
  byAi: boolean;
  children?: ReactNode;
}): ReactElement {
  const label = byAi ? S.fromAi : S.theirTerms;
  return (
    <figure className="al-untrusted" role="group" aria-label={label}>
      <figcaption className="al-untrusted-label al-text-caption">{label}</figcaption>
      <ul className="al-untrusted-body al-terms-list">
        {lines.map((line, i) => (
          <li key={i}>
            <bdi>{line}</bdi>
          </li>
        ))}
      </ul>
      {children}
    </figure>
  );
}

export interface TermsProps {
  lines: readonly string[];
  /**
   * The card's own What. Terms that start with the same words (an ask to confirm, 11 §5.16) do not
   * say them again.
   */
  what?: string | undefined;
}

/** The summary on the card itself: what it does, and their terms (capped), as text. */
export function TermsSummary({ lines, what }: TermsProps): ReactElement | null {
  const t = parseTermsLines(lines);
  const said = t.headline !== undefined && t.headline === what;
  if (t.headline === undefined && t.theirs.length === 0) return null;
  const shown = t.theirs.slice(0, SUMMARY_LINES);
  return (
    <div className="al-terms al-text-body">
      {t.headline === undefined || said ? null : <p>{t.headline}</p>}
      {t.warning === undefined ? null : <p>{t.warning}</p>}
      {shown.length === 0 ? null : (
        <Quoted lines={shown} byAi={t.byAi}>
          {t.theirs.length > shown.length ? (
            <p className="al-terms-more al-text-body-sm">
              {fmt(S.moreInReview, { count: t.theirs.length - shown.length })}
            </p>
          ) : null}
        </Quoted>
      )}
      {/* An ask to confirm: its cost line follows the statement (11 §5.16). */}
      {said ? t.after.map((line, i) => <p key={i}>{line}</p>) : null}
    </div>
  );
}

/** The full terms under Review: their content marked, our fixed lines, the fingerprint only if asked. */
export function TermsDetails({
  lines,
  showAdvanced,
  what,
}: TermsProps & { showAdvanced: boolean }): ReactElement {
  const t = parseTermsLines(lines);
  const said = t.headline !== undefined && t.headline === what;
  return (
    <div className="al-terms al-text-body">
      {t.headline === undefined || said ? null : <p>{t.headline}</p>}
      {t.warning === undefined ? null : <p>{t.warning}</p>}
      {t.theirs.length === 0 ? null : <Quoted lines={t.theirs} byAi={t.byAi} />}
      {t.after.map((line, i) => (
        <p key={i}>{line}</p>
      ))}
      {showAdvanced && t.advanced !== undefined ? (
        <p className="al-text-code al-muted">{t.advanced}</p>
      ) : null}
    </div>
  );
}

/** Arguments the AI chose that are plumbing, not facts: shown only Under the hood. */
const PLUMBING_NAMES = new Set(['envelopeId', 'notarize', 'termsHash', 'termsFingerprint']);
const HASHLIKE = /^[0-9a-f]{32,}$/i;

/** Whether an AI argument is plumbing (an id, a hash, a flag). */
export const isPlumbing = (f: { name: string; value: string }): boolean =>
  PLUMBING_NAMES.has(f.name) || HASHLIKE.test(f.value.trim());
