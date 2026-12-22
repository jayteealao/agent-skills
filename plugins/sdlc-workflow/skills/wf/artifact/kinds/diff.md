# diff

For a change in code that someone has to judge. It says what to think of it first, and shows the lines that prove it. It is not the whole patch: leave out what is only mechanical, and say that you did.

## The block
A diagram of the kind `diff`:

```html
<script type="application/json" data-diagram>
{ "id": "cache-key", "kind": "diff", "title": "The cache now follows the lock file",
  "verdict": { "text": "Safe to merge. One edge case has no test.", "tone": "warn" },
  "patch": "change.patch",
  "notes": [{ "file": "ci/cache.ts", "line": 14, "text": "An empty lock file gives the same key for every branch.", "tone": "bad" }],
  "source": "git diff main...cache-key" }
</script>
```

| Field | Meaning |
|---|---|
| `verdict` | a sentence, or `{ "text", "tone" }`; tone `good`, `warn` or `bad` |
| `patch` | the text of `git diff`, or the name of a `.patch` or `.diff` file of the version |
| `before`, `after`, `path` | two texts in place of a patch, and the name of the file |
| `files` | what to say of a file in the map: `[{ "path", "note" }]` |
| `notes` | remarks beside a line: `{ "file", "line", "text", "tone" }`. The line is counted in the new file; `"side": "before"` counts in the old one |

## Around it
Order the page like a review: verdict, why the change was made, the two or three places that matter, what was tested, what is open. Long reasons go in the text and not in a note.

For a choice, put `<wf-ask type="review">` below (`tool.md`): the person says keep, change or drop for each part.

For a line of code in the text use `<pre>`: `<mark>` marks a line, `<ins>` and `<del>` a change, `<b>` a word of the language, `<i>` a comment.

## Keys
Give the block an `id` and keep it. Own cards beside it get a `data-key` with the name of the file: `file-cache-ts`.

## Usual mistakes
- 900 lines with no verdict. The reader wants to know where to look.
- Notes that say what the line does. Say why it matters, or what can break.
- Code typed from memory. Take it from `git diff`, and name the command in `source`.
- Secrets in a patch: keys, addresses, names. Read it before you publish.
