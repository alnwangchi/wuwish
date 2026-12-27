-- Narrow the temporary position shift to the seven validated slots.
-- Keep safe updates enabled and preserve the existing function grants.
do $fix$
declare
  src text := pg_get_functiondef('public.catalog_write(text,jsonb)'::regprocedure);
  old_sql text := 'update public.banners set sort_order=sort_order+7;';
  new_sql text := $shift$update public.banners as b set sort_order=b.sort_order+7
    where b.legacy_id in (select slot->>'key' from jsonb_array_elements(payload) as slots(slot));$shift$;
begin
  if strpos(src, new_sql) > 0 then return; end if;
  if array_length(string_to_array(src, old_sql), 1) <> 2 then
    raise exception 'Unexpected catalog_write definition. Inspect the deployed function.';
  end if;
  execute replace(src, old_sql, new_sql);
end
$fix$;
