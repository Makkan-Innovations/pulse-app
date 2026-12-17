# Pulse demo runbook

Use a staging or disposable demo account for any step that creates or changes data. Do not use a shared live form for practice submissions, exports, deadline changes, or question edits.

## Before the demo

- Confirm `.env.local` points to the intended API and `NEXT_PUBLIC_USE_MOCK_API=false` for a backend-connected demo.
- Restart the dev server after changing environment values.
- Check that `/api/v1/health` and `/api/v1/health/db` respond successfully.
- Confirm the demo account can sign in and has the creator role. Have a separate admin account available only if the admin screen is part of the demo.
- Use a disposable form. For a public response without a second sign-in, set the form to anonymous and verify that choice with the product owner.
- Keep a second browser profile or private window ready for the respondent view.
- Have a spreadsheet application available to inspect CSV and XLSX downloads.

## Walkthrough

1. **Sign in:** Open `/signin` and sign in with the provisioned demo account.
2. **Create:** Open `/forms`, choose **New form**, then select a template or start from scratch.
3. **Build:** Add one short-text, long-text, multiple-choice, rating, and file-upload question. Set required fields and relevant type settings. Reorder a question with the up/down controls.
4. **Preview and save:** Use **Preview** to inspect the respondent view, then save the draft. Reload it from the form list and confirm it remains saved.
5. **Publish:** Publish the form and copy its share link. Open the link in the separate respondent window.
6. **Validate and submit:** Try an empty required question and confirm the message appears by that question. Complete the form with valid answers and confirm the success screen.
7. **Review results:** Return to `/forms/{id}/results`. Check the total response count, question summaries, and individual responses.
8. **Export:** Download CSV and XLSX. Confirm the question labels are the column headers and each response is a row.
9. **Handover:** Record which steps passed, any issues, the demo account owner, and links to follow-up tickets. Do not record passwords or access tokens.
