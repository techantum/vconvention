# EDC and Payment Dashboard - End-to-End Document

## 1. Purpose

This document describes the payment and EDC integration for VCONVENTION.

The goal is to let staff collect payments from:

- EDC card terminals
- UPI QR or terminal UPI
- Remote online payment links or gateways, when supported
- Cash at the front desk

All confirmed payments should be stored in one payment ledger and shown consistently in the payment dashboard, invoices, outstanding balances, and booking records.

## 2. Current project status

The first implementation stage is complete.

### Current implementation

- Payment dashboard screens are available as Next.js TSX pages.
- A shared payment preview component displays page frames, filters, summary cards, tables, and forms.
- Walk-in booking already provides payment mode choices for UPI, EDC, cash, or later.
- A provider-neutral EDC adapter contract is implemented.
- The adapter contract defines:
  - Card and UPI methods
  - Terminal and remote flows
  - Pending, succeeded, failed, cancelled, and refunded statuses
  - Payment initiation
  - Status checks
  - Refund requests
- Capability checks prevent a terminal-only provider from being treated as a remote online payment provider.
- Basic Vitest coverage verifies terminal and remote capability behavior.
- The payment pages currently show a clear preview-only warning.
- Payment configuration is displayed but credentials and terminal details are not entered.

### Relevant files

- [EDC adapter contract](/D:/vconvention/src/lib/payments/edc-adapter.ts)
- [EDC adapter capability tests](/D:/vconvention/src/lib/payments/edc-adapter.test.ts)
- [Shared payment dashboard UI](/D:/vconvention/src/app/(admin)/dashboard/payment-pages.tsx)
- [Walk-in booking payment selection](/D:/vconvention/src/app/(admin)/dashboard/walk-in-booking/page-content.tsx)
- [Walk-in payment validation](/D:/vconvention/src/lib/validations/walk-in-bookings.ts)
- [Payment permission catalog](/D:/vconvention/src/lib/permissions/catalog.ts)
- [Payment navigation](/D:/vconvention/src/lib/navigation/role-management-navigation.ts)
- [Drizzle domain schema](/D:/vconvention/src/lib/db/domain-schema.ts)

### Not implemented yet

The following are not currently available:

- Live provider connection
- Payment database tables
- Server payment APIs
- Provider webhook verification
- Terminal commands
- QR or redirect payment UI
- Automatic payment status updates
- Receipt generation from a provider-verified payment
- Settlement reconciliation
- Refund processing
- Live dashboard transactions

At present, the dashboard contains preview and sample data only.

## 3. Simple payment understanding

### EDC card payment

1. Staff creates or opens a booking.
2. Staff chooses card payment and enters the amount.
3. The application sends a payment request to the configured provider or terminal bridge.
4. The guest taps or inserts a card at the terminal.
5. The provider sends a confirmed success or failure result.
6. The application saves only the verified successful payment.
7. The dashboard, invoice, and outstanding balance update.

### UPI QR payment

1. Staff chooses UPI QR payment.
2. The provider creates a QR payment request.
3. The application displays the QR or terminal information.
4. The guest scans and approves the payment in their UPI app.
5. The provider webhook or status API confirms the result.
6. The application saves and reconciles the payment.

### Remote online payment

Remote online payment is only possible if the selected provider explicitly supports it.

Examples include:

- A hosted payment page
- A redirect checkout
- A generated payment link
- A gateway order

Do not assume that an in-store EDC terminal also supports remote online payments.

### Cash payment

Cash does not come from a provider and cannot be automatically fetched from the EDC.

Cash is recorded by an authorized front-desk employee:

1. Employee receives cash.
2. Employee records the booking, amount, receiver, and notes.
3. The system creates a cash receipt.
4. The payment is included in cash collection and handover reports.

## 4. Required provider information

The provider or acquiring bank must provide the information below before implementation.

### Provider details

- Provider or acquirer name
- Environment: sandbox and production
- API or SDK documentation
- Merchant or terminal identifiers
- Supported payment methods
- Supported flows: terminal, remote, or both
- Supported countries and currency
- Settlement and refund behavior

### Technical details

- Authentication method
- API base URL
- API keys or signing credentials
- Webhook URL requirements
- Webhook signature format
- Status polling API
- Idempotency support
- Timeout and retry behavior
- QR or redirect response format
- Refund API
- Test card, UPI, and failed-payment procedures
- Terminal bridge or SDK requirements

The provider credentials must remain on the server. They must never be placed in browser code or committed to Git.

## 5. Payment architecture

```text
Dashboard / Walk-in Booking
            |
            v
  Authenticated Next.js API
            |
            v
Payment application service
            |
            +--> PostgreSQL payment ledger
            |
            +--> EDC adapter
                  |
                  +--> Provider or terminal SDK/API
                  |
                  +--> Webhook and status confirmation
```

### Separation of responsibilities

The application should use the existing adapter pattern:

- `EdcPaymentAdapter`
- `EdcPaymentRequest`
- `EdcPaymentResult`
- `EdcProviderCapabilities`

The provider adapter should be replaced or extended when the final provider is selected. It should not be changed for every provider-specific detail inside React components or page files.

## 6. Recommended database records

The final implementation should add hotel-scoped payment records to Drizzle.

### Provider configuration

Store provider and hotel configuration safely.

Suggested fields:

- Hotel ID
- Provider name
- Adapter type
- Merchant or partner ID
- Terminal ID
- Terminal model
- Terminal location
- Supported methods
- Supported flows
- Active state
- Encrypted or externally stored credential reference
- Created and updated timestamps

Do not store raw payment credentials in application database text columns.

### Payment attempts

Every initiation must create an auditable payment attempt.

Suggested fields:

- Hotel ID
- Booking or reservation ID
- Invoice or folio ID
- Amount in the smallest currency unit
- Currency, initially INR
- Method: card, UPI, or cash
- Flow: terminal or remote
- Status
- Local payment ID
- Provider payment ID
- Provider reference
- UTR, RRN, or retrieval reference
- Idempotency key
- Initiated by
- Provider response
- Failure reason
- Customer action URL or QR reference
- Created, updated, completed, and settled timestamps

Amounts should be stored in paise or integer minor units. Avoid calculating financial totals with floating-point values.

### Payment records

Only confirmed payments should update the booking balance as received payments.

Possible statuses:

- `pending`
- `succeeded`
- `failed`
- `cancelled`
- `refunded`
- `partially_refunded`

Use separate attempt and final-payment records if provider notifications may arrive more than once.

## 7. Server APIs

The exact route names may change, but the implementation needs these operations.

### Start a payment

```text
POST /api/payments
```

Responsibilities:

- Authenticate the staff member
- Validate hotel and booking scope
- Validate amount and payment method
- Verify provider capability
- Generate an idempotency key
- Save a pending attempt
- Call the provider adapter
- Return a QR, redirect URL, or terminal status

### Check a payment

```text
GET /api/payments/:paymentId
```

Responsibilities:

- Check local payment state
- Poll the provider when necessary
- Save provider status changes
- Return only payment data the user is allowed to view

### Provider webhook

```text
POST /api/payments/webhooks/:provider
```

Responsibilities:

- Validate the provider signature
- Reject stale or invalid notifications
- Match the event to the local payment
- Apply each event once
- Save audit metadata
- Return success only after the event is safely processed

### Cash payment

```text
POST /api/payments/cash
```

Responsibilities:

- Require cash collection permission
- Validate received amount
- Create a verified manual receipt
- Record staff member and hotel
- Update the outstanding balance

### Refund

```text
POST /api/payments/:paymentId/refunds
```

Responsibilities:

- Require refund permission
- Verify the original succeeded payment
- Check the refundable amount
- Generate an idempotency key
- Call the provider
- Record pending and completed refund states

## 8. Confirmation and reconciliation flow

The browser response must not be treated as proof of payment.

The server must confirm the payment through one of these methods:

1. A valid provider webhook
2. A signed provider status response
3. A provider settlement or reconciliation report

The success sequence should be:

```text
Initiate
   -> Pending
   -> Provider confirmation
   -> Succeeded
   -> Save final payment once
   -> Update invoice and balance
   -> Display receipt
```

For timeouts:

1. Keep the attempt pending.
2. Poll provider status using the provider reference.
3. Use a bounded retry schedule.
4. Do not allow staff to initiate a duplicate payment without review.
5. Resolve pending payments during reconciliation.

For duplicate webhook events:

- Match the provider event ID
- Use database uniqueness
- Do not apply the payment twice
- Return an accepted response for the duplicate

## 9. Dashboard behavior

### Payment Transactions

Show a unified transaction ledger:

- Transaction ID
- Booking and guest
- Card, UPI, remote online, or cash method
- Amount
- Status
- Provider reference
- Terminal or channel
- Received date and time
- Staff member

Use live API data. Remove or clearly separate sample rows.

### EDC Payments

Show:

- Provider configuration status
- Connected terminal count
- Supported card, UPI, and remote capabilities
- Terminal identifier and location
- EDC transaction table
- Pending terminal payments
- Failed and cancelled attempts

### Cash Collections

Show:

- Cashier
- Shift
- Opening and closing balances
- Collected amount
- Receipt count
- Pending handovers
- Variance

### Outstanding Payments

Show:

- Booking or guest
- Invoice
- Paid amount
- Remaining balance
- Due date
- Status
- Payment or collection action

### Invoices

Show:

- Invoice number
- Tax details
- Grand total
- Paid amount
- Remaining balance
- Payment status
- Receipt and PDF actions

### Reports

Generate live reports for:

- Card collection
- UPI collection
- Remote online collection
- Cash collection
- Gross and refunded amounts
- Settled and pending amounts
- Terminal and cashier totals

The export should come from server-authorized data, not browser-generated sample data.

## 10. Walk-in booking integration

The existing walk-in booking modes are:

- `upi`
- `edc`
- `cash`
- `later`

The existing choice must be mapped to the final payment API.

Examples:

- `upi`: use QR or terminal UPI if the provider supports it.
- `edc`: use card at an EDC terminal.
- `cash`: create a manual cash receipt.
- `later`: do not create a confirmed payment and leave a balance due.

The booking should remain in a valid state while an advance payment is pending. A pending or failed payment must not appear as a confirmed payment.

## 11. Authorization

The existing payment and GST resource in the permission catalog should be supplemented with precise actions.

Recommended resources or actions:

- `payment_transactions.view/create/export`
- `edc_payments.view/initiate/refund`
- `cash_collections.view/create/approve`
- `invoices.view/create/update/delete/export`
- `outstanding_payments.view/update`
- `payment_config.view/update`
- `settlements.view/reconcile`
- `refunds.create/approve`

Hotel scope must apply to every payment API. A user must not read or change payments belonging to another hotel.

Refund approval may require a more privileged role than refund initiation.

## 12. Security requirements

- Use HTTPS in production.
- Keep provider credentials in server environment variables or an encrypted secret store.
- Never expose provider secret keys through Next.js public variables.
- Verify webhook signatures.
- Authenticate every staff API.
- Validate hotel scope and permissions.
- Store provider payloads only as necessary.
- Do not store card numbers, CVV, PIN, or full magnetic stripe data.
- Mask terminal and account identifiers in the interface.
- Use idempotency keys for initiation and refund requests.
- Log user, hotel, payment ID, provider ID, amount, and status change.
- Do not write secrets or complete provider payloads to logs.
- Apply rate limits to payment initiation and status lookup.
- Encrypt sensitive credential storage and rotate secrets after team changes.

## 13. Error and timeout handling

The system must distinguish:

- `pending`
- `succeeded`
- `failed`
- `cancelled`
- `timed_out`
- `unknown`

Suggested behavior:

- Pending: poll with a bounded schedule.
- Failed: show the provider error in a safe form.
- Cancelled: keep the attempt for audit and allow retry.
- Timeout: mark unknown locally and reconcile before a duplicate attempt.
- Refund: track provider and local statuses separately.
- Terminal offline: block automatic initiation and show a clear terminal status.

Do not tell staff that a payment succeeded until the provider result is verified.

## 14. Testing plan

### Adapter tests

- Terminal card support
- Terminal UPI support
- Remote capability validation
- Unsupported remote flow rejection
- Pending and terminal statuses
- Refund initiation

### API tests

- Payment initiation
- Authorization failure
- Wrong hotel access
- Invalid amount
- Idempotent duplicate initiation
- Status polling
- Webhook signature validation
- Duplicate webhook handling
- Refund validation
- Cash receipt creation

### Database tests

- Payment is created once
- Booking and invoice links remain correct
- Partial payments update the outstanding balance
- Full payments mark the invoice paid
- Refund reduces the settled amount correctly
- Hotel scoping is enforced

### End-to-end tests

Test:

- UPI success
- UPI failure
- Card success
- Card cancellation
- Terminal timeout
- Duplicate webhook
- Partial payment
- Full payment
- Refund
- Cash collection
- Pay later
- Settlement reconciliation
- No double-charge after retry

Use the provider sandbox for positive and negative cases. Do not test live card or UPI payments until production approval.

## 15. Deployment stages

### Stage 1: Provider selection

Collect:

- Provider and acquirer
- Terminal model
- Card and UPI support
- Remote support
- API/SDK documentation
- Sandbox credentials

Do not proceed as if every EDC terminal supports all features.

### Stage 2: Database and configuration

- Add payment and refund schemas
- Add provider configuration tables
- Add migrations
- Add encrypted credential storage or secret references
- Add indexes for provider references and idempotency keys

### Stage 3: Backend integration

- Implement provider adapter
- Implement payment service
- Implement APIs
- Implement webhook verification
- Implement reconciliation
- Implement refunds

### Stage 4: Dashboard integration

- Replace sample payment rows
- Connect payment, cash, invoice, and outstanding screens
- Show real statuses and references
- Add receipts and exports
- Add provider and terminal status

### Stage 5: Sandbox validation

- Run all success and failure scenarios
- Verify idempotency
- Verify duplicate notifications
- Verify hotel scope
- Verify permissions
- Verify refund and reconciliation behavior

### Stage 6: Production

- Configure production credentials
- Configure webhook IP or signature validation
- Register production webhook URLs
- Test with a low-value real payment
- Monitor logs and reconciliation
- Enable refunds only after approval

## 16. Input needed to continue

Before implementation can begin, provide:

1. EDC provider or acquiring bank name
2. Terminal model and count
3. Acquirer or merchant account type
4. API or SDK documentation
5. Sandbox credentials
6. Confirmation of card support
7. Confirmation of UPI and QR support
8. Confirmation of remote online payment support
9. Webhook or polling method
10. Refund method
11. Settlement and reconciliation file format

Credentials should be shared through the approved secret-storage or deployment process, not through chat or source files.

## 17. Final acceptance criteria

The integration is complete when:

- Staff can initiate supported terminal or online payments.
- Every attempt has an audit trail.
- Confirmed payments are saved only after provider verification.
- Duplicate attempts and webhook events do not create duplicate payments.
- Failed, cancelled, pending, and refunded states are visible.
- Cash and provider payments appear in one dashboard ledger.
- Booking and invoice balances update correctly.
- Outstanding balances decrease after confirmed payment.
- Refunds update the balance and reports correctly.
- Settlement totals can be reconciled against the provider.
- Hotel and permission checks prevent unauthorized access.
- No provider secret or card detail is stored or logged.
