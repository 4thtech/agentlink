// What the Get started pick and the connect step share: an AI app's mark and what the look for apps
// found. The pick itself is the wizard's PickStep (pages/start/wizard.tsx).
import type { ReactElement } from 'react';
import type { DetectedApp } from './apps-api.js';
import './first-run.css';

/** The app's first letter on a sunken square. Generic, no logos; the name always sits next to it. */
export function AppMark({ name }: { readonly name: string }): ReactElement {
  return (
    <span className="fr-mark al-text-caption" aria-hidden="true">
      {[...name][0]?.toUpperCase() ?? ''}
    </span>
  );
}

/** What the app look found: still looking, the apps, or no answer (a plain line, Continue stays). */
export type PickList =
  | { readonly k: 'loading' }
  | { readonly k: 'ok'; readonly apps: readonly DetectedApp[] }
  | { readonly k: 'unavailable' };
