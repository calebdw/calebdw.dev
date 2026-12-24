---
title: Style guide, with every element a post can use
description: A permanent draft for checking how posts look. It shows up in `npm run dev` and never on the live site.
published:
tags: [testing, tooling]
---

This paragraph has **bold text**, *italic text*, ~~struck text~~, `inline code`, a [link to another site](https://github.com/calebdw), and a [link to a section](#code). It also has a footnote.[^1] Straight quotes become "curly" ones, and three dots become an ellipsis...

A second paragraph shows the spacing between them. Long inline code such as `App\Providers\AuthServiceProvider::registerPermissionGates()` should wrap cleanly instead of pushing the page sideways on a phone.

## Callouts

> [!NOTE]
> Something worth knowing, even when skimming.

> [!TIP]
> A better or easier way to do something.

> [!IMPORTANT]
> Something the reader needs in order to succeed.

> [!WARNING]
> Something that needs attention now to avoid a problem.

> [!CAUTION]
> Something that can go badly wrong.

### With a custom title

> [!TIP] Profile an *empty* test first
> Whatever it does, every test does.

### With other elements inside

> [!NOTE]
> A callout can hold more than one paragraph, plus lists and code.
>
> - Lists work
> - So does `inline code`
>
> ```php
> expect($invoice->hasLateFee())->toBeTrue();
> ```

## Quotes

> A plain quote has no marker. It can include *emphasis*, `code` and [links](https://github.com/calebdw).
>
> It can also run to a second paragraph.

With a citation, on a last line that starts with a dash:

> Premature optimization is the root of all evil.
>
> — Donald Knuth, [*Structured Programming with go to Statements*](https://doi.org/10.1145/356635.356640)

## Code

A short PHP block:

```php
final class LateFee
{
    // Comments should stay readable.
    public function __construct(
        private readonly int $days = 30,
    ) {}

    public function appliesTo(Invoice $invoice): bool
    {
        return $invoice->due_at->addDays($this->days)->isPast();
    }
}
```

A line too long to fit, which scrolls inside its own block:

```sql
SELECT customers.name, count(invoices.id) AS overdue FROM customers JOIN invoices ON invoices.customer_id = customers.id WHERE invoices.due_at < now() GROUP BY customers.name;
```

A diff:

```diff
- $kernel->discoverCommands();
+ $kernel->addCommands($manifest->consoleCommands());
```

A shell command:

```sh
jj log -r 'master::@'
```

A block with no language:

```
24:28 -> 1:52
```

## Lists

- A bulleted item
- An item long enough to wrap onto a second line, so you can check that the wrapped text lines up with the text above it and not with the bullet
  - A nested item
  - Another nested item
- A last item

1. A numbered item
2. Another one
   1. A nested step
   2. Another nested step
3. A last item

- [x] A finished task
- [ ] An unfinished task

## Tables

To give a table a title, put a line starting with `Table:` above it:

Table: Page load times, before and after

| Page | Before | After | Change |
|---|---:|---:|---:|
| Home | 203.3 ms | **191.2 ms** | −6% |
| Orders | 205.8 ms | **208.2 ms** | +1% |
| `customers.show` | 232.9 ms | **244.2 ms** | +5% |

A footnote inside a table goes right under that table and gets a symbol instead of a number. The symbols start over with each table:

Table: Test times, with a couple of footnotes

| Round | Time | What changed |
|---|---:|---|
| Before | 24:28[^old-code] | Nothing yet |
| One | ~13:30[^estimate] | Factories |
| Two | 9:25 | Connections |

[^old-code]: Measured on the old code.

[^estimate]: An estimate, with `code` and a [link](https://github.com/calebdw).

A table too wide to fit, which scrolls inside its own area:

Table: Sample data for each round, with `xdebug` off

| Test | Before | Round 1 | Round 2 | Round 3 | Round 4 | Round 5 | Round 6 | Now | Faster |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Empty feature test | 108.0 ms | 81.4 ms | 60.2 ms | 41.9 ms | 25.3 ms | 14.8 ms | 9.1 ms | 6.7 ms | 16× |
| Signed-in page | 187.3 ms | 150.6 ms | 118.0 ms | 84.7 ms | 59.2 ms | 38.4 ms | 26.9 ms | 20.5 ms | 9.1× |

## Headings

### A third-level heading with `code`

Second- and third-level headings appear in the contents list.

#### A fourth-level heading

Fourth-level headings don't.

## Images

![The site's social card, used here as a sample image](/og.png)

## Keyboard keys

Press <kbd>Esc</kbd> to close a dialog. For keys held together, put a plus between them: <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd>. For keys pressed in order, leave a space: <kbd>g</kbd> <kbd>g</kbd>.

A table works well for a list of shortcuts. These ones work on this site:

| Keys | What it does |
|---|---|
| <kbd>:</kbd> | Open the command palette |
| <kbd>/</kbd> | Search |
| <kbd>j</kbd> <kbd>k</kbd> | Scroll down and up |
| <kbd>Ctrl</kbd> + <kbd>d</kbd> | Scroll down half a page |
| <kbd>g</kbd> <kbd>g</kbd> | Jump to the top |
| <kbd>G</kbd> | Jump to the bottom |

> [!TIP]
> Keys work inside callouts too: <kbd>g</kbd> <kbd>?</kbd> scrambles the page.

## Everything else

<details>
<summary>A collapsed section</summary>

Its contents can use **Markdown** too.

</details>

A horizontal rule:

---

And the text after it.

[^1]: Footnotes collect at the end of the post, each with a link back to where it was used.
