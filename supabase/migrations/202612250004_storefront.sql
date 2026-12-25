begin;
alter table public.products add column deleted_at timestamptz;
-- The public API exposes the same catalog fields as the store, never the import archive.
create function public.catalog_search(q jsonb) returns jsonb language sql stable security definer set search_path='' as $$
with config as (
  select least(100,greatest(1,coalesce((q->>'page_size')::int,25))) as lim,
    greatest(1,(q->>'page_number')::int) as pg,
    coalesce((q->>'is_random')::boolean,false) as rnd,
    coalesce((q->>'newest')::boolean,false) as newest
), matches as materialized (
  select p.legacy_image_id as image_id,p.storage_path as image_path,p.legacy_info as info,p.source_order
  from public.products p
  where p.deleted_at is null and (q->>'image_id' is null or p.legacy_image_id=q->>'image_id') and p.business_type='rent' and coalesce(nullif(q->>'business_type',''),'rent')='rent'
  and case when (q->>'is_search_bar')::boolean then
    exists(select 1 from unnest(array['name','title','number','depot']) f
      where nullif(q->>f,'') is not null and strpos(lower(p.legacy_info->>f),lower(q->>f))>0)
  else
    not exists(select 1 from unnest(array['name','title','number','depot','category']) f
      where nullif(q->>f,'') is not null and not (
        case when f='category' and q->>f='men-traditional-chinese'
        then coalesce(p.legacy_info->>f,'')=q->>f
        else strpos(lower(coalesce(p.legacy_info->>f,'')),lower(q->>f))>0 end))
  end
), candidates as (
  select m.*,row_number() over(order by case when c.newest then -source_order else source_order end) as seq
  from matches m cross join config c
  order by seq limit (select case when rnd then lim*2 else lim end from config)
  offset (select case when rnd then 0 else (pg-1)::bigint*lim end from config)
), picked as (
  select image_id,image_path,info from candidates
  order by case when (select rnd from config) then random() else seq::float8 end
  limit (select lim from config)
)
select jsonb_build_object('total_count',(select count(*) from matches),'results',coalesce((select jsonb_agg(picked) from picked),'[]'::jsonb))
$$;
create function public.catalog_banners() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_agg(jsonb_build_object('key',legacy_id,'order',sort_order,
    'imageAlt',image_alt,'image_path',storage_path) order by sort_order)
  from public.banners
$$;

create function public.catalog_visible(object_name text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.products where storage_path=object_name and deleted_at is null)
      or exists(select 1 from public.banners where storage_path=object_name)
$$;
revoke execute on function public.catalog_search(jsonb),public.catalog_banners(),public.catalog_visible(text) from public;
grant execute on function public.catalog_search(jsonb),public.catalog_banners(),public.catalog_visible(text) to anon,authenticated;
create policy catalog_download on storage.objects for select to anon,authenticated
  using (bucket_id='wuwish-rent-import' and public.catalog_visible(name));
create policy catalog_upload on storage.objects for insert to authenticated
  with check (bucket_id='wuwish-rent-import' and auth.jwt()->'app_metadata'->>'wuwish_admin'='true'
    and name ~ '^edits/[a-f0-9-]{36}/[a-f0-9]{64}\.(png|jpg|gif|webp)$');

-- Only use metadata from a new object. Never update or delete the original Storage files.
create function public.catalog_media(path text) returns jsonb language plpgsql security definer set search_path='' as $$
declare m jsonb;
begin
  select metadata into strict m from storage.objects
  where bucket_id='wuwish-rent-import' and name=path and path ~ '^edits/[a-f0-9-]{36}/[a-f0-9]{64}\.(png|jpg|gif|webp)$';
  if coalesce(m->>'mimetype','') not in ('image/jpeg','image/png','image/gif','image/webp')
    or coalesce((m->>'size')::int,0) not between 1 and 4194304 then raise exception 'invalid image'; end if;
  return jsonb_build_object('storage_path',path,'sha256',split_part(split_part(path,'/',3),'.',1),
    'size_bytes',(m->>'size')::int,'mime_type',m->>'mimetype');
end $$;
revoke execute on function public.catalog_media(text) from public,anon,authenticated;

create function public.catalog_write(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  p public.products%rowtype;
  item jsonb;
  media jsonb;
  ids text[];
  count_changed int;
  fields jsonb;
begin
  if (auth.jwt()->'app_metadata'->>'wuwish_admin') is distinct from 'true' then
    raise insufficient_privilege;
  end if;
  if action='banners' then
    lock table public.banners in share row exclusive mode;
    if jsonb_array_length(payload)<>7 or
      (select count(distinct b.legacy_id) from jsonb_array_elements(payload) x
        join public.banners b on b.legacy_id=x->>'key')<>7 then raise exception 'invalid banners'; end if;
    update public.banners set sort_order=sort_order+7;
    count_changed:=0;
    for item in select value from jsonb_array_elements(payload) loop
      count_changed:=count_changed+1;
      media:=case when item->>'path' is not null then public.catalog_media(item->>'path') end;
      update public.banners set sort_order=count_changed,
        storage_path=coalesce(media->>'storage_path',storage_path),
        mime_type=coalesce(media->>'mime_type',mime_type),
        size_bytes=coalesce((media->>'size_bytes')::int,size_bytes),
        sha256=coalesce(media->>'sha256',sha256),
        upload_time=case when media is null then upload_time else now() end
      where legacy_id=item->>'key';
    end loop;
    return public.catalog_banners();
  elsif action='delete' then
    ids:=array(select jsonb_array_elements_text(payload->'image_ids'));
    if cardinality(ids) not between 1 and 4485 then raise exception 'invalid ids'; end if;
    update public.products set deleted_at=now() where legacy_image_id=any(ids) and deleted_at is null;
    get diagnostics count_changed = row_count;
    if count_changed<>cardinality(ids) then raise exception 'stale selection'; end if;
    return jsonb_build_object('deleted',count_changed);
  elsif action='create' then
    lock table public.products in share row exclusive mode;
    p.id:=gen_random_uuid();
    p.legacy_image_id:=replace(gen_random_uuid()::text,'-','');
    select coalesce(max(source_order),0)+1 into p.source_order from public.products;
    p.business_type:='rent';
    p.legacy_info:='{"business_type":"rent","price":"","content":"","status":"","depot":"","number":""}';
  elsif action='update' then
    select * into strict p from public.products where legacy_image_id=payload->>'image_id' and deleted_at is null for update;
  else raise exception 'unknown operation';
  end if;
  select jsonb_object_agg(key,value) into fields from jsonb_each(payload->'info')
    where key in ('name','category','title','content','number','status','depot','price') and jsonb_typeof(value)='string';
  p.legacy_info:=p.legacy_info || coalesce(fields,'{}'::jsonb);
  p.name:=p.legacy_info->>'name';
  p.title:=p.legacy_info->>'title';
  p.number:=p.legacy_info->>'number';
  p.depot:=p.legacy_info->>'depot';
  p.content:=p.legacy_info->>'content';
  p.price_text:=p.legacy_info->>'price';
  p.legacy_status:=p.legacy_info->>'status';
  if coalesce(trim(p.name),'')='' or coalesce(trim(p.legacy_info->>'category'),'')='' then raise exception 'missing fields'; end if;
  if payload->>'path' is not null then
    media:=public.catalog_media(payload->>'path');
    p.storage_path:=media->>'storage_path';
    p.sha256:=media->>'sha256';
    p.size_bytes:=(media->>'size_bytes')::int;
    p.mime_type:=media->>'mime_type';
    p.legacy_image_path:='images/'||p.legacy_image_id||'.'||split_part(p.storage_path,'.',2);
  end if;
  insert into public.products select p.* on conflict(id) do update set
    name=excluded.name,title=excluded.title,number=excluded.number,depot=excluded.depot,
    content=excluded.content,price_text=excluded.price_text,legacy_status=excluded.legacy_status,
    legacy_info=excluded.legacy_info,legacy_image_path=excluded.legacy_image_path,
    storage_path=excluded.storage_path,sha256=excluded.sha256,size_bytes=excluded.size_bytes,mime_type=excluded.mime_type;
  delete from public.product_categories where product_id=p.id;
  insert into public.categories(slug) select distinct trim(c) from unnest(string_to_array(p.legacy_info->>'category',',')) c
    where trim(c)<>'' on conflict do nothing;
  insert into public.product_categories(product_id,category_slug,position)
    select p.id,trim(c),n from unnest(string_to_array(p.legacy_info->>'category',',')) with ordinality as t(c,n)
    where trim(c)<>'';
  return jsonb_build_object('image_id',p.legacy_image_id);
end $$;
revoke execute on function public.catalog_write(text,jsonb) from public,anon;
grant execute on function public.catalog_write(text,jsonb) to authenticated;
commit;
select public.catalog_search('{}')->>'total_count' as rentals,jsonb_array_length(public.catalog_banners()) as banners,
  has_function_privilege('anon','public.catalog_write(text,jsonb)','execute') as anonymous_write;
