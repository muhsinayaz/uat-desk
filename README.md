# UAT Desk

[![CI](https://github.com/muhsinayaz/uat-desk/actions/workflows/ci.yml/badge.svg)](https://github.com/muhsinayaz/uat-desk/actions/workflows/ci.yml)

Most surprises in acceptance testing are not defects. They are questions nobody asked at the start. UAT Desk takes
the test cases from your spreadsheet, walks the stakeholders through them before the build, keeps track of what is
still unclear, and later runs the same cases as the acceptance test, with a sign-off page at the end.

**[Open the app](https://muhsinayaz.github.io/uat-desk/)** and press "Try with sample cases" to see it with data.

![Reviewing a case before the build](docs/review.png)

## Why

UAT usually runs on a shared spreadsheet. Testers overwrite each other's cells, screenshots end up in chat, and
someone spends the last afternoon turning the sheet into a sign-off document. UAT Desk keeps the spreadsheet as the
input, because that is where the cases already are, and takes over the part after it:

- a review with the stakeholders, with the questions an analysis often forgets next to every case
- open points: questions, missing requirements and new requests, each with a person and a date
- one case at a time, with steps and expected result in front of the tester
- a result, an actual result, a severity and a defect reference for every failed or blocked case
- screenshots pasted straight into the case
- live progress by group, and the open defects ordered by severity
- test rounds: only failed and blocked cases are tested again, and the earlier results stay on record
- several testers without a server: a file for each, and one report from the files that come back
- a sign-off page with a suggested decision, conditions, and who signed

The interface is in English and Turkish. It follows the browser language, the TR / EN buttons switch it, and
`?lang=tr` or `?lang=en` in the address opens it in that language. Your own test cases are never translated.

There is no server and no account. Everything stays in the browser that runs the session. A session can be exported
to a file and opened on another machine.

## Using it

1. **Cases.** Copy the rows from Excel or Google Sheets, header row included, and paste them, or open the
   `.xlsx` or CSV file. Columns are matched by header name (English or Turkish), and you can fix the mapping before
   importing. Rows without an id get one. Importing a corrected sheet keeps the results of the cases that did not
   change, and asks before it deletes any.
2. **Review.** Go through the cases in a meeting, ideally before the build. Agree on each one, or write down a
   question or a missing requirement, who should answer it and by when.
3. **Run.** Pick a case, read the steps, and record the result. Keyboard: `P` pass, `F` fail, `B` blocked, `S` skip,
   `J` and `K` to move. A failed or blocked case asks for severity and a defect reference. Paste a screenshot with
   Ctrl+V or choose image files.
4. **Open points.** Everything still unanswered, grouped by person. Copy it as text for an email. Something new
   that comes up during testing goes here too, so a case that works as agreed can still pass.
5. **Progress.** How much has been run, how it splits by group, and what is still open.
6. **Sign-off.** Choose Go, Go with conditions or No-go, write the conditions, add the signer, and print or save as
   PDF. Results export as CSV for Excel (comma, or semicolon for European and Turkish locales). If a result changes after the decision, the decision and the signature are set aside
   and the page asks for new ones.

![Running a test case](docs/run.png)

![Sign-off page](docs/signoff.png)

Click the session name at the top to see all sessions, start another one or open an exported file. When every case
has a result and some failed, the app offers the next round.

**Several testers.** On the Cases page, give each group a name and send everyone their file. They open it with Import
session, test, and send the exported session back. Add the files on the same page.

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
| Nothing failed, but a question or a missing requirement is open | Go with conditions |
| Everything ran, nothing failed, blocked or skipped, no such point open | Go |

## Limits

- Data lives in the browser. Clearing site data erases every session, so export the ones that matter.
- Screenshots are scaled down to 1280 px, stored as JPEG and kept in IndexedDB, apart from the session text.
- There is no live collaboration. Testers work on their own file and the lead merges them; the newest result of a
  case wins.
- From an Excel file the app reads the visible sheet whose header looks most like test cases. Dates come in as numbers.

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
