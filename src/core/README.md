# src/core

Deterministic code that the skills and the web UI call. Reasoning lives in `skills/`; this folder only holds what code can do without spending tokens.

Four layers, with a one-way dependency rule (enforced by `tests/layers.test.ts`):

| Layer          | Responsibility                                                                | May import                             |
| -------------- | ----------------------------------------------------------------------------- | -------------------------------------- |
| `ingestion`    | Turn any file into Markdown and extract leads                                 | nothing                                |
| `context`      | company_dna.md, lead state, cadence                                           | `ingestion`                            |
| `intelligence` | Types and contracts for research and drafting (the thinking is in the skills) | `context`                              |
| `action`       | Batches, approval, sending                                                    | `ingestion`, `context`, `intelligence` |
