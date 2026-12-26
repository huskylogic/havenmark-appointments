# Havenmark Appointments

Online booking that asks your questions first. Next.js, Supabase and Google Calendar.

## Logins

- **Yours:** real bookings, and your Google Calendar if you connect it.
- **Demo:** a second account. Sign in, open Settings, and press **Make this a demo account**. It fills with one of three made-up businesses. Load it again any time to start fresh. Demo accounts can't connect to Google.

Accounts can't see each other's data.

## Put it online

1. **Supabase:** make a project and run the files in `supabase/migrations` in order in the SQL editor (check the site address in `0004`). Under Authentication, turn off "Confirm email".
2. **Vercel:** import this repository and add the values listed in `.env.example`. Make `TOKEN_KEY` with `openssl rand -base64 32` and keep a copy. If it changes, Google has to be connected again.
3. Create your account and the demo account in the app. Then turn off "Allow new users to sign up" in Supabase, so strangers can't make accounts.

## Google Calendar

1. In Google Cloud, signed in with your Workspace account, make a project and enable the **Google Calendar API**.
2. Set up the OAuth consent screen with audience **Internal**. That skips Google's review, and works only for people in your Workspace.
3. Create an OAuth client of type **Web application** with this redirect address: `https://booking.havenmarksoftware.com/connect/google/callback`
4. Put the client ID and secret in Vercel and redeploy. Then use **Integrations > Connect Google Calendar**.

Before customers outside your Workspace can connect, the audience has to be **External** and the app has to pass Google's verification.

## Email reminders

1. In Resend, add your domain and the DNS records it shows.
2. Make an API key that can only send email. Put it in Vercel as `RESEND_API_KEY`, with `EMAIL_FROM` set to an address at that domain.
3. The timer in `0004_reminder_timer.sql` asks the site every five minutes to send what is due.

## Zoom

1. In the Zoom App Marketplace, make a **General app** that is **user-managed**.
2. Redirect address: `https://booking.havenmarksoftware.com/connect/zoom/callback`
3. Scopes: `meeting:write:meeting`, `meeting:update:meeting`, `meeting:delete:meeting`, `user:read:user`
4. Put the client ID and secret in Vercel. Until Zoom reviews the app, only people on your own Zoom account can connect.
5. Zoom stays hidden unless it is turned on for an account: `update workspaces set zoom = true where id = '...';`

## Good to know

- If Google can't be reached, the booking page shows no times, so nobody books over something it couldn't see.
- Changes you make in Google Calendar are picked up when you open the Bookings page.
- Without Google connected, clients get no confirmation email. They see a page with their details and a private link to change or cancel.
- The Google and Zoom sign-ins are encrypted before they are saved.

## Work on it

`npm install`, copy `.env.example` to `.env.local`, then `npm run dev`. Checks: `npm test`, `npm run typecheck`, `npm run lint`.
