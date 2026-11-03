# Business rules

## Lesson register and billing cycles

- Creating a group can select existing students and create new student profiles together. Group creation and all initial memberships commit atomically. A request key makes retries safe after a lost response; an altered request cannot reuse that key. A name-only empty group remains valid.
- Adding students does not create lesson sessions, subscription cycles, attendance or invoices. Configure the lesson arrangement when booking the group's first lesson, then confirm attendance to advance cycles. A student who joins later starts with their own history and does not inherit earlier attendance.
- Booking a lesson creates an appointment. Only explicitly confirmed attendance advances a student's lesson count. Teachers may confirm future lessons; their recorded dates remain unchanged.
- In postpaid notebooks, each student completes a separate cycle. Its invoice becomes collectible when that student's attended-lesson quota is reached. Absences and postponed lessons do not advance the count; linked makeup lessons prevent double counting.
- Term notebooks allow unlimited lessons and create one invoice due on the term's final day. Open cycles keep their original price and lesson quota when billing rules change.
- The next attended lesson starts a new cycle even if an earlier cycle has unpaid dues. Correcting attendance preserves ledger history. A paid cycle that becomes incomplete retains its receipt and resumes collection only after it completes again.
- Parent summaries contain dated attendance information and omit financial demands and private teacher notes. Copying a summary prepares text; the application does not send messages.

## Subscriptions, money, and reporting

- **Money is stored and exchanged as integer minor units**: `80000` means 800.00 in the configured currency. Forms accept normal currency amounts and convert at the API boundary. Currency configuration changes display only; it never converts existing money.
- Dates are ISO-8601 UTC instants. Forms/calendars interpret local input in the configured timezone, default `Asia/Riyadh`. Weekly recurrences preserve wall-clock time across daylight-saving changes. Subscription end dates from the UI include the full final local day.
- Monthly quotas are mandatory. A term's `quota: null` is unlimited; its lessons are still recorded and counted in the ledger. Unlimited remaining balance is represented as `null`.
- Eligibility is determined at the lesson's scheduled instant, not the date attendance is entered. An expired subscription does not block another group member. A charge needs a subscription valid at that lesson's date. Credit exhaustion can be explicitly overridden; missing/expired coverage requires an appropriate subscription.
- Cancelled lessons refund their debits. Existing ledger entries and invoice/payment history cannot be deleted through the API. Cancelled pending makeups can be replaced; completed makeups cannot be duplicated.
- Subscription renewals must follow the previous period and never overlap another active period for the same enrollment. With carryover enabled, positive remaining credits move immediately at renewal creation, with matching ledger entries in both periods. For early renewals, create the renewal after recording all attendance in the previous period.
- Every original absence can have only one scheduled or completed makeup. Changing an absence into presence requires cancelling its active makeup first. Correcting original deduction recalculates default completed makeup charging in the same transaction.
- Invoices are created from subscription price minus discount. Each payment is fully allocated to invoices belonging to its student; overpayments/unallocated funds are rejected. Corrections preserve history through explicit reversals rather than editing or deleting received payments. Receipt reversal is separate from issuing a bank/card refund; the application does not process external refunds or tax invoicing.
- Monthly revenue means **cash receipts in that calendar month**, not accrual revenue. Report payment/session/attendance dates use the selected range; invoice balances are the current snapshot. Group report filters affect lessons and attendance; student filters affect all student records.
- Notifications are refreshed from records when dashboard/notifications are requested. The app polls while open. There is no background messaging service.

## Further reference

See [the API reference](API.md) for endpoint contracts and request examples.
