# Surface defect classes — detection notes and platform manifestations

The taxonomy table, the severity discipline, the growth rule, and the decidability boundary are in [../_surface-defects.md](../_surface-defects.md). This file carries each class's detection question, severity anchor, notes, and platform manifestations. Record the class id on every finding a class produces.

### `dead-affordance`
**Question:** is there an interactive control whose handler does nothing?
**Anchor:** `medium` on a shipped screen; `high` if it advertises a capability the product does not have or a constraint forbids.

| Platform | Manifestation |
|---|---|
| android / ios | `onClick = {}`, a no-op `IBAction`, a disabled-looking control that is actually live |
| web | `<button>` with no listener, an `href="#"` that never routes |
| cli | a flag that parses and changes nothing; a documented subcommand that returns 0 and no-ops |
| service | a documented request parameter the handler never reads |
| desktop | a menu item wired to an empty handler |

### `error-surface-leak`
**Question:** is any upstream or internal error rendered as user-facing content?
**Anchor:** `high` when internal detail (endpoint paths, hostnames, stack frames, credentials) is disclosed; `medium` when it is merely unhandled.

| Platform | Manifestation |
|---|---|
| android / ios / web | an upstream HTML error page rendered as body copy; a stack trace in the DOM |
| cli | a language traceback on stdout where a message belonged |
| service | an internal path or driver error echoed in the response body |
| notebook | a raw exception left as the cell's presented output |

### `ambiguous-copy`
**Question:** can a reader act wrongly on this surface's visible text: one concept under two names, a reference with two possible referents, or an instruction readable two ways?
**Anchor:** `medium`; `high` when the ambiguity sits on a destructive or irreversible control, or when a charter constraint names the wording.

The check: copy is ambiguous when a reader can take it two ways: one word for two things, two words for one thing, or a pronoun with two possible referents. Quote the copy on every finding. This class records what an observer catches on the live surface; the `ux-copy` section of the `docs` review rubric checks the same terminology in text at rest.

> Provenance: this row was seeded by a PO directive, not by a real run, a deliberate exception to the growth rule. If sweeps consistently fail to produce it, strike the row.

| Platform | Manifestation |
|---|---|
| android / ios / web | a dialog whose confirm/cancel labels do not answer the question asked; the same feature named differently on two screens |
| cli | `--force` help text that does not say what is forced; an error naming a flag that the usage text calls something else |
| service | an error body whose remedy refers to "the token" when the request carried two |
| desktop | a menu item and its confirmation dialog using different names for the same action |

### `terminal-wait`
**Question:** can this loading state be entered and never left?
**Anchor:** `medium`; `high` when the state has no escape affordance (no back, no retry, no cancel).

A loading branch with no timeout, no error transition, and no fall-through to an empty or unavailable state. Look for the *absence* of the third branch, not for slowness.

| Platform | Manifestation |
|---|---|
| android / ios / web | a `Loading` state with no timeout and no path to `Empty`/`Error` |
| cli | a progress indicator on a call with no deadline |
| service | a request with no timeout on its own downstream call |

### `fabricated-value`
**Question:** is any displayed statistic derived from a constant, a placeholder, or an assumption rather than from data?
**Anchor:** `medium`; `high` when it is presented as a headline figure or when a charter constraint asserts real data.

The tell is a rendered number that survives when the underlying field is empty. Trace every prominent figure back to its source before accepting it.

| Platform | Manifestation |
|---|---|
| any UI | a count or duration computed as `n × <constant>`; a hardcoded ETA; a stubbed rating |
| cli | a reported total that is a default, not a measurement |
| service | a synthesized response field with no backing store |

### `dependency-collapse`
**Question:** does one unavailable source take down surface that does not depend on it?
**Anchor:** `high`: blast radius beyond the failing dependency is the defect, independent of why it failed.

Usually found by perturbation (the adapter's `runtime-adapters/<key>.md` → `Perturb`), not by watching a healthy system. The severity case is unrelated local state dying with a remote read.

| Platform | Manifestation |
|---|---|
| android / ios | a `combine(...)` over a flow that closes on error, collapsing whole-screen state |
| web | an error boundary swallowing a subtree; one failed fetch blanking a page |
| cli | aborting the command because an *optional* config source was unreadable |
| service | one degraded dependency turning every route 500 |

### `branch-gap`
**Question:** is a guarantee present only in the happy branch?
**Anchor:** `high` when the guarantee is asserted by a charter constraint, a safety/ToS property, or a security control; else `medium`.

For each state a surface can occupy (loading, empty, error, unavailable, offline, unauthorized), ask whether the promise still holds there.

| Platform | Manifestation |
|---|---|
| android / ios / web | a required element passed only into the success branch |
| cli | `--json` emitting valid JSON on success and bare prose on failure |
| service | a security or cache header set only on `200` |

### `boundary-overflow`
**Question:** does layout or output exceed the real target dimension?
**Anchor:** `low`; `medium` when it makes a control unreachable or truncates meaning.

Drive at the dimension the artifact actually meets, not the one the mock used.

| Platform | Manifestation |
|---|---|
| android / ios | a control row clipped at the device's real width; text ellipsized past legibility |
| web | overflow at the narrowest supported viewport |
| cli | help or table output wider than 80 columns |
| service | a payload past a documented size cap |

### `locale-break`
**Question:** does the surface break in another locale: text that is not translated, a layout that a longer or right-to-left text breaks, or a date, number or currency in the wrong format?
**Anchor:** `low`; `medium` when a control is unreachable or a value reads wrong; `high` on a price, a date of a deadline or a legal text.

Drive it with the pseudo-locale step of the adapter's `Perturb`. A pseudo locale makes each string longer and marks it, so a string that stays plain was never translated. Quote the string on every finding.

> Provenance: this row was seeded by a person's request, not by a real run, an exception to the growth rule. If sweeps never produce it, strike the row.

| Platform | Manifestation |
|---|---|
| android / ios | a hardcoded string that stays plain under `en-XA`; a row that does not mirror under `ar-XB`; a date built with a fixed pattern |
| web | a label clipped by longer text; an icon that points the wrong way in `rtl`; `toFixed(2)` where the locale wants a comma |
| cli | a message that is not in the catalog; a date printed in one fixed format |
| service | an error message that ignores `Accept-Language`; a currency sent with no code |

### `env-interference`
**Question:** could ambient state, not the artifact, have produced what I just saw?
**Anchor:** not a product finding by default. Record it to explain a withdrawn or downgraded finding; promote only if the artifact itself provokes it.

System UI stealing focus, an overlay, a browser extension, a proxy, a tty-vs-pipe difference, a stale install. **Corroboration by two tools does not defeat this**: both tools observe the same corrupted state. Only a clean-state re-observation does. See the re-observation rule in `probe.md`.
