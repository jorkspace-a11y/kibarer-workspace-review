# Drive master verification

Verified on 10 December 2026 using the public #builder entry point, Chrome, synthetic form data and fresh Drive PDF exports from the supplied master folder.

- 001A and 001B use the original three-page PDF exports as their download backgrounds. Filling adds text to existing blank areas and fits uploads inside the original image cells. Original legal text, letterhead graphics and page count are retained. The preview uses page images rendered from those same exports.
- 002A, 002B, 002C and 003–007 fill registered blanks in the distinct source Word masters. LibreOffice renders the filled documents as PDFs on the visitor's device. Original paragraph properties, justification, indents, column widths, section settings, images, numbering, headers and footers are kept. Long entries can change line wrapping and pagination.
- All ten forms have a completed PDF download and a separate blank-master download. Booking previews show entered details and images. The other eight preview their master layout before download.
- Browser QA starts at the public #builder sign-in, selects the demo account and downloads each template through the form using synthetic values. PDF checks cover source wording, entered values, page geometry, letterhead graphics and booking images.
- Actual source legal clauses and source numbering are retained. This release does not resolve substantive bilingual differences recorded in earlier reviews.

Source PDFs in assets/masters were exported read-only from the supplied Drive folder. The editable Drive documents and their sharing settings were unchanged.
