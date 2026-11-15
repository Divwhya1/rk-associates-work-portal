# RK ASSOCIATES — Work Management Portal

A Next.js + Supabase starter application for a single-admin company work portal.

## Included
- Professional responsive login and dashboard UI
- Personal-email magic-link sign-in
- Admin and employee role-aware navigation
- Admin task creation and assignment
- Employee task status/progress updates
- Overview metrics, overdue view, team directory
- Supabase schema and initial row-level security policies

## Important status
This is an implementation starter, not a deployed or production-certified service.
It requires a Supabase project, email configuration, account invitations, security review,
and hosting deployment before real employees should use it.

## Requirements
- Node.js 20+
- A Supabase project
- A hosting account such as Vercel

## Local setup
1. Extract this ZIP.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Add your Supabase Project URL and publishable/anon key.
5. In Supabase SQL Editor, run `supabase/schema.sql`.
6. In Supabase Authentication settings:
   - Disable public sign-ups.
   - Configure an email provider/SMTP sender.
   - Set the local and production redirect URLs.
7. Invite the administrator and employees through Supabase Auth.
8. Create matching `profiles` rows for each invited auth user.
   - The administrator's profile must have role `admin`.
   - All employee profiles must have role `employee`.
   - Keep only one active admin profile.
9. Run `npm run dev` and open http://localhost:3000.

## Deploy
1. Push the project to a private Git repository.
2. Import it into Vercel.
3. Add the two environment variables from `.env.example`.
4. Add the deployed URL to Supabase Auth redirect URL allow-list.
5. Test with one admin and one employee before inviting the full team.

## Email notifications
The current starter uses email magic links for sign-in. Task deadline and assignment
notification delivery still needs an email provider (for example Resend) and server-side
notification jobs/Edge Functions. Do not put an email provider secret in browser code.

## Production hardening required before real use
- Enforce employee-editable task columns at database/RPC level; do not rely only on UI.
- Add validated server-side invitation flow for the single admin.
- Add task comments/remarks UI and attachment storage policies.
- Add automated deadline reminders and weekly email report jobs.
- Add audit log for task changes and admin actions.
- Configure backups, retention, rate limits and SMTP deliverability.
- Review RLS policies and run security tests.
- Set up a verified company sender address and domain.

## Suggested initial roles
- One admin: the company owner/administrator.
- Employees: invited personal email addresses, employee role.
