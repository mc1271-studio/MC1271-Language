# QA — Web Preview 1

## Provenance
Adapted the publicly released native 0.8.0 grammar and SDK contract from the exact existing project. Native comparator executed actual signed 0.8.0 CLI from the final candidate's payload.

## Engine
31 positive fixtures matched the exact desktop native CLI output; 27 independent negative checks passed. Positive coverage includes the 1–100 sum, nested comments, conditions/short-circuiting, loops, recovery, const, functions and null return, immutable collections, JSON, banker's rounding, text, calc/color, real geometry/UI state, game state, original native example files, and prototype-safe maps. Negative coverage includes validation of unknown/arity/import calls, const assignment, fatal assertions, step budget, recursion, source/output/nesting limits, blocked network and shell even in unreachable branches, no eval, no constructor escape, blocked local imports, duplicate JSON keys, prototype map misses, unsafe UI URLs and scene triangle budget.

## Real browser
19 browser UI checks passed in a new isolated Chromium headless profile while using the exact production CSP from csp.txt. Default sample ran to output Sum: 5050; literal HTML injection output remained plain text, no DOM image/XSS; shell denied and loop budget enforced; Stop terminated worker; syntax check passed; share fragment roundtrip verified after reload without autorun; UTF-8 file import/export byte equality; sample 3D game rendered colored pixels (red 1264, green 1108, magenta 850 sampled), W keyboard movement changed actual canvas output; UI preview displayed literal script-looking text; 390px mobile viewport had no horizontal document overflow; no external network requests and zero JavaScript exceptions observed. Page requested only itself twice (including reload) plus in-memory Blob worker scripts. Screenshots captured from the browser during the tests. No mobile physical hardware test.

## Limits
Native comparison only for validated fixtures: desktop compatibility is not complete. No actual desktop WASM runtime, no third-party languages or native builds, no host modules, no full z-buffer game engine, no direct third-party worker/server integrations. Browser Worker isolation is not a full OS VM. Production deployment is not part of these tests; the exact artifact can be served by the existing website route.
