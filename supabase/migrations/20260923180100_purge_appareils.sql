-- Un jeton meurt avec l'application : désinstallation, restauration, refus des
-- notifications. Expo le signale alors par « DeviceNotRegistered ». Sans ce
-- ménage, on écrit indéfiniment vers des appareils qui n'écoutent plus.

create or replace function public.purger_appareils_invalides()
returns integer
language plpgsql
security definer
set search_path = public, net
as $$
declare
  nb integer := 0;
begin
  with morts as (
    select distinct (element -> 'details' ->> 'expoPushToken') as jeton
    from net._http_response r,
         lateral jsonb_array_elements((r.content::jsonb) -> 'data') as element
    where r.created > now() - interval '2 hours'
      and r.status_code = 200
      and r.content like '%DeviceNotRegistered%'
      and element -> 'details' ->> 'error' = 'DeviceNotRegistered'
  )
  delete from public.appareils a
  using morts m
  where a.jeton = m.jeton;

  get diagnostics nb = row_count;
  return nb;
exception
  -- Une réponse non-JSON ne doit pas faire tomber la tâche planifiée.
  when others then
    return 0;
end;
$$;

revoke all on function public.purger_appareils_invalides() from public, anon, authenticated;

select cron.schedule(
  'purger-appareils-invalides',
  '20 * * * *',
  $$select public.purger_appareils_invalides()$$
);
