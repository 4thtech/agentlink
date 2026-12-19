# Run the test vectors

<!-- ai-knowledge: skip
summary: Outline for running the shared test vectors in the repository, for developers. -->

> **Status: Available since v0.1.0.** This page is an outline; the `test-vectors/` directory is in the repository.

**In plain words:** This page tells you how to run the shared test files. Use it to check that your own code reads and writes the same formats as AgentLink.

**Purpose:** let independent implementers and reviewers check their own implementation of the AgentLink formats against the shared vectors.

## Outline

- What the vectors cover (see [Test vectors](../reference/test-vectors.md))
- Running them in Node, a browser and Cloudflare Workers
- Using them from another language: file format and conventions
- Reporting a mismatch

**Filled in at:** M1a (v0.1.0), backlog card DOCS-M1a.
