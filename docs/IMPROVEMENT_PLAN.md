# Ledgr Product Improvement & Competitive Roadmap

Researched against top digital cashbooks, Indian MSME khata apps, and modern accounting tools (**CashBook (Microsoft Store / Android)**, **Khatabook**, **OkCredit**, **Vyapar**, **Zoho Books**, **Wave**, and **Money Manager**).

---

## 1. Benchmark Summary: Where Ledgr Stands Today

| Capability                                 | Paper / Excel  | CashBook / Khatabook | Vyapar / Zoho Books       | Ledgr (Current)                              |
| :----------------------------------------- | :------------- | :------------------- | :------------------------ | :------------------------------------------- |
| Exact integer money math                   | Error-prone    | Yes                  | Yes                       | **Yes (`paise` bigint + safe UI math)**      |
| Immutable void-only ledger & Audit Log     | No             | Partial              | Audit trail on paid plans | **Yes (`audit_log` + void triggers)**        |
| Physical Cash Day-Close & Note Counter     | Manual         | Note counter in Pro  | Basic                     | **Yes (variance + INR note counter)**        |
| Multi-Account (Cash, UPI, Bank, Transfers) | Manual columns | Multiple books       | Full COA                  | **Yes (`create_transfer` atomic RPC)**       |
| Party / Khata Ledger + WhatsApp + PDF      | Paper khata    | Core strength        | Credit ledger             | **Yes (Udhar + Settlement + Statement PDF)** |
| Smart Excel Importer + Batch Undo          | N/A            | Basic CSV            | Tally/Excel import        | **Yes (validation warnings + 1-click undo)** |
| Executive Branded PDF & Excel Exports      | Manual         | Branded PDF / Excel  | Full statutory            | **Yes (`pdfmake` + `exceljs` formatted)**    |
| Offline Quick-Add PWA Queue                | Offline file   | Offline-first SQLite | Desktop sync              | **Yes (PWA shell + UUID auto-sync queue)**   |

---

## 2. High-Impact Improvements & Features to Add Next

### P0 — Highest Value for Daily Shop / Business Speed

1. **Bill & Receipt Photo Attachments (`Supabase Storage`)**
   - _Inspired by:_ Wave, Money Manager, CashBook.
   - _What:_ Optional "Attach Bill / UPI Screenshot" on Quick-Add and Transaction Edit, stored in a private RLS-protected Supabase Storage bucket (`workspace_id/<txn_id>.jpg`), previewable inline in a lightbox modal and linked in Audit/Day Book views.
2. **UPI Payment QR / Deep-Link Collection & WhatsApp Reminder Templates**
   - _Inspired by:_ Khatabook & OkCredit.
   - _What:_ Store workspace UPI ID (`merchant_vpa`) once in Settings. On Party Detail, add a **"Request Payment via WhatsApp"** action with customizable polite reminder templates + scannable UPI QR (`upi://pay?pa=...&am=...`) for the exact outstanding balance.
3. **Recurring Entries & Scheduled Bills (`Rent, Salary, EMI, Subscriptions`)**
   - _Inspired by:_ CashBook (MS Store), Zoho Books.
   - _What:_ Save frequent fixed expenses/income templates with a due day of month and get a **"1-Click Record Due Entries"** banner on the Overview & Daily Book pages (still append-only, explicitly confirmed by user).
4. **Command Palette (`Ctrl+K` / `Cmd+K`) & Saved Filter Presets**
   - _Inspired by:_ Modern SaaS finance tools & power-user MS Store desktop tools.
   - _What:_ We already reserved `COMMAND_PALETTE: 'k'` in constants — wire a quick `Ctrl+K` modal to jump across pages, search parties, jump to a specific date's Daily Book, or trigger Quick-Add / Transfer without touching the mouse.

### P1 — Stronger Financial Clarity & Month-End Accounting

5. **Category Budgets & Unusual Spend Alerts**
   - _Inspired by:_ Money Manager & Zoho Books.
   - _What:_ Set optional monthly caps per Expense category (e.g., Tea/Office Supplies, Transport, Petty Cash) and show subtle progress bars on the Dashboard with amber warning indicators at 80% / 100%.
6. **Party Aging & Settlement Reminders Dashboard Widget**
   - _Inspired by:_ Wave & Zoho Books Aged Receivables, Khatabook.
   - _What:_ Highlight overdue parties (`> 7 days`, `> 30 days` since last payment) directly on the Overview dashboard so receivables don't go stale.
7. **Monthly Book Archive & One-Click CA Accountant Bundle (`.zip`)**
   - _Inspired by:_ CashBook (MS Store) & Vyapar CA reports.
   - _What:_ Lock past closed months and export a single `.zip` containing Monthly Transactions `.xlsx`, Daily Book closing `.pdf`, and Category Summary `.pdf` formatted for Chartered Accountants.
8. **Project / Site Tags (`Cost Centers` without creating extra accounts)**
   - _Inspired by:_ Zoho Books Reporting Tags & CashBook multi-books.
   - _What:_ Lightweight optional `tags[]` on transactions (e.g., `Branch A`, `Festival Event`, `Renovation`) with a tag filter on Transactions & Overview charts.

### P2 — Smart Automation & Native Mobile (`apps/mobile`)

9. **Natural-Language / Voice Quick Entry & Smart Auto-Categorization**
   - _Inspired by:_ CashBook AI & Khatabook Voice.
   - _What:_ Quick parser bar (`"500 tea cash"` -> Amount `₹500`, Category `Tea/Snacks`, Account `Cash`, Direction `out`) plus auto-suggesting Category & Party from previous matching Notes.
10. **Bank / UPI CSV Statement Reconciliation Helper**
    - _Inspired by:_ Wave & Zoho Books bank feeds.
    - _What:_ Side-by-side import matcher comparing HDFC/SBI/ICICI CSV rows against existing Ledgr bank entries to flag unrecorded bank charges, interest, or duplicate entries before committing.
11. **React Native (Expo) Mobile App + Biometric Lock (`docs/MOBILE_PLAN.md`)**
    - _Inspired by:_ OkCredit / Money Manager mobile UX.
    - _What:_ Native Android & iOS companion reusing `@ledgr/shared` with Face ID / fingerprint resume lock, native WhatsApp intent sharing, and offline SQLite queue.
