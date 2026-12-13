# Robots Policy Diff

Compare two robots.txt policies before a deployment. Paste the current and proposed files, choose a crawler token, and enter one URL or path per line. The report flags newly blocked and newly allowed URLs and shows the rule and line behind each decision.

## Try the example

Open the [live workbench](https://lmohammedzeeshan.github.io/robots-policy-diff/) and inspect the four example results. The proposed policy blocks product listings while preserving a sale page exception. It also opens the documentation and continues to block staging.

| URL | Expected change |
| --- | --- |
| `/catalog/widgets/` | Newly blocked |
| `/catalog/sale/` | Still allowed |
| `/manuals/get-started/` | Newly allowed |
| `/staging/draft/` | Still blocked |

## Run locally

Serve this folder over HTTP with any static file server. With Python 3, run `python -m http.server 8000` and open [localhost on port 8000](http://localhost:8000/). Run the matcher tests with `npm test` on Node.js 20 or later. The app and tests use built-in APIs.

## Matching behavior

The tool evaluates one site's policy at a time, using the path and query from each URL. It compares crawler tokens case-insensitively, combines repeated named groups, and falls back to `User-agent: *` when needed. It supports `*` for wildcards, `$` for end-of-URL rules, percent encoding, and the more permissive rule when two matches have equal specificity. Input stays in the browser. Use [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html) and [Google's robots.txt interpretation](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec) for the underlying rules.

The preview models the pasted policy for the chosen token. Live crawling can also depend on crawler-specific behavior, the HTTP response for robots.txt, and caching. Crawl decisions do not determine whether a URL appears in search results.

MIT licensed. Report a mismatch through [GitHub Issues](https://github.com/LMohammedZeeshan/robots-policy-diff/issues) with a minimal policy, crawler token, and example URL.
