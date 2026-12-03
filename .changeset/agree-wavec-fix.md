---
'@4thtech-io/agentlink': patch
---

Wave C audit fixes: Check proof now says the proof is recorded and unchanged (the content and sender aren't part of this check) instead of "Couldn't check right now". The proof network setting shows an older stored choice as "Custom" and lets you reset it to Automatic. An ask you approved whose sending failed is discarded when you close the sheet or press Discard, so it can't be used later. A proof fee held for a record that can never land is released once its deadline passes.
