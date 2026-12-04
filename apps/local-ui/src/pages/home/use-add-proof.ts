// PROOF-ADD-OWN-b: what the Add proof action needs besides the routes: the app's proof price (the
// credits answer, the same source the Proofs page uses) and whether the rules say Proofs: Never
// (Q1). Two reads when the conversation opens; a failed read leaves the value unknown (the price
// is then left out of the words; the rule is then not "off", the server still decides).
import { useEffect, useState } from 'react';
import type { ApiClient } from '../../api/client.js';
import { CREDITS_PATH, parseCredits } from '../proofs/data.js';
import { RULES_PATH, parseRules } from '../rules/data.js';

export interface AddProofFacts {
  readonly feeUsd?: string;
  readonly proofsOff: boolean;
}

export function useAddProofFacts(api: ApiClient, enabled: boolean): AddProofFacts {
  const [facts, setFacts] = useState<AddProofFacts>({ proofsOff: false });
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    void (async () => {
      try {
        const [credits, rules] = await Promise.all([api.get(CREDITS_PATH), api.get(RULES_PATH)]);
        if (!live) return;
        const c = credits.kind === 'ok' ? parseCredits(credits.data) : undefined;
        const r = rules.kind === 'ok' ? parseRules(rules.data) : undefined;
        const fee = c !== undefined && c.kind === 'ok' ? c.price : undefined;
        setFacts({
          ...(fee === undefined ? {} : { feeUsd: fee.replace(/^\$/, '') }),
          proofsOff: r !== undefined && r.kind === 'ok' && r.rules.proofs.notarize === 'deny',
        });
      } catch {
        // Unknown stays unknown.
      }
    })();
    return () => {
      live = false;
    };
  }, [api, enabled]);
  return facts;
}
