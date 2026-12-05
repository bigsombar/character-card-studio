# Greetings and example messages

**Give readers more than one way to start.** The Greetings section manages the first message, alternate openings, and the openings reserved for group chats.

<a href="/docs/media/editor-greetings.png"><img src="/docs/media/editor-greetings.png" width="860" alt="Greetings section with six alternate greetings"></a>

## The three kinds of opening

| Kind | CCv3 key | Appears… |
|---|---|---|
| **First message** | `first_mes` | Automatically when a new one-on-one chat starts |
| **Alternate greeting** | `alternate_greetings[]` | In the greeting swipe/list, in addition to the first message |
| **Group-only greeting** | `group_only_greetings[]` | Only when the character is used in a multi-character chat |

The first message is edited in the [Character section](/docs/character-fields); the Greetings section shows it for reference and manages everything else.

## Working with alternate greetings

- **Add greeting** appends a new empty opening.
- Each row is an accordion: the header shows `Alternate greeting #N` and the first ~48 characters.
- **Drag** the handle to change the order. The order is what readers see.
- **Promote** swaps a greeting with the current first message. The old first message becomes an alternate, so nothing is lost.
- **Remove** deletes the greeting after a confirmation. There is no undo.

> **Tip**
>
> Alternate greetings are a cheap way to add variety: they are only sent when a reader picks one, unlike the description, which is always in context.

## Group-only greetings

The **Groups** section is a separate list for openings that only make sense when several characters share a chat.

- **Add greeting** creates an entry in `group_only_greetings`.
- These greetings never appear in one-on-one chats by design.
- There is no promote action — they are not interchangeable with the first message.
- Support varies: some frontends ignore `group_only_greetings` entirely.

<a href="/docs/media/editor-groups.png"><img src="/docs/media/editor-groups.png" width="860" alt="Groups section with group-only greetings"></a>

> **Note**
>
> A card can look like it “has one greeting” in a frontend that does not read alternates or group greetings. The editor stores them all; the frontend decides what to show.

## Example messages that teach a voice

**Example messages** (`mes_example`) are sample dialogue, not a scene. The conventional format is blocks separated by `<START>`:

```text
<START>
{{user}}: Rough day?
{{char}}: The printer jammed three times before lunch. I'm calling it a personal record.
{{char}}: *She pushes the mug across the desk.* Tea. You look like you need the good kind.

<START>
{{user}}: Do you ever turn your laptop off?
{{char}}: And miss the chance to see it install updates for forty minutes? Never.
```

A few focused exchanges in the character's real voice beat a long generic conversation. Example messages are usually the first content trimmed when the context window fills.

## What frontends do with greetings

| Frontend | First message | Alternates | Group-only |
|---|:---:|:---:|:---:|
| **SillyTavern** | ✅ | ✅ | Varies — do not rely on it |
| **RisuAI** | ✅ | ✅ | Varies |
| **Most CCv3 readers** | ✅ | ✅ | ⚠️ Often ignored |
| **Basic importers** | ✅ | ⚠️ May be flattened or dropped | ❌ |

The safest bet: make the **first message** carry the card on its own, and treat alternates and group greetings as extras.

## Related

[Character fields](/docs/character-fields) · [Creator and metadata](/docs/creator-and-metadata) · [Compatibility](/docs/compatibility) · [CCv3 fields reference](/docs/ccv3-fields-reference)
