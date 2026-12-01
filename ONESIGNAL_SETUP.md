# OneSignal assignment notifications

App ID: 13d8e889-76ab-4ffa-b287-dc7e254f3900

1. In OneSignal configure Web Push with the exact production site origin (HTTPS), choose Custom Code, disable automatic permission prompts, and use the included root service worker.
2. Generate the Identity Verification private key (ES256 PEM) under Settings > Keys & IDs > Identity Verification, and add it in Vercel environment variables as ONESIGNAL_IDENTITY_PRIVATE_KEY. Never commit the key.
3. Generate an App API key and store it in Vercel as ONESIGNAL_APP_API_KEY. Do not use NEXT_PUBLIC_ prefixes for either secret.
4. Deploy this branch with the secrets, but leave ONESIGNAL_PUSH_ENABLED unset. Verify the SDK can initialize and log in with the signed JWT on the intended site origin.
5. Turn on Token Identity Verification in OneSignal; ensure it is enforced before sending alerts. Then set ONESIGNAL_PUSH_ENABLED=true in Vercel and redeploy.
6. Employee signs in and clicks Enable alerts, grants browser permission. Admin creates a test task for that employee. Verify only the assigned employee receives a notification. Test logout, sign-in, account switching, denial of permission, and notification clicks.
7. Test that an employee cannot call the admin-only task route and that task creation still works if OneSignal rejects delivery.

This branch sends generic new-task notifications from the authenticated server-side task creation route. It does not send alerts for tasks inserted outside the portal, retry failed deliveries, or implement deadline/status alerts yet. A database outbox and scheduled worker are future work. An accepted request is not proof of device delivery. No database schema migration is needed for this change. On iOS web push requires an installed Home Screen web app and supported browser/OS setup. No sensitive task details are included in push messages.
