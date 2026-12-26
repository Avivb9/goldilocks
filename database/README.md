# Database steps

Numbered SQL files for the shared Supabase project, in the order they must run. Each one is safe to run twice.

| File | Turns on | Applied |
|---|---|---|
| `1-feature-answers.sql` | The two survey questions about features | No |
| `2-model-budget.sql` | The monthly spending limit that every AI feature needs before it works | No |
| `3-share-recommendation.sql` | A link that opens a recommendation without an account, and comments on its lines | No |
| `4-shared-projects.sql` | Inviting people to work in the same project (Team plan). Needs step 3 | No |

How to apply one: Supabase, SQL Editor, paste the whole file, Run. The app asks the database which steps it has (`saas_gl_version`) and shows the matching features by itself. Nothing needs a new deploy. Until then those features stay hidden.

`npm test` runs every file against a throwaway Postgres in memory, so they are tested before they touch real data.
