-- =========================================================
-- Depo · Notifications fixes + diagnostics
--  • Push for new chat messages (when the person isn't in the app)
--  • Remember the last push result per device (shown in Settings → Notifications → Diagnostics)
--  • push_diagnostics(): is the server side set up? (Vault secret, cron job, recent calls)
-- Run AFTER 0015. Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Last result per device
alter table public.push_subscriptions add column if not exists last_success_at timestamptz;
alter table public.push_subscriptions add column if not exists last_error text;
alter table public.push_subscriptions add column if not exists updated_at timestamptz not null default now();

grant usage on schema public to anon, authenticated, service_role;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;
alter table public.push_subscriptions enable row level security;

-- Saving the same device again keeps its history (and moves it to me if another account used it)
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not logged in'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, updated_at = now(),
        last_error = case when public.push_subscriptions.user_id = excluded.user_id then public.push_subscriptions.last_error end;
end $$;
revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated, service_role;

-- 2. New chat message → push to the other members (the Edge Function skips people who have the app open)
create or replace function public.messages_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_push('message', new.id);
  return new;
end $$;
drop trigger if exists messages_notify on public.messages;
create trigger messages_notify
  after insert on public.messages
  for each row execute function public.messages_notify();
revoke execute on function public.messages_notify() from public, anon, authenticated;

-- 3. Server-side checks for the Diagnostics screen. Returns only yes/no and status codes (never secrets).
create or replace function public.push_diagnostics() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_out jsonb := '{}'::jsonb;
begin
  if auth.uid() is null then raise exception 'Not logged in'; end if;

  v_out := v_out || jsonb_build_object('my_devices',
    (select count(*) from public.push_subscriptions where user_id = auth.uid()));

  begin
    v_out := v_out || jsonb_build_object('vault_secret',
      exists (select 1 from vault.decrypted_secrets where name = 'depo_cron_secret' and coalesce(decrypted_secret, '') <> ''));
  exception when others then v_out := v_out || jsonb_build_object('vault_secret', null);
  end;

  begin
    v_out := v_out || jsonb_build_object('cron_job',
      exists (select 1 from cron.job where jobname = 'depo-send-reminders' and active));
    v_out := v_out || jsonb_build_object('cron_last_run', (
      select jsonb_build_object('status', d.status, 'at', d.start_time)
      from cron.job_run_details d join cron.job j on j.jobid = d.jobid
      where j.jobname = 'depo-send-reminders'
      order by d.start_time desc limit 1));
  exception when others then v_out := v_out || jsonb_build_object('cron_job', null);
  end;

  -- Recent calls from the database to the Edge Functions (status code only)
  begin
    v_out := v_out || jsonb_build_object('recent_calls', (
      select coalesce(jsonb_agg(jsonb_build_object('status', r.status_code, 'timed_out', r.timed_out, 'error', left(r.error_msg, 120), 'at', r.created) order by r.created desc), '[]'::jsonb)
      from (select * from net._http_response order by created desc limit 5) r));
  exception when others then v_out := v_out || jsonb_build_object('recent_calls', null);
  end;

  return v_out;
end $$;
revoke execute on function public.push_diagnostics() from public, anon;
grant execute on function public.push_diagnostics() to authenticated, service_role;
