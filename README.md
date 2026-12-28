# SynSphere-SynKode Assessment Portal

SynSphere Technologies Pvt Ltd's assessment platform, operated under SynKode Academy.

## Setup

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local`
3. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` is also supported), and `NEXT_PUBLIC_SITE_URL`. For local development, use exactly `http://localhost:3000` or `http://127.0.0.1:3000`. For deployed environments, use the portal's exact HTTPS origin (for example, `https://assess.example.com`); do not include a path, query, or fragment.
4. Apply the Supabase migrations in order:
   - `supabase/migrations/202612230001_initial_schema.sql`
   - `supabase/migrations/202612230002_dashboard_student_read_policies.sql`
   - `supabase/migrations/202612230003_student_test_access_code_workflow.sql`
   - `supabase/migrations/202612230004_question_bank_management.sql`
   - `supabase/migrations/202612230005_test_management.sql`
   - `supabase/migrations/202612230006_student_examination.sql`
   - `supabase/migrations/202612230007_results_management.sql`
   - `supabase/migrations/202612240001_reports_analytics.sql`
   - `supabase/migrations/202612240002_platform_settings_security.sql`
   - `supabase/migrations/202612270001_question_duplicate_validation.sql`
   - `supabase/migrations/202612270002_student_management.sql`
5. Run `npm run dev`

The dashboards query Supabase from server components using the authenticated user's RLS permissions; they do not require the service-role key. If another server-only operation uses `SUPABASE_SERVICE_ROLE_KEY`, keep it server-only and never add it to browser code.

To bootstrap the single Super Admin, create/confirm that user's Auth account and set the corresponding `profiles.role` to `super_admin` from the Supabase SQL Editor. Never grant a student permission to update their own role.

Student registration does not require a college access code and creates a student profile without a college assignment. A code is validated by server-side database functions only when a student starts a scheduled/published test. Successful starts atomically increment the code's usage count, link the code to the attempt, and assign its college only when the student's profile has no college. A student already assigned to another college cannot use the code.

Test Management adds a `test_colleges(test_id, college_id)` relationship and `tests.all_colleges` setting. The student test-start RPC checks the access-code college against that assignment, and student question/option reads are limited to eligible published tests. Test question marks are stored on `test_questions`; the test's total marks are calculated from those assignments. The migration adds the passing percentage field and protects test edits, status changes and draft deletion with Super Admin-only database functions. Tests with attempt history cannot have their configuration edited or be deleted; duplicate them to create a new draft.

The workflow migration renames the existing access-code registration-limit/count columns to `max_uses` and `usage_count`, adds `test_attempts.access_code_id`, and creates a protected Auth trigger for student profile creation. Apply it before using the updated registration or test-start pages.

The Question Bank uses the existing `questions` and `question_options` tables. Apply the question-bank migration to add an atomic Super Admin-only save function used by manual edits and Excel batch imports, then apply `202612270001_question_duplicate_validation.sql` to enable duplicate previews and database-side duplicate protection. Excel imports accept 50-500 question rows, show row-level validation, and allow valid rows to be imported while invalid rows are skipped. Students receive options only through `public_question_options`, which omits the correct-answer flag; question-management screens and Excel endpoints require a Super Admin profile.

In Test Management, database status `archived` is displayed as Inactive; the existing `test_status` enum is retained. Scheduled tests use the existing `scheduled` status and are validated against their start/end times when students verify a college access code.

The Test Management editor accepts scheduled start and end values in UTC.

The student examination uses the existing attempts, answers, and results tables. Apply the examination migration to require an authorized access-code attempt before student question reads, save and validate answers through owner-checked RPCs, enforce the database expiry time, and submit/evaluate each attempt idempotently. Correct-answer flags remain private during the exam.

Results Management stores maximum, positive, and negative mark snapshots at submission. Only Super Admin RPCs can approve/reject results or publish an approved result; these actions write audit-log entries. Students can select only their own results after a publication record exists. The result export and admin analytics require an authenticated Super Admin.

Reports & Analytics uses an authenticated Super Admin-only aggregate RPC for registration, test, college, and question performance summaries. Apply the reports migration after results management. Reports contain no student-level answer selections or correct-answer flags; Excel exports contain aggregated performance data. Native SVG/CSS charts are used because Recharts is not installed. No PDF dependency is installed, so PDF export is not included.

Platform Settings stores organization identity, contact details, public branding colors, and a logo path in an RLS-protected singleton settings row. The dashboard shell receives only sanitized public branding through `get_public_platform_branding`; the private settings row and contact details remain Super Admin-only. The security migration creates a public-read logo bucket restricted to image uploads and Super Admin writes when Supabase Storage is available. Administrative and student-profile changes are recorded by database triggers in the existing read-only audit log; access-code contents and answer-key values are not copied into audit metadata. Super Admin settings require a current-password check to change the Auth password. Inactive profiles are signed out and denied portal access by the login, proxy, and server-side profile guard.

Student Management uses the existing `profiles` and `colleges` tables. Apply `202612270002_student_management.sql` to add the Super Admin-checked `update_student_profile` RPC; it updates only student profile details, leaves email and role unchanged, and retains the existing audit trigger and RLS protections. Student exports are restricted to Super Admins and honor the directory search and filters.

Supabase email confirmation remains enabled. Registration and resend both build the exact `/auth/callback` redirect from `NEXT_PUBLIC_SITE_URL`; the callback rejects requests arriving at a different origin before exchanging the PKCE code or securely verifying an allowed email token hash through the SSR server client. Set Supabase Auth's Site URL to the deployed `NEXT_PUBLIC_SITE_URL` origin and add the matching `<origin>/auth/callback` URL to its allowed redirect URLs. For local development, allow the matching callback URL for whichever exact local origin is configured. Keep the confirmation template's Supabase confirmation URL (`{{ .ConfirmationURL }}`). Registration sends students to `/verify-email`, where resend is disabled for 60 seconds and Change Email restores only non-password registration details held temporarily in that tab's session storage.

For local verification, run `npx tsc --noEmit`, `npm run lint`, and `npm run build`. With Supabase configured, register without a code, confirm/sign in, and test valid, expired, inactive, exhausted, and mismatched-college codes, schedule windows, and repeat-attempt limits using seeded Supabase data.
