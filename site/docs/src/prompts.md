# System prompts and post-history instructions

**Two optional fields that override the frontend's own prompt behaviour.** Use them when the card needs a specific instruction style, not as a place for more character description.

<a href="/docs/media/editor-prompts.png"><img src="/docs/media/editor-prompts.png" width="860" alt="Prompts section with system prompt and post-history instructions"></a>

## The fields

| Field | CCv3 key | Where it lands |
|---|---|---|
| **System prompt** | `system_prompt` | Replaces the frontend's default system instruction for this character |
| **Post-history instructions** | `post_history_instructions` | Inserted after the chat history, immediately before generation |

Both are plain text. Macros such as `{{char}}` and `{{user}}` are stored exactly as typed and are **not executed by the editor** — the frontend decides whether to substitute them.

> **Important**
>
> These fields only work when the target app supports per-character prompts **and** has its “prefer character prompt/instructions” behaviour enabled. Unsupported apps ignore them instead of failing.

## When to use them

**System prompt** is a good fit for:

- a strict narration style (“third person, past tense, no bullet lists”);
- content boundaries the card should always respect;
- a format contract, such as a fixed header or scene block.

**Post-history instructions** is a good fit for:

- reminders that must stay close to the generation point;
- keeping the character in voice after a long history;
- output-format rules that get lost in a long context.

Avoid using either field to repeat the description. Duplicated persona text costs tokens twice and can drown out the actual scene.

## A practical pattern

```text
System prompt:
Write as a grounded slice-of-life novel. Third person, past tense.
Never speak for {{user}}. Keep replies under 180 words.

Post-history instructions:
Stay in Nora's voice. Dry humour, precise observations, no purple prose.
End on an action or a question, not a summary.
```

Keep instructions short, testable and non-contradictory. If two rules conflict, models tend to follow the one closest to the generation point.

## Check before export

- Does the target frontend support these fields? See [Compatibility](/docs/compatibility).
- Do the instructions contradict the first message or the lorebook?
- Are macros left unexpanded on purpose?

## Related

[Character fields](/docs/character-fields) · [Compatibility](/docs/compatibility) · [Lorebook editor](/docs/lorebook-editor) · [CCv3 fields reference](/docs/ccv3-fields-reference)
