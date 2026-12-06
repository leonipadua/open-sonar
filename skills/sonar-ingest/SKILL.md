---
name: sonar-ingest
description: Imports leads from a file or pasted list (xlsx, csv, pdf, docx, txt, md) into the Open Sonar workspace. Use when the user says "importar leads", "import leads", drops or mentions a file with contacts, or when sonar-setup asks for the first lead import.
---

# sonar-ingest

Turns any input file into leads in `workspace/leads/`. The code normalizes the file to Markdown, maps spreadsheet columns, and deduplicates. You only use reasoning for free text.

Talk to the user in the user's language. These instructions are in English for you.

## Rules

- **Always normalize first.** Run the CLI and read only the generated Markdown. Never read the raw file (xlsx, pdf, docx) directly.
- Nothing is sent to anyone in this skill. Importing creates leads only.
- All data stays in `workspace/`. Never copy the file or its contents outside it, never upload it.
- Spreadsheets are mapped by code. Do not extract rows from a table by reasoning.
- Only free text (pdf, docx, txt, md lists and notes) needs you to extract leads.

## Flow

1. **Get the file path** from the user (or from the message that triggered this skill).
2. **Normalize:**

   ```
   npm run sonar -- normalize <file>
   ```

   It writes `workspace/normalized/<name>.md` and prints the path and the kind (`table` or `text`). Add `--json` for machine output.

3. **If the format is unsupported** the command exits with an error listing the supported formats (xlsx, csv, pdf, docx, txt, md). Then:
   - If you can read the file natively, read it, write a Markdown version to `workspace/normalized/<name>.md` yourself, and continue as free text.
   - Otherwise tell the user which formats work and ask for an export in one of them.

4. **Kind `table`** (xlsx, csv):
   1. Show the detected column mapping and the unmapped columns from the command output.
   2. Ask the user to confirm. If a column is wrong or missing, tell the user to rename the header in the file (for example to `Nome`, `Telefone`, `Email`, `Empresa`, `Cargo`, `Origem`, `Observações`) and run `normalize` again. Unmapped columns are not imported.
   3. After confirmation, import:

      ```
      npm run sonar -- normalize <file> --import
      ```

5. **Kind `text`** (pdf, docx, txt, md): this is the only step that uses AI.
   1. Read `workspace/normalized/<name>.md`.
   2. Extract the leads: `name` is required; `phone`, `email`, `company`, `role`, `source`, `notes` when present. Do not invent anything that is not in the text.
   3. Show the extracted leads in a table and ask the user to confirm or correct them.
   4. Write the confirmed array to `workspace/normalized/<name>.leads.json`, for example:

      ```json
      [{ "name": "Maria Silva", "phone": "(82) 99999-1234", "company": "Clínica Sorriso" }]
      ```

   5. Import:

      ```
      npm run sonar -- normalize --import-json workspace/normalized/<name>.leads.json
      ```

6. **Report** how many leads were created and how many were skipped as duplicates. Duplicates are detected by normalized phone or lowercased email against the existing leads. List the skipped names and reasons.

## Phones

Phones are stored in international format. Brazilian numbers with 10 or 11 digits and no country code get `+55`. The code does this; do not rewrite phones yourself.
