# Card data format

One JSON file per policy: `data/cards/<CODE>.json` (e.g. `data/cards/POL.SI.08.json`).

```json
{
  "doc": "POL.SI.08",
  "title": "Política de Senhas",
  "file": "POL.SI.08 - Política de Senhas.docx - Clicksign.pdf",
  "version": "1.0",
  "versionDate": "16/12/2026",
  "owner": "Diretor de Operações",
  "cards": [
    {
      "id": "POL.SI.08-001",
      "section": "5. Requisitos de Complexidade das Senhas",
      "page": 5,
      "quote": "Comprimento mínimo de doze (12) caracteres.",
      "q": "Qual é o comprimento mínimo de uma senha na AvantSoft?",
      "a": "12 caracteres.",
      "choices": ["8 caracteres.", "10 caracteres.", "16 caracteres."],
      "tf": { "s": "As senhas devem ter no mínimo 8 caracteres.", "v": false },
      "cloze": { "text": "As senhas devem ter comprimento mínimo de ___ caracteres.", "a": "12" }
    }
  ]
}
```

## Field rules

- `id`: `<CODE>-NNN`, sequential, 3 digits.
- `section`: the numbered section heading exactly as in the document (with its number). Use "Histórico de Alterações" or "Cabeçalho" for header/table facts.
- `page`: the document's own page number, as in the footer "Página X de N". Never count the Clicksign signature-log pages.
- `quote`: a VERBATIM excerpt (max ~300 chars) from the document that proves the answer. Fix PDF extraction glitches (ligatures "fi"/"ti" lost, "AvantSo;" → "AvantSoft", "1" in place of "ti") so it reads exactly as printed on the page.
- `q` / `a`: a question and a short, exact answer (Portuguese). Required on every card.
- `choices` (optional, but include it on most cards): exactly 3 WRONG answers, plausible and the same shape as `a`. The correct answer is `a`; never put it in `choices`. Prefer distractors taken from other values in the same or other policies (other roles, other deadlines, other numbers). A distractor must be clearly wrong according to the document.
- `tf` (optional, include on most cards): a statement and whether it is true (`v`). Mix true and false roughly 50/50. A false statement changes one precise detail (number, role, channel, deadline).
- `cloze` (optional): sentence close to the document wording with one `___` blank; `a` is the exact text that fills it (short: a number, a role, a term). Only when there is a clear key term.

## Content rules

- 100% based on the PDF. No outside ISO 27001 knowledge, no inference beyond what is written.
- Cover the whole document: purpose/scope/users, every rule, number, deadline, retention time, responsible role, prohibited activity, definitions, records table (Gestão de Registros), referenced ISO controls, document owner and review frequency.
- One fact per card. Aim for roughly 2–4 cards per page of content (more for dense documents).
- Skip the Clicksign signature/log pages and the table of contents (Sumário).
- Do not include personal names or email addresses of individuals (roles are fine, generic channels like seguranca@avantsoft.com.br are fine).
- Output must be valid UTF-8 JSON.
