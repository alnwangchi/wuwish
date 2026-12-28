begin;
create function public.admin_product_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if (auth.jwt()->'app_metadata'->'wuwish_admin') is distinct from 'true'::jsonb then
    raise insufficient_privilege;
  end if;
  return (
    with active as materialized (
      select id from public.products where business_type = 'rent' and deleted_at is null
    ), membership as materialized (
      select distinct c.product_id, c.category_slug
      from public.product_categories c join active a on a.id = c.product_id
    )
    select jsonb_build_object(
      'total', (select count(*) from active),
      'multiple', (select count(*) from (
        select product_id from membership group by product_id having count(*) > 1
      ) m),
      'categories', coalesce((
        select jsonb_object_agg(category_slug, n) from (
          select category_slug, count(*) n from membership group by category_slug
        ) counts
      ), '{}'::jsonb)
    )
  );
end $$;
revoke execute on function public.admin_product_stats() from public, anon;
grant execute on function public.admin_product_stats() to authenticated;
commit;
