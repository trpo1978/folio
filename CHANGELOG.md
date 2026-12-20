# Changelog

## 5.7 beta (2026-12-20)

### Books (Bluebook rule 15)
- Recognizes book citations: one or more authors (including "A, B & C"), titles with colons or commas, pinpoints such as 125, 78–81, bk. I, ch. 2, 1356a, or §§ 182–84, and parentheticals with editors, translators, editions and publishers.
- Suggests small caps for the author and title, removes "p."/"pp." from pinpoints, and corrects editions ("3rd ed." to "3d ed.", "2nd edition" to "2d ed.").
- Flags a multivolume work cited as "Author, Volume 1" (the volume goes before the author, rule 3.1).
- Repeated full citations to the same book are flagged, as journal articles already were.
- Supra short forms accept note pinpoints ("at 41 n.7").
- Clauses introduced by ", see, e.g.," are now checked.
- New fixture `tests/fixtures/books.docx` and 12 tests (81 in all).

### Beta
- "Beta" tag next to the Folio name; page title reads "Folio (beta)".
- "Send feedback" link in the header opens an email with a short template. It appears once `feedbackEmail` is set in `folio/defaults.json`.

## 5.6 (2026-12-20)

Cleanup for faculty users.

- Removed the "Use CG Times if installed" option (and the unused `referenceFont` setting). Folio always uses Times New Roman.
- Citation suggestions and flags are now labeled by the footnote number readers see ("Footnote 14"), not Word's internal note ID, which can differ after notes are moved or deleted. Notes with a custom mark (such as *) use that mark.
- Removed the "N of M paragraphs matched a known pattern" count, and reworded the summary counts in plain language.
- Rewrote the "What changes in my copy?" and "How the scan works" text, the error messages for tracked changes and section breaks, and the review flags in plain language. Units now read MB instead of MiB.
- The header now says "Your files stay on your computer" instead of the version number and "Works offline."
- The formatting profile lists the author line, and the Abstract label row now describes its typeface instead of its spacing.
- Fixed the layout of the table-of-contents checkbox.
- Removed leftover Citation builder styles.

## 5.5 (2026-12-20)

- Removed the Citation builder tab and `citation.js`. Tab switching moved to `app.js`. The Correct citations tab now links its sources (The Indigo Book and Cornell LII) directly.

## 5.4 (2026-12-19)

### Table of contents
- New option, on by default: "Add a table of contents after the abstract." Folio inserts a Word table of contents after the abstract (or after the author line when there is no abstract) listing every heading that follows. The entries are filled in right away, and Word adds page numbers when it updates fields on opening.
- Headings before the table of contents, such as a title set in Heading 1, are left out of it.
- Drafts that already have a table of contents are left alone.

- 10 new acceptance tests (68 in all).

## 5.3 (2026-12-19)

### Formatter
- Paragraphs whose runs contain Word's page-break marker (`w:lastRenderedPageBreak`) were skipped, which left some headings and body paragraphs unformatted in any file saved by Word. The marker is now treated as transparent.
- A short name directly under the title is now formatted as the author line, even when a converter gave it an ordinary paragraph style.

### Citation corrector
- Every citation clause in a note is now checked independently. Previously, an unrecognized first clause stopped the scan of the rest of the note.
- A quotation or URL anywhere in a note no longer skips the whole note. Folio still never edits text inside quotations or URLs.
- Spell-check and bookmark markers no longer split citations ("crosses protected formatting").
- Curly apostrophes (Soc’y) are recognized in journal names, and the author's apostrophe style is kept.
- Federal rule citations followed by "advisory committee's note …" are recognized.
- A journal citation with no first page is now flagged whenever the author and title are identified.
- Article titles that contain commas are recognized.
- *supra* is italicized in short forms, and a short form without a pinpoint is accepted.
- Changes that would only swap a non-breaking space for a plain space are no longer proposed.
- Counts now split notes into: with fixes or flags, matched with no change needed, and not recognized.
- Correction labels say "small caps" instead of "journal in small caps" for every type.

### Case-name typeface (Bluebook 2.1(a))
- Case names in full citations in footnotes are now set roman. Procedural phrases (Ex parte, In re, ex rel.) stay italic.
- One-party short forms ("Brown, 347 U.S. at 494") are italicized.
- Case names in footnote textual sentences are left as written (italic).
- Party names ending in a business suffix after a comma ("Mata v. Avianca, Inc.") are recognized.

### Tests
- Added `tests/`: a Node harness that runs the same code as Folio.html, plus fixtures and 58 acceptance tests covering both fix plans.
