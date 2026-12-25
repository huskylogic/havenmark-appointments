-- Every five minutes, ask the site to send whatever reminders are due. The address can
-- be called by anyone, but it only sends what is due, once, and says nothing back.
-- Change the address here if the site moves.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('send-reminders', '*/5 * * * *',
  $$select net.http_post(url := 'https://booking.havenmarksoftware.com/api/reminders', timeout_milliseconds := 30000)$$);
