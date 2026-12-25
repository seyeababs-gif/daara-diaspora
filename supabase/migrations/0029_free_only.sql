-- Pour l'instant, tout est gratuit sur Alkabirou : un cours est toujours enregistré gratuit.
-- Le jour où le paiement en ligne existe : drop trigger offers_free_only on public.offers;
create or replace function public.offers_free_only() returns trigger language plpgsql set search_path = public as $$
begin
  new.free := true;
  new.price_hour := 0;
  return new;
end $$;
drop trigger if exists offers_free_only on public.offers;
create trigger offers_free_only before insert or update on public.offers for each row execute function public.offers_free_only();
