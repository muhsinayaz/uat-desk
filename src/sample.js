// Sample UAT cases for a fictional training request approval workflow.
// The criteria ids match the example in github.com/muhsinayaz/criteria-coverage.
export const SAMPLE_TSV = [
  ['Id', 'Group', 'Title', 'Steps', 'Expected result', 'Criteria', 'Priority'],
  ['UAT-01', 'Submitting a request', 'Submit a complete request', '1. Sign in as Alex\n2. Fill course, provider, cost 750 and a start date next month\n3. Submit', 'Request is listed under My requests with status Pending manager', 'TR-01, TR-05', 'High'],
  ['UAT-02', 'Submitting a request', 'Submit with required fields empty', '1. Sign in as Alex\n2. Submit the empty form', 'Request is not saved. Course name, cost and start date are marked as missing', 'TR-02', 'High'],
  ['UAT-03', 'Submitting a request', 'Cost above the maximum', '1. Fill the form with cost 10,000.01\n2. Submit', 'Cost field shows that the maximum is 10,000', 'TR-03', 'Medium'],
  ['UAT-04', 'Submitting a request', 'Start date in the past', '1. Fill the form with yesterday as start date\n2. Submit', 'Start date field shows that it cannot be in the past', 'TR-04', 'Medium'],
  ['UAT-05', 'Manager decision', 'Manager approves', '1. Alex submits a request of 900\n2. Sign in as Sam\n3. Approve it', 'Alex sees the request as Approved', 'TR-06', 'High'],
  ['UAT-06', 'Manager decision', 'Reject without a comment', '1. Sign in as Sam\n2. Press Reject without writing a comment', 'Rejection is refused and the request stays pending', 'TR-07', 'Medium'],
  ['UAT-07', 'Manager decision', 'Employee sees rejection reason', '1. Sam rejects with a comment\n2. Sign in as Alex', 'The comment is shown next to the rejected request', 'TR-07', 'Medium'],
  ['UAT-08', 'Manager decision', 'Manager cannot approve own request', '1. Sam submits a request\n2. Check Sam\'s queue\n3. Sign in as Robin', 'Request is not in Sam\'s queue. Robin can decide on it', 'TR-08', 'High'],
  ['UAT-09', 'Budget limit', 'Request above 2,000 goes to learning team', '1. Alex submits 2,000.01\n2. Sam approves', 'Status is Pending learning team and Kim sees it', 'TR-09', 'High'],
  ['UAT-10', 'Budget limit', 'Request of exactly 2,000', '1. Alex submits 2,000\n2. Sam approves', 'Status is Approved without the learning team step', 'TR-10', 'High'],
  ['UAT-11', 'Withdrawing', 'Withdraw a pending request', '1. Alex submits a request\n2. Withdraw it', 'Status is Withdrawn and the request leaves Sam\'s queue', 'TR-12', 'Medium'],
  ['UAT-12', 'Notifications', 'Email on decision', '1. Sam approves a request\n2. Check Alex\'s inbox', 'An email names the course and the decision', 'TR-13', 'Low'],
]
  .map((row) => row.map((cell) => (/[\t\n"]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join('\t'))
  .join('\n');
