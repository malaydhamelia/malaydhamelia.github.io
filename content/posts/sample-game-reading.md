---
title: Sample: a game reading
category: readings
date: 2026-12-07
summary: Every Markdown feature the stylesheet handles, on one page. Replace with your own writing.
tags: game, sample
---

This is a sample reading. Write normal Markdown and the stylesheet does the rest. A numbered note sits in the margin next to the line that cites it.[^first] You can also place a note with no number.[^~aside] Hover over, focus or tap {a tooltip|A short, plain-text explanation that appears next to the word.} to see one.

[^first]: This is a **sidenote**. It can hold *emphasis*, `code` and [links](readings.html).
[^~aside]: An unnumbered margin note. Good for asides, sources or a small image.

## The game

Name, designer, year and number of players.

## Headings and lists

Second-level headings start a section.

- Lists use a dash marker.
- They keep the accent colour of the page.

1. Numbered lists work too.
2. A second note, to show the counter moving on.[^second]

[^second]: On a narrow screen the notes move to the end of the page, and each number links there and back.

### A quotation

> A quotation is set off with a thick accent rule.

## Code and tables

Inline `code` takes the accent colour. Fenced blocks sit in a framed panel:

```css
.sidenote {
  float: right;
  clear: right;
}
```

| Syntax      | Result                 |
|-------------|------------------------|
| `[^name]`   | numbered sidenote      |
| `[^~name]`  | unnumbered margin note |
| `{word\|tip}` | tooltip |

<figure class="fullwidth">
  <pre><code>A figure with class="fullwidth" spans both the text and the margin.</code></pre>
  <figcaption>Raw HTML is allowed inside Markdown.</figcaption>
</figure>

---

End of the sample.