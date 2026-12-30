# Future work

Ideas agreed on but not started.

## Remember the import column mapping for each bank account

Noted: 30 Dec 2026

**Today:** In Import Statement, the "Map To Field" options are fixed in code (`FIELDS` in `src/components/forms/ImportWizard.tsx`) and the first guess comes from the column headings (`mapHeader` in `src/lib/statement.ts`). A mapping changed by hand is used for that import only, so it has to be changed again next time.

**Wanted:**

1. When an import is saved, keep its column mapping with the bank account.
2. The next file for that account uses the saved mapping.
3. Each bank account has its own mapping. Nothing to set up in Settings.
4. If the headings in the file have changed, guess again and ask the person to check.

**Not needed for now:** adding custom options to the "Map To Field" list.
