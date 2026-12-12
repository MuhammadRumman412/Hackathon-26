# Google AI Studio proof

All screenshots taken 12 Dec 2026 in Google AI Studio (aistudio.google.com), account mohsinrumman5@gmail.com, project "Default Gemini Project" (Free tier).

- `01-api-key.png`: API Keys page. The project's keys show masked (only the last 4 characters), Free tier billing.
- `02-bill-reader-prompt.png`: Playground, model gemini-3.5-flash-lite, thinking Minimal, structured output on with the app's JSON schema. The sample bill (`frontend/public/sample-bill.png`), the exact `PROMPT` from `agent/bill.py`, and the start of Gemini's JSON answer.
- `03-bill-reader-answer.png`: The same run, full JSON answer. Gemini read: LESCO, bill month 2026-11, 412 units (kWh), Rs 28,450 payable within due date, plus the 12-month history table (Oct 2026 548 units / Rs 39,210 back to Nov 2025 398 units / Rs 27,060), `problem: null`.
- `04-chat-agent-prototype.png`: Playground, model gemini-3.8-flash, with the chat agent's `SYSTEM` prompt from `agent/router.py` as System instructions. This is a prompt prototype only: the planning tools (function calling) aren't attached here, so the model correctly refuses to invent numbers and says it needs the simulation tool.
- `05-usage.png`: Gemini API Usage page for the project, Free tier, showing the app's requests over the last 28 days.

How this maps to the app:
- `agent/bill.py` sends the same prompt and schema to gemini-3.5-flash-lite to read uploaded bills.
- `agent/router.py` uses the same system instructions with gemini-3.8-flash plus function calling over the planning engine.
- The free key from this project (`01`, shown masked) is set as `GEMINI_API_KEY` on Vercel. The Cloud Run API behind https://climate-plot.web.app uses a key from the event Google Cloud project, kept in Secret Manager (`gemini-api-key`). Neither key is in the repo.

## Screenshots

![API keys, masked](01-api-key.png)
![Bill reader prompt on gemini-3.5-flash-lite](02-bill-reader-prompt.png)
![Bill reader JSON answer](03-bill-reader-answer.png)
![Chat agent prompt prototype on gemini-3.8-flash](04-chat-agent-prototype.png)
![Free tier usage](05-usage.png)
