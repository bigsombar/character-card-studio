# Lorebook entry reference

**Every field on a lorebook entry, what it changes, and when to touch it.** This is the lookup page; the workflow lives in [Lorebook editor](/docs/lorebook-editor).

## Entry fields

| UI label | CCv3 key | Type | Notes |
|---|---|---|---|
| **Entry name** | `name` / `comment` | string | Human label. The editor keeps both in sync; conflicts are reported by **Sync labels**. |
| **Entry ID** | `id` | string or number | Stable identifier. IDs are renumbered positionally after insert, delete or reorder. |
| **Entry text** | `content` | string | The block injected into the prompt. Write it self-contained. |
| **Primary keys** | `keys[]` | string[] | Trigger words. In regex mode these are **Patterns**. |
| **Also requires one of** | `secondary_keys[]` | string[] | Extra keys used when **Require a secondary key** is on. |
| **Require a secondary key** | `selective` | boolean | `true` = secondary keys matter; `false` = ignored. |
| **Case sensitive** | `case_sensitive` | boolean | Tri-state: default, on, off. |
| **Enabled** | `enabled` | boolean | Disabled entries stay in the book but never activate. |
| **Insertion order** | `insertion_order` | number | Sort position among activated entries. In CCv3, lower numbers are inserted earlier. |
| **Priority** | `priority` | number | Tie-breaker when the token budget is tight. Exact trimming is frontend-defined. |
| **Insertion point** | `position` | enum | `before_char`, `after_char`, or omitted for the frontend default. |
| **Always active** | `constant` | boolean | Entry ignores keys and is always inserted (subject to frontend rules). |
| **Regex keys** | `use_regex` | boolean | Keys are treated as regular expressions instead of literal text. |
| **Entry extensions** | `extensions` | object | Free-form per-entry data. Preserved verbatim on round-trip. |

## Activation modes

The rail offers three presets and one automatic custom state:

| Mode | JSON result | Use when |
|---|---|---|
| **Keywords** | `constant: false`, `use_regex: false` | Normal trigger words |
| **Always** | `constant: true`, `use_regex: false` | Rules, style guides, permanent facts |
| **Regex** | `constant: false`, `use_regex: true` | Patterns that literal keys cannot express |
| **Custom** | Appears when both `constant` and `use_regex` are true | Rare; raw switches are shown |

## Keys: how to type them

In **Keywords** mode, paste or type keys separated by a comma, semicolon or newline. Each key becomes a chip.

In **Regex** mode, keys are separated by newlines only. Invalid patterns turn red and the editor reports how many keys are not valid regular expressions.

- Keys are matched as text, not as whole words, unless the frontend decides otherwise.
- Duplicate keys across entries are allowed but produce a collision warning.
- Secondary keys sit directly under primary keys; turn on **Require a secondary key** to make them count.

> **Note**
>
> CCv3 specifies that secondary keys are ignored when `use_regex` is true. The editor stores both; the frontend applies the rule.

## Ordering, position and depth

**Insertion order** and **priority** answer different questions:

- **Order** decides where an activated entry lands relative to other entries.
- **Priority** decides which entries survive when the book's token budget is exhausted.

CCv3 defines `insertion_order` as ascending (lower = earlier). Some frontends invert the feeling of the number, so test the result rather than trusting the label alone.

**Insertion point** offers:

| UI option | `position` | Effect |
|---|---|---|
| Before the character description | `before_char` | Entry appears before the description block |
| After the character description | `after_char` | Entry appears after the description block |
| At the default position | *(omitted)* | The frontend chooses |

**Scan depth** is the number of recent messages searched for keys. The rail offers `2`, `4`, `6`, `8`, `12` and a custom value; changing it here updates the **book-wide** `scan_depth`, the same setting found in [Book settings](/docs/lorebook-book-settings).

> **Tip**
>
> “Why does my entry never fire?” is usually scan depth, a disabled entry, an exhausted token budget, or keys that never appear in the chat. Check those four before rewriting the content.

## Cost and collisions

The rail shows an approximate cost (`characters ÷ 4`) and the book's budget. Two warnings are worth heeding:

- **“A primary key is also used by N other entries.”** Overlapping keys make it hard to predict which entry wins.
- **Budget pressure.** If the whole book exceeds its token budget, low-priority entries may be dropped.

## Extensions and decorators

**Entry extensions (JSON)** holds frontend- or author-specific data. The editor preserves unknown keys exactly; it never drops them on export.

V3 **decorators** (`@@depth`, `@@position`, `@@is_greeting`, `@@additional_keys`, `@@exclude_keys`, …) are written as lines at the top of the entry text. The editor preserves and validates them but **does not execute** them — the frontend interprets decorators.

## Four recipes

| Goal | Mode | Setup |
|---|---|---|
| A place that appears when mentioned | Keywords | Keys: `break room`, `kitchen`, `coffee` · Position: after description |
| A rule that must always apply | Always | `constant: true` · Low priority if the budget is tight |
| Match variations of a name | Regex | Pattern: `Nora(?:'s)?\\s+desk` · one pattern per line |
| Trigger only with a second topic | Keywords | Primary: `promotion` · Secondary: `boss`, `review` · Require secondary: on |

## Related

[Lorebook editor](/docs/lorebook-editor) · [Book settings](/docs/lorebook-book-settings) · [CCv3 fields reference](/docs/ccv3-fields-reference) · [Troubleshooting](/docs/faq-and-troubleshooting)
