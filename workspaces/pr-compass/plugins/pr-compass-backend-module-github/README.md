# PR Compass backend module for GitHub

This is an extension module to the `backstage-plugin-pr-compass-backend` plugin. It registers the GitHub pull request provider, so PR Compass can gather the open pull requests that request the signed-in user's review on the configured GitHub hosts.

## Prerequisites

1. The PR Compass backend plugin must be installed. Follow the [PR Compass backend plugin README](../pr-compass-backend/README.md) for setup instructions.
2. A GitHub integration must be configured in `app-config.yaml`. The module uses Backstage's standard GitHub integration configuration; see the [docs](https://backstage.io/docs/integrations/github/locations/#configuration) for all options.

```yaml
integrations:
  github:
    - host: github.com
```

The integration supplies the host and API location only. All pull request requests run with the user's token from the `x-scm-tokens` header; the module never uses the integration token, a GitHub App token, or any other shared credentials, and it does not store tokens.

## Installation

```bash
# From your root directory
yarn workspace backend add @red-hat-developer-hub/backstage-plugin-pr-compass-backend-module-github
```

```ts
// packages/backend/src/index.ts
import { createBackend } from '@backstage/backend-defaults';

const backend = createBackend();

// PR Compass backend plugin
backend.add(
  import('@red-hat-developer-hub/backstage-plugin-pr-compass-backend'),
);

// Install the GitHub module
/* highlight-add-next-line */
backend.add(
  import(
    '@red-hat-developer-hub/backstage-plugin-pr-compass-backend-module-github'
  ),
);

backend.start();
```

## How it works

- **Gathered pull requests** — the module runs two GitHub searches, most recently updated first: the open pull requests that directly request the signed-in user's review (`user-review-requested:<login>`), then the open, approved pull requests they have reviewed (`reviewed-by:<login> review:approved`) — the pull requests that may be waiting on a merge. Pull requests in repositories that are accessible to the user but not registered in the catalog are included. Review requests take priority for the gather cap and both searches are deduplicated. GitHub team review requests and pull requests from owned repositories are not gathered yet.
- **Single-pass GraphQL** — each search page fetches every field needed for badge classification together with the pull request (draft state, merge state, review decision, check rollup, and the viewer's latest review), so listing never issues per-pull-request requests.
- **Bounded requests** — the module requests at most 50 pull requests per search request and at most 20 search requests per list call, shared across both searches, and stops as soon as the gather cap from `prCompass.maxPullRequests` is reached. When matching pull requests were left out, the source is reported as truncated.
- **Single pull request** — `GET /pull-request` fetches the pull request by its ID with the caller's token, with its description, aggregated CI status, and the most recent comments.

Errors are reported per source with a safe code: `UNAUTHORIZED` for expired or rejected credentials, `RATE_LIMITED` for throttling, `NOT_FOUND` and `FORBIDDEN` for inaccessible pull requests, and `FETCH_FAILED` for anything else. Credentials never appear in logs.

## Badges

The module classifies each pull request relative to the signed-in user. See the [PR Compass backend plugin README](../pr-compass-backend/README.md#badges) for the badge API.

| Badge         | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NeedsReview` | The user still owes a review on the current head: the pull request directly requests their review and their latest review is neither an approval nor a change request on the current head. A review of an older head does not count, so an approval or change request left on an outdated head — for example after the author pushed fixes and re-requested review — still means the user owes a review. A draft is never `NeedsReview`. |
| `MergeReady`  | The user does not owe a review, the pull request is not a draft, GitHub reports it mergeable, and required reviews and checks are satisfied. This does not mean the GitHub auto-merge switch is on.                                                                                                                                                                                                                                      |
| `InProgress`  | Everything else, including drafts and pull requests where the user's change request on the current head still stands.                                                                                                                                                                                                                                                                                                                    |

## Development

Local module harness and test commands are in [DEVELOPING.md](./DEVELOPING.md).
