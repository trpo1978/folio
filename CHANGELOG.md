# Changelog

## 5.10 beta (2026-12-21)

- Renamed from Folio to Law Scholar's Desk. The page and messages refer to "the tool" rather than repeating the name. The web address is unchanged for now.
- Correct citations is now the first tab; its introduction notes that the rules are drawn from The Indigo Book.
- Added an FAQ (linked from the header) and a link to Professor Volokh's template.

## 5.10 beta (2026-12-20)

- Magazines dated by month or season ("May 2022", "Fall 2021") are now recognized: article title italic, magazine name in small caps and abbreviated (Harper's Mag., Nat'l Rev.).
- Websites and blogs cited as Author, Title, Site (Bluebook 18.2.2): the page title is italicized and the site name is set in small caps (not italic); months in the date are abbreviated. Two-part web citations, where an author can't be told from a title, are left alone. Designations such as "Note" stay roman.
- More magazine names added.

## 5.9 beta (2026-12-20)

### Citation corrector: four new areas
- **State and regional reporters** (A., N.E., N.W., S.E., S.W., P., So., Cal. Rptr., N.Y.S., F. App'x, B.R., L. Ed., with their series): spacing normalized (N.W.2d, So. 2d), "Fed. Appx." to F. App'x, and a flag when the date parenthetical has no court (Bluebook 10.4). **Westlaw**: YEAR WL NUMBER, at *PAGE (COURT Month Day, Year), months abbreviated (table T12), and a flag when the exact date is missing (10.8.1).
- **Regulations**: C.F.R. form ("40 CFR 51.100" to "40 C.F.R. § 51.100", "part" to "pt.") with a flag for a missing edition year; Federal Register form ("88 FR 12345" to "88 Fed. Reg. 12,345", months abbreviated) with a flag for a missing date (14.2).
- **Subsequent history** (10.7): aff'd, rev'd, cert. denied, vacated, overruled by, superseded by statute and the rest are italicized; a missing comma before the phrase is added, and a comma after it only before a bare citation, never before a case name.
- **Newspapers and websites** (16.6, 18.2.2): article titles italic (labels such as "Editorial" stay roman), newspaper names abbreviated and in small caps, months abbreviated, print and online forms; "(last visited …)" lowercased with abbreviated months; a flag for a web citation with no date.
- A geographic unit that is itself a party is not abbreviated ("Missouri ex rel. Gaines", "City of New York"); "Southeastern" and similar words use their T6 abbreviations.
- Tested by an independent AI cite-checker on about 155 new footnotes (no false flags; four areas 100% correct), then fixed for its findings. 121 tests in all.

## 5.8 beta (2026-12-20)

Fixes from three independent AI test passes (messy Word drafts, a law review cite-checker, and a first-time faculty user). Their fixtures are in `tests/fixtures/testers/`, and 20 regression tests cover their findings (104 tests in all).

### Formatter
- Titles with commas or a question mark, bylines with two or more authors ("and", "&") or a note mark, and drafts with no abstract or "Introduction" label are now recognized.
- Headings with commas, headings with a footnote, underlined headings, "Part III:" headings, and headings numbered by Word's automatic numbering are recognized and listed in the table of contents.
- Indented block quotations typed as ordinary paragraphs keep the block-quote layout, and Word's italic Quote style is set roman.
- Bylines whose author footnote uses a symbol (*) are recognized.
- Endnotes are formatted like footnotes. Hyperlinked text, lists and tables use 12-point Times to match the body.

### Citation corrector
- Fixed wrong suggestions: "Note," "Comment," "Symposium Foreword" and similar designations and "Jr." are no longer italicized as part of an article title; T13 abbreviations omit "of"/"the" and close up single capitals correctly (U. Chi. L. Rev., N.Y.U. L. Rev., Yale J.L. & Tech.); correct Congressional Globe cites are left alone; table T6 words are abbreviated at the start of a party name (Bd. of Educ. v. Pico) and NLRB-style agency initials are used; italic reporters and dates in footnote citations are set roman; books that are italic and small caps lose the italics.
- Quieter flags: Id., supra and short-form pinpoints with notes, star pages and several pages (at 494 n.11, at *3, at 494, 496), infra, U.S.C.A., and section ranges are recognized. The "missing first page" flag no longer fires on briefs, transcripts, prose or journals whose names contain "and." Journal names not in the table are accepted as written instead of flagged.
- A hyphen inside a U.S. Code section number (§ 2000e-5) is kept as part of the number; real ranges get §§ and an en dash (Bluebook 3.3(b)). "U." for an institution stays set off (Am. U. L. Rev.). State names inside a party name are abbreviated (Regents of the Univ. of Cal.; Minn. Dep't of Corr.).
- New: federal and state constitutions (art./amend. in lowercase, Roman numerals, § for sections), state statutes ("sec." to §), "Compare … with …", "See id." (lowercase after a signal).

### Page
- Specific, plain error messages for .doc, PDF and other non-Word files, empty files, files over 20 MB, and files Folio can't open. Scan is disabled for files Folio can't read.
- Keyboard and screen-reader focus moves to the result after formatting, scanning and applying.
- Typeface-only suggestions say what changes ("Set in small caps: …") instead of repeating the text; each check box has a short accessible name.
- The suggestion list shows in full instead of in a small scrolling box, and stays on screen after "Apply and download" so selections can be changed.
- Clearer download messages; a changed option clears an out-of-date result; "No footnotes found" message; excerpts start and end on whole words; plain wording in the saved list of changes.
- The intro says Folio is in beta.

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
