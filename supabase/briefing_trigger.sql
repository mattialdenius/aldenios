-- Zuverlässiger Wecker für das Morgenbriefing (in Supabase bereits angewendet, 2026-12-20).
-- GitHub startet geplante Workflows in diesem Repo kaum (am 19.12. lief 1 von ~20 Zeitplänen).
-- Darum stößt Supabase (pg_cron + pg_net) den Workflow alle 15 Minuten am Morgen an.
-- Benötigt im Vault das Secret 'github_briefing_pat' (siehe SETUP.md, Abschnitt 5).
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.trigger_briefing()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  pat text;
begin
  select decrypted_secret into pat from vault.decrypted_secrets where name = 'github_briefing_pat' limit 1;
  if pat is null or pat = '' then
    raise notice 'github_briefing_pat fehlt im Vault';
    return;
  end if;
  perform net.http_post(
    url := 'https://api.github.com/repos/mattialdenius/aldenios/actions/workflows/briefing.yml/dispatches',
    body := '{"ref":"main","inputs":{"force":false}}'::jsonb,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || pat,
      'Accept', 'application/vnd.github+json',
      'User-Agent', 'aldenios-briefing',
      'Content-Type', 'application/json'
    )
  );
end;
$$;

revoke all on function public.trigger_briefing() from public, anon, authenticated;

select cron.schedule('briefing-dispatch', '0,15,30,45 4-8 * * *', $$select public.trigger_briefing()$$);

-- Prüfen, ob die Aufrufe bei GitHub ankommen (204 = ok):
--   select created, status_code, content from net._http_response order by created desc limit 5;
