# Drive master verification

Verified on 10 December 2026 using the public #builder entry point, Chrome, synthetic form data and fresh Drive PDF exports from the supplied master folder.

- 001A and 001B use the original three-page PDF exports as their download backgrounds. Filling adds text to existing blank areas and fits uploads inside the original image cells. Original legal text, letterhead graphics and page count are retained. The preview uses page images rendered from those same exports.
- 002A, 002B, 002C and 003–007 download filled Word documents using their distinct source DOCX exports and field registers. Only registered blanks in word/document.xml are replaced. Every other ZIP member, including headers, footers, image files, styles and numbering, was checked byte-for-byte against its source. Protected paragraph text was checked in order. All eight generated Word files opened and converted to PDF in LibreOffice for local inspection.
- Completed PDF downloads for those eight Word templates require connecting the server-side renderer. Their public previews show the unfilled master layout, with that limitation stated in the interface. A separate blank-master PDF download is available for every template.
- Tested all ten browser downloads. Tested 001A preview and uploaded map/design placement at desktop, 390 px and 320 px. Browser exceptions were checked.
- Actual source legal clauses and source numbering are retained. This release does not resolve substantive bilingual differences recorded in earlier reviews.

Source PDFs in assets/masters were exported read-only from the supplied Drive folder. The editable Drive documents and their sharing settings were unchanged.
