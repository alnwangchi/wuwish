-- Only for a fresh WuWish project. This migration creates empty, private tables.
begin;
create table public.products (
  id uuid primary key default gen_random_uuid(),
  legacy_image_id text unique not null,
  source_order integer unique not null,
  business_type text not null check (business_type='rent'),
  name text not null, title text, number text, content text,
  price_text text, legacy_status text, depot text, legacy_info jsonb not null,
  legacy_image_path text not null, storage_path text unique not null,
  mime_type text not null, size_bytes integer not null, sha256 text not null
);
create table public.banners (
  legacy_id text primary key, sort_order integer unique not null,
  image_alt text, legacy_created_at text, upload_time timestamptz,
  storage_path text unique not null, mime_type text not null,
  size_bytes integer not null, sha256 text not null
);
create table public.categories (slug text primary key);
create table public.product_categories (
  product_id uuid references public.products(id) not null,
  category_slug text references public.categories(slug) not null,
  position integer not null, primary key(product_id,position)
);
create index product_categories_by_slug on public.product_categories(category_slug,product_id);
alter table public.products enable row level security;
alter table public.banners enable row level security;
alter table public.categories enable row level security;
alter table public.product_categories enable row level security;
revoke all on public.products, public.banners, public.categories, public.product_categories from public,anon,authenticated,service_role;
grant select on public.products, public.banners, public.categories, public.product_categories to service_role;
commit;
