# Security policy

Character Card Studio is a client-side, local-first app. Cards and media never leave the
browser, and there is no backend or account system.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting:
<https://github.com/bigsombar/character-card-studio/security/advisories/new>

Do not open a public issue for a security problem before a fix is available. Include the affected
version, a minimal reproduction (a card, CHARX or PNG file when relevant) and the impact you
observed.

## Scope

In scope:

- the editor at <https://character-card-studio.cc> and the DEV playground at
  <https://bigsombar.github.io/character-card-studio/>;
- the import/export pipeline (CHARX, PNG `ccv3`/`chara`, JSON), asset handling and `embeded://` URIs;
- the build and deployment workflow in `.github/workflows/`.

Out of scope:

- vulnerabilities in third-party services (Cloudflare, GitHub) themselves;
- social engineering, and copies of the app hosted under other domains or forks;
- reports that require a compromised browser, extension or local machine.

## Supported versions

The latest GitHub release is supported. Fixes ship as patch releases for the current minor line.

## Disclosure

We aim to acknowledge a report within 7 days and to ship a fix or mitigation as soon as practical.
Credit is given in the release notes unless you ask to stay anonymous.
