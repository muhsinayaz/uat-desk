# UAT Desk

[![CI](https://github.com/muhsinayaz/uat-desk/actions/workflows/ci.yml/badge.svg)](https://github.com/muhsinayaz/uat-desk/actions/workflows/ci.yml)

Run a user acceptance test session in the browser: paste the test cases from a spreadsheet, record what happened
with screenshots, and hand the business owner a sign-off page they can print.

**[Open the app](https://muhsinayaz.github.io/uat-desk/)** and press "Try with sample cases" to see it with data.

![Running a test case](docs/run.png)

## Why

UAT usually runs on a shared spreadsheet. Testers overwrite each other's cells, screenshots end up in chat, and
someone spends the last afternoon turning the sheet into a sign-off document. UAT Desk keeps the spreadsheet as the
input, because that is where the cases already are, and takes over the part after it:

- one case at a time, with steps and expected result in front of the tester
- a result, an actual result, a severity and a defect reference for every failed or blocked case
- screenshots pasted straight into the case
- live progress by group, and the open defects ordered by severity
- a sign-off page with a suggested decision, conditions, and who signed

There is no server and no account. Everything stays in the browser that runs the session. A session can be exported
to a file and opened on another machine.

## Using it

1. **Cases.** Copy the rows from Excel or Google Sheets, header row included, and paste them. A CSV file works too.
   Columns are matched by header name (English or Turkish), and you can fix the mapping before importing. Rows
   without an id get one.
2. **Run.** Pick a case, read the steps, and record the result. Keyboard: `P` pass, `F` fail, `B` blocked, `S` skip,
   `J` and `K` to move. A failed or blocked case asks for severity and a defect reference. Paste a screenshot with
   Ctrl+V or choose image files.
3. **Progress.** How much has been run, how it splits by group, and what is still open.
4. **Sign-off.** Choose Go, Go with conditions or No-go, write the conditions, add the signer, and print or save as
   PDF. Results export as CSV for Excel (comma, or semicolon for European and Turkish locales).

![Sign-off page](docs/signoff.png)

### Spreadsheet columns

| Field | Header names it recognises |
|---|---|
| Id | Id, Test id, Case id, Key, No |
| Title (required) | Title, Test case, Scenario, Name, Summary |
| Steps | Steps, Test steps, Procedure, Actions |
| Expected result | Expected, Expected result |
| Group | Group, Feature, Module, Area, Epic, Story |
| Criteria | Criteria, Acceptance criteria, Requirement |
| Priority | Priority, Severity |
| Tester | Tester, Assignee, Owner |

Turkish headers such as Senaryo, Adımlar, Beklenen sonuç and Modül work as well.

### The suggested decision

The sign-off page suggests a decision from the results. The person signing makes the call.

| Situation | Suggestion |
|---|---|
| A critical defect is open | No-go |
| Some cases have not been run | No-go |
| A failed or blocked case has no severity | No-go |
| Only non-critical defects are open | Go with conditions |
| Nothing failed, but some cases were skipped | Go with conditions |
| Everything ran, nothing failed, blocked or skipped | Go |

## Limits

- Data lives in the browser's local storage. Clearing site data erases the session, so export it when it matters.
- Screenshots are scaled down to 1280 px and stored as JPEG. Browsers allow about 5 MB per site, which is roughly
  50 to 100 screenshots. The app tells you when storage is full.
- One browser, one session. Several testers can each run their part and the lead merges the CSV exports.

## Running locally

```sh
npm install
npm start            # http://localhost:4173
npm test             # unit tests (Node test runner)
npx playwright install chromium
npm run e2e          # end-to-end tests
```

No build step and no runtime dependencies: plain HTML, CSS and JavaScript modules.

## Related

The sample cases come from the example project in
[criteria-coverage](https://github.com/muhsinayaz/criteria-coverage), which traces the same acceptance criteria to
automated Playwright tests. The two cover the same criteria from both sides: automated checks in CI, and the
business user's own check before go-live.

Most of the code was written with Claude Code.

## License

MIT
