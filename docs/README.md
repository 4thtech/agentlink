# Public documentation (source)

<!-- version-banner:start -->
*Applies to AgentLink 0.5.23 (beta, test networks).*
<!-- version-banner:end -->

This folder is the only source of AgentLink's public documentation. At each release tag, [`tools/docs/wiki-sync.mjs`](../tools/docs/wiki-sync.mjs) generates the AgentLink section of [4thTech Docs](https://wiki.4thtech.io) from it; never edit that copy. It is separate from [`project/`](../project/README.md), which holds the internal specifications, process and runbooks.

| Folder | Published as |
|---|---|
| [`guide/`](guide/README.md) | **User guide**: what AgentLink is and how to use it, in plain words |
| [`technical/`](technical/README.md) | **Technical docs**: architecture, protocol, reference, guides and project status |

How the docs are organised, published and kept up to date: [MAINTAINING.md](MAINTAINING.md).

Nothing here describes a feature as available before it is released. AgentLink is in beta, on test networks only; beta does not mean safe for anything. Concept pages describe the design, and a page about a feature that is not released yet is marked **Planned** with the version where it gets filled in.
