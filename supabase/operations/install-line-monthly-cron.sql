-- Run explicitly only after the migration, Edge Functions deployment,
-- secret configuration, and the legacy scheduler handoff.
-- Leave notifications disabled until the operator chooses a starting period.
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$
begin
  if current_setting('cron.timezone', true) not in ('UTC', 'GMT', 'Etc/UTC')
    or current_setting('cron.timezone', true) is null then
    raise exception 'Review pg_cron timezone before installing';
  end if;
  if (select count(*) from vault.decrypted_secrets
      where name in ('wuwish_line_cron_url','wuwish_line_cron_secret')) <> 2 then
    raise exception 'Configure the two required Vault secrets first';
  end if;
end $$;

-- Taipei 02/06/10/14/18/22, all months. The outbox only generates
-- periods when their actual calendar month-end at 10:00 has passed.
select cron.schedule('wuwish-line-monthly', '0 2,6,10,14,18,22 * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'wuwish_line_cron_url'),
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'wuwish_line_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 100000
  )
  where exists(select 1 from wuwish_notify.settings where singleton and enabled)
$job$);
