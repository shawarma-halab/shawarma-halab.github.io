-- شاورما حلب — Supabase schema
-- شغّل الملف كامل مرة واحدة في Supabase Dashboard > SQL Editor.
-- آمن للتشغيل مرة تانية: الإنشاءات والسياسات والبيانات الأولية idempotent قدر الإمكان،
-- والبيانات الأولية لا تكتب فوق تعديلات الأسعار/التوفر الموجودة.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  phone text not null default '',
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.branches (
  id text primary key,
  name text not null,
  address text not null default '',
  phones text not null default '',
  whatsapp text not null default '',
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id text primary key,
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id text primary key,
  category_id text not null references public.categories(id) on delete restrict,
  name text not null,
  description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  variants jsonb not null default '[]'::jsonb check (jsonb_typeof(variants) = 'array'),
  is_available boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.addons (
  id text primary key,
  name text not null,
  price numeric(10,2) not null check (price >= 0),
  is_available boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'البيت',
  city text not null default '',
  area text not null default '',
  street text not null default '',
  building text not null default '',
  floor text not null default '',
  apartment text not null default '',
  landmark text not null default '',
  phone text not null default '',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  branch_id text not null references public.branches(id) on delete restrict,
  fulfillment_type text not null check (fulfillment_type in ('delivery','pickup')),
  status text not null default 'new' check (status in ('new','accepted','preparing','on_the_way','ready','delivered','cancelled')),
  customer_name text not null default '',
  customer_phone text not null default '',
  customer_email text not null default '',
  address_id uuid references public.addresses(id) on delete set null,
  address_snapshot jsonb,
  notes text not null default '',
  subtotal numeric(10,2) not null check (subtotal >= 0),
  delivery_fee numeric(10,2) not null default 0 check (delivery_fee >= 0),
  total numeric(10,2) not null check (total >= 0),
  payment_method text not null default 'cash_on_delivery' check (payment_method = 'cash_on_delivery'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id text references public.menu_items(id) on delete set null,
  item_name text not null,
  variant_id text,
  variant_label text,
  unit_price numeric(10,2) not null check (unit_price >= 0),
  quantity int not null check (quantity between 1 and 50),
  addons jsonb not null default '[]'::jsonb check (jsonb_typeof(addons) = 'array'),
  notes text not null default '',
  line_total numeric(10,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_menu_items_category on public.menu_items(category_id, sort_order);
create index if not exists idx_addresses_user on public.addresses(user_id);
create index if not exists idx_orders_user_created on public.orders(user_id, created_at desc);
create index if not exists idx_orders_status_created on public.orders(status, created_at desc);
create index if not exists idx_order_items_order on public.order_items(order_id);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','branches','categories','menu_items','addons','addresses','orders','settings']
  loop
    execute format('drop trigger if exists trg_%s_updated_at on public.%I', t, t);
    execute format('create trigger trg_%s_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    'customer'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end,
        phone = case when public.profiles.phone = '' then excluded.phone else public.profiles.phone end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.branches enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.addons enable row level security;
alter table public.addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.settings enable row level security;

-- Grants: RLS is the real gate. No service_role key is ever used by the website.
grant select on public.branches, public.categories, public.menu_items, public.addons, public.settings to anon, authenticated;
grant select, insert, update, delete on public.branches, public.categories, public.menu_items, public.addons, public.settings to authenticated;
grant select on public.profiles, public.orders, public.order_items to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant select, insert, update, delete on public.addresses to authenticated;
grant update (status) on public.orders to authenticated;
revoke insert, update, delete on public.order_items from anon, authenticated;
revoke insert, delete on public.orders from anon, authenticated;

-- Policies (drop first so the file can be re-run)
drop policy if exists "branches public read" on public.branches;
drop policy if exists "branches admin write" on public.branches;
create policy "branches public read" on public.branches for select using (is_active or public.is_admin());
create policy "branches admin write" on public.branches for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "categories public read" on public.categories;
drop policy if exists "categories admin write" on public.categories;
create policy "categories public read" on public.categories for select using (true);
create policy "categories admin write" on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "menu public read" on public.menu_items;
drop policy if exists "menu admin write" on public.menu_items;
create policy "menu public read" on public.menu_items for select using (is_available or public.is_admin());
create policy "menu admin write" on public.menu_items for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "addons public read" on public.addons;
drop policy if exists "addons admin write" on public.addons;
create policy "addons public read" on public.addons for select using (is_available or public.is_admin());
create policy "addons admin write" on public.addons for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "settings public read" on public.settings;
drop policy if exists "settings admin write" on public.settings;
create policy "settings public read" on public.settings for select using (true);
create policy "settings admin write" on public.settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "profiles own or admin read" on public.profiles;
drop policy if exists "profiles own update" on public.profiles;
create policy "profiles own or admin read" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profiles own update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "addresses own all" on public.addresses;
drop policy if exists "addresses admin read" on public.addresses;
create policy "addresses own all" on public.addresses for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "addresses admin read" on public.addresses for select to authenticated using (public.is_admin());

drop policy if exists "orders own or admin read" on public.orders;
drop policy if exists "orders admin update" on public.orders;
create policy "orders own or admin read" on public.orders for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "orders admin update" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "order items own or admin read" on public.order_items;
create policy "order items own or admin read" on public.order_items for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_items.order_id and (o.user_id = auth.uid() or public.is_admin())
  ));

-- Create an order. Prices are always read from the database; client-sent prices are ignored.
create or replace function public.place_order(
  p_branch_id text,
  p_fulfillment_type text,
  p_address_id uuid,
  p_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_address public.addresses%rowtype;
  v_item jsonb;
  v_menu public.menu_items%rowtype;
  v_variant jsonb;
  v_addon_id text;
  v_addon public.addons%rowtype;
  v_addons jsonb;
  v_quantity int;
  v_unit_price numeric(10,2);
  v_line_total numeric(10,2);
  v_subtotal numeric(10,2) := 0;
  v_delivery_fee numeric(10,2) := 0;
  v_total numeric(10,2) := 0;
  v_order_id uuid;
  v_lines jsonb := '[]'::jsonb;
  v_ordering_open boolean := true;
begin
  if v_user_id is null then
    raise exception 'لازم تسجل دخول الأول';
  end if;

  select * into v_profile from public.profiles where id = v_user_id;
  if not found then
    raise exception 'حساب العميل مش جاهز، سجل خروج ودخول تاني';
  end if;
  if coalesce(trim(v_profile.full_name), '') = '' or coalesce(trim(v_profile.phone), '') = '' then
    raise exception 'كمّل الاسم ورقم الموبايل في حسابك الأول';
  end if;

  select coalesce((value #>> '{}')::boolean, true) into v_ordering_open
  from public.settings where key = 'ordering_open';
  if not coalesce(v_ordering_open, true) then
    raise exception 'استقبال الطلبات مقفول حاليًا';
  end if;

  if p_fulfillment_type not in ('delivery','pickup') then
    raise exception 'نوع الطلب غير صحيح';
  end if;
  if not exists (select 1 from public.branches where id = p_branch_id and is_active) then
    raise exception 'الفرع غير متاح';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception 'السلة فاضية أو كبيرة زيادة';
  end if;

  if p_fulfillment_type = 'delivery' then
    if p_address_id is null then
      raise exception 'اختار عنوان التوصيل';
    end if;
    select * into v_address from public.addresses where id = p_address_id and user_id = v_user_id;
    if not found then
      raise exception 'عنوان التوصيل غير صحيح';
    end if;
    select coalesce((zone ->> 'fee')::numeric, 0) into v_delivery_fee
    from public.settings s, jsonb_array_elements(s.value) zone
    where s.key = 'delivery_zones' and zone ->> 'name' = v_address.area
    limit 1;
    if v_delivery_fee is null then
      select coalesce((value #>> '{}')::numeric, 0) into v_delivery_fee
      from public.settings where key = 'delivery_fee';
    end if;
    v_delivery_fee := coalesce(v_delivery_fee, 0);
  else
    p_address_id := null;
    v_delivery_fee := 0;
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_quantity := coalesce((v_item ->> 'quantity')::int, 0);
    if v_quantity < 1 or v_quantity > 50 then
      raise exception 'كمية غير صحيحة';
    end if;

    select * into v_menu from public.menu_items
    where id = v_item ->> 'menu_item_id' and is_available
    for share;
    if not found then
      raise exception 'في صنف غير متاح حاليًا';
    end if;

    v_variant := null;
    if jsonb_array_length(v_menu.variants) > 0 then
      select elem into v_variant
      from jsonb_array_elements(v_menu.variants) elem
      where elem ->> 'id' = v_item ->> 'variant_id'
      limit 1;
      if v_variant is null then
        raise exception 'اختار حجم/اختيار صحيح لصنف %', v_menu.name;
      end if;
      v_unit_price := (v_variant ->> 'price')::numeric;
    else
      v_unit_price := v_menu.price;
    end if;

    v_addons := '[]'::jsonb;
    if v_item ? 'addon_ids' and jsonb_typeof(v_item -> 'addon_ids') = 'array' then
      if jsonb_array_length(v_item -> 'addon_ids') > 20 then
        raise exception 'إضافات كتير زيادة';
      end if;
      for v_addon_id in select distinct value #>> '{}' from jsonb_array_elements(v_item -> 'addon_ids')
      loop
        select * into v_addon from public.addons where id = v_addon_id and is_available for share;
        if not found then
          raise exception 'في إضافة غير متاحة حاليًا';
        end if;
        v_unit_price := v_unit_price + v_addon.price;
        v_addons := v_addons || jsonb_build_object('id', v_addon.id, 'name', v_addon.name, 'price', v_addon.price);
      end loop;
    end if;

    v_line_total := round(v_unit_price * v_quantity, 2);
    v_subtotal := v_subtotal + v_line_total;
    v_lines := v_lines || jsonb_build_object(
      'menu_item_id', v_menu.id,
      'item_name', v_menu.name,
      'variant_id', v_variant ->> 'id',
      'variant_label', v_variant ->> 'label',
      'unit_price', v_unit_price,
      'quantity', v_quantity,
      'addons', v_addons,
      'notes', left(coalesce(v_item ->> 'notes', ''), 300),
      'line_total', v_line_total
    );
  end loop;

  v_total := round(v_subtotal + v_delivery_fee, 2);

  insert into public.orders (
    user_id, branch_id, fulfillment_type, status, customer_name, customer_phone, customer_email,
    address_id, address_snapshot, notes, subtotal, delivery_fee, total, payment_method
  ) values (
    v_user_id, p_branch_id, p_fulfillment_type, 'new', v_profile.full_name, v_profile.phone, coalesce(v_profile.email, ''),
    p_address_id,
    case when p_fulfillment_type = 'delivery' then to_jsonb(v_address) - 'user_id' else null end,
    left(coalesce(p_notes, ''), 1000), round(v_subtotal,2), round(v_delivery_fee,2), v_total, 'cash_on_delivery'
  ) returning id into v_order_id;

  insert into public.order_items (
    order_id, menu_item_id, item_name, variant_id, variant_label, unit_price, quantity, addons, notes, line_total
  )
  select
    v_order_id,
    line ->> 'menu_item_id',
    line ->> 'item_name',
    line ->> 'variant_id',
    line ->> 'variant_label',
    (line ->> 'unit_price')::numeric,
    (line ->> 'quantity')::int,
    line -> 'addons',
    line ->> 'notes',
    (line ->> 'line_total')::numeric
  from jsonb_array_elements(v_lines) line;

  return jsonb_build_object(
    'order_id', v_order_id,
    'status', 'new',
    'subtotal', round(v_subtotal,2),
    'delivery_fee', round(v_delivery_fee,2),
    'total', v_total
  );
end;
$$;

create or replace function public.cancel_order(p_order_id uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare v_count int;
begin
  if auth.uid() is null then
    raise exception 'لازم تسجل دخول الأول';
  end if;
  update public.orders
     set status = 'cancelled'
   where id = p_order_id and user_id = auth.uid() and status = 'new';
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

revoke all on function public.place_order(text,text,uuid,text,jsonb) from public;
revoke all on function public.cancel_order(uuid) from public;
grant execute on function public.place_order(text,text,uuid,text,jsonb) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- Realtime for new orders / status updates (RLS still applies to subscribers).
alter table public.orders replica identity full;
do $$
begin
  alter publication supabase_realtime add table public.orders;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

-- Seed: branches
insert into public.branches (id,name,address,phones,whatsapp,is_active,sort_order) values ('branch-1','الفرع الأول','شارع خليل حمادة متفرع من شارع خالد ابن الوليد أمام المركز الثقافي','01070287393 / 01281097471','01281097471',true,1) on conflict (id) do nothing;
insert into public.branches (id,name,address,phones,whatsapp,is_active,sort_order) values ('branch-2','الفرع الثاني','إشارة الإبراهيمية، ش مصطفى رمضان، بجوار توكيل MG','01031316596 / 01031319397','01281097471',true,2) on conflict (id) do nothing;
-- Seed: categories
insert into public.categories (id,name,sort_order) values ('shawarma-sandwiches','ساندويتشات الشاورما',1) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('potato-sandwiches','ساندويتشات البطاطس',2) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('western-sandwiches','ساندويتشات غربي',3) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('crepes','الكريبات',4) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('fattah','الفتات',5) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('maria','الماريا',6) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('meals','الوجبات',7) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('arabi-meals','وجبات العربي',8) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('chicken-meals','وجبات الدجاج',9) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('shawarma-by-weight','شاورما بالوزن',10) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('appetizers','المقبلات',11) on conflict (id) do nothing;
insert into public.categories (id,name,sort_order) values ('extras','الإضافات',12) on conflict (id) do nothing;
-- Seed: menu items (80)
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('shawarma-chicken-large','shawarma-sandwiches','شاورما فراخ لارج','',85,'[]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('shawarma-chicken-xl','shawarma-sandwiches','شاورما فراخ إكس لارج','',95,'[]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('shawarma-chicken-xxl','shawarma-sandwiches','شاورما فراخ إكس إكس لارج','',105,'[]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('shawarma-half-meter','shawarma-sandwiches','شاورما نص متر','',155,'[]'::jsonb,true,4) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('shawarma-halab-sandwich','shawarma-sandwiches','شاورما حلب','',105,'[]'::jsonb,true,5) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('shawarma-potato','shawarma-sandwiches','شاورما بطاطس','',90,'[]'::jsonb,true,6) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('shawarma-potato-mozzarella','shawarma-sandwiches','شاورما بطاطس موتزريلا','',100,'[]'::jsonb,true,7) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('potato-xl','potato-sandwiches','بطاطس إكس لارج','',35,'[]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('potato-mozzarella-xl','potato-sandwiches','بطاطس موتزريلا إكس لارج','',45,'[]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('potato-cheddar-xl','potato-sandwiches','بطاطس صوص شيدر إكس لارج','',45,'[]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-crispy','western-sandwiches','كرسبي','',90,'[]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-zinger','western-sandwiches','زنجر','',90,'[]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-chicken-fajita','western-sandwiches','فاهيتا فراخ','',95,'[]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-mexican','western-sandwiches','ميكسيكي حار','',95,'[]'::jsonb,true,4) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-sausage','western-sandwiches','سوسيس','',65,'[]'::jsonb,true,5) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-chicken-liver','western-sandwiches','كبدة فراخ','',65,'[]'::jsonb,true,6) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-beef-burger','western-sandwiches','برجر لحمة','',65,'[]'::jsonb,true,7) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-alex-liver','western-sandwiches','كبدة إسكندراني','',65,'[]'::jsonb,true,8) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-sujuk','western-sandwiches','سجق','',80,'[]'::jsonb,true,9) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-shish-tawook','western-sandwiches','شيش طاووق','',95,'[]'::jsonb,true,10) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('western-cannon','western-sandwiches','ساندويتش المدفع','شيش + شاورما + تومية + بطاطس + خيار مخلل + صوص تكساس',125,'[]'::jsonb,true,11) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-mozzarella','crepes','كريب موتزريلا','',70,'[]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-potato','crepes','كريب بطاطس','',75,'[]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-beef-burger','crepes','كريب برجر لحم','',90,'[]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-sausage','crepes','كريب سوسيس','',90,'[]'::jsonb,true,4) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-sujuk','crepes','كريب سجق','',100,'[]'::jsonb,true,5) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-shawarma','crepes','كريب شاورما','',110,'[]'::jsonb,true,6) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-fajita','crepes','كريب فاهيتا','',110,'[]'::jsonb,true,7) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-zinger','crepes','كريب زنجر','',110,'[]'::jsonb,true,8) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-crispy','crepes','كريب كريسبي','',110,'[]'::jsonb,true,9) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-pastrami','crepes','كريب بسطرمة','',110,'[]'::jsonb,true,10) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-mixed-meat','crepes','كريب ميكس لحوم','',120,'[]'::jsonb,true,11) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('crepe-mixed-chicken','crepes','كريب ميكس فراخ','',120,'[]'::jsonb,true,12) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('fattah-1','fattah','فتة شاورما فراخ','',100,'[{"id": "l", "label": "L", "price": 100}, {"id": "xl", "label": "XL", "price": 130}]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('fattah-2','fattah','فتة كرسبي','',100,'[{"id": "l", "label": "L", "price": 100}, {"id": "xl", "label": "XL", "price": 130}]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('fattah-3','fattah','فتة زنجر','',100,'[{"id": "l", "label": "L", "price": 100}, {"id": "xl", "label": "XL", "price": 130}]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('fattah-4','fattah','فتة شاورما كرسبي','',100,'[{"id": "l", "label": "L", "price": 100}, {"id": "xl", "label": "XL", "price": 130}]'::jsonb,true,4) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('fattah-5','fattah','فتة فاهيتا فراخ','',100,'[{"id": "l", "label": "L", "price": 100}, {"id": "xl", "label": "XL", "price": 130}]'::jsonb,true,5) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('maria-chicken','maria','وجبة ماريا فراخ','',120,'[]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('maria-fajita','maria','وجبة ماريا فاهيتا','',135,'[]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('maria-crispy','maria','وجبة ماريا كرسبي','',135,'[]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('maria-extra','maria','إضافة موتزريلا أو صوص شيدر','',20,'[]'::jsonb,true,4) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('meal-crispy-zinger-2','meals','وجبة كرسبي / زنجر 2 قطعة','',125,'[{"id": "with-rice", "label": "مع رز", "price": 125}]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('meal-crispy-zinger-3','meals','وجبة كرسبي / زنجر 3 قطع','',145,'[{"id": "with-rice", "label": "مع رز", "price": 165}, {"id": "without-rice", "label": "بدون رز", "price": 145}]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('meal-crispy-zinger-4','meals','وجبة كرسبي / زنجر 4 قطع','',165,'[{"id": "with-rice", "label": "مع رز", "price": 185}, {"id": "without-rice", "label": "بدون رز", "price": 165}]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('meal-shish-2','meals','وجبة شيش 2 سيخ','',175,'[]'::jsonb,true,4) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('meal-shish-3','meals','وجبة شيش 3 سيخ','',205,'[]'::jsonb,true,5) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('arabi-chicken-shawarma','arabi-meals','وجبة شاورما عربي فراخ','يقدم مع الوجبات: بطاطس + تومية + مخلل + خبز',120,'[{"id": "single", "label": "سنجل", "price": 120}, {"id": "double", "label": "دبل", "price": 195}]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('arabi-crispy','arabi-meals','وجبة كرسبي عربي','يقدم مع الوجبات: بطاطس + تومية + مخلل + خبز',130,'[{"id": "single", "label": "سنجل", "price": 130}, {"id": "double", "label": "دبل", "price": 200}]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('arabi-zinger','arabi-meals','وجبة زنجر عربي','يقدم مع الوجبات: بطاطس + تومية + مخلل + خبز',130,'[{"id": "single", "label": "سنجل", "price": 130}, {"id": "double", "label": "دبل", "price": 200}]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('whole-chicken','chicken-meals','دجاجة كاملة مشوية على الطريقة السورية','يقدم معها: بطاطس + خبز + تومية حارة + تومية عادية + مخلل',340,'[{"id": "with-rice", "label": "مع رز", "price": 370}, {"id": "without-rice", "label": "بدون رز", "price": 340}]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('half-chicken','chicken-meals','نص دجاجة مشوية على الطريقة السورية','يقدم معها: بطاطس + خبز + تومية حارة + تومية عادية + مخلل',180,'[{"id": "with-rice", "label": "مع رز", "price": 195}, {"id": "without-rice", "label": "بدون رز", "price": 180}]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('quarter-chicken-breast','chicken-meals','ربع دجاجة مشوية على الطريقة السورية صدر','يقدم رز مع وجبة الربع فرخة، ويقدم معها: بطاطس + خبز + تومية حارة + تومية عادية + مخلل',120,'[]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('quarter-chicken-thigh','chicken-meals','ربع دجاجة مشوية على الطريقة السورية ورك','يقدم رز مع وجبة الربع فرخة، ويقدم معها: بطاطس + خبز + تومية حارة + تومية عادية + مخلل',110,'[]'::jsonb,true,4) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('shawarma-quarter-kg','shawarma-by-weight','ربع شاورما فراخ','يقدم معها: تومية، عيش، مخلل',200,'[]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('shawarma-half-kg','shawarma-by-weight','نصف شاورما فراخ','يقدم معها: تومية، عيش، مخلل',345,'[]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('shawarma-kg','shawarma-by-weight','كيلو شاورما فراخ','يقدم معها: تومية، عيش، مخلل',685,'[]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('farm-fries','appetizers','باكت بطاطس فارم فريتس','',35,'[]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('potato-cheddar-mozzarella','appetizers','باكت بطاطس صوص شيدر / موتزريلا','',50,'[]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('pickles','appetizers','مخلل','',5,'[]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('bread','appetizers','خبز','',5,'[]'::jsonb,true,4) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('spiced-rice','appetizers','أرز مبهر','',40,'[]'::jsonb,true,5) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('coleslaw','appetizers','كلوسلو','',20,'[]'::jsonb,true,6) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('toumeya','appetizers','تومية','',15,'[{"id": "medium", "label": "وسط", "price": 15}, {"id": "large", "label": "كبير", "price": 25}]'::jsonb,true,7) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('spicy-toumeya','appetizers','تومية حار','',15,'[{"id": "medium", "label": "وسط", "price": 15}, {"id": "large", "label": "كبير", "price": 25}]'::jsonb,true,8) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('cheddar-sauce','appetizers','صوص شيدر','',20,'[]'::jsonb,true,9) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('pomegranate-molasses','appetizers','علبة دبس رمان','',20,'[]'::jsonb,true,10) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('ranch-sauce','appetizers','صوص رانش','',20,'[]'::jsonb,true,11) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('bbq-sauce','appetizers','صوص باربكيو','',20,'[]'::jsonb,true,12) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('sweet-chili-sauce','appetizers','صوص سويت شيلي','',20,'[]'::jsonb,true,13) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('texas-sauce','appetizers','تكساس صوص','',20,'[]'::jsonb,true,14) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('spiro-spathis','appetizers','اسبيرو سباتس','',15,'[]'::jsonb,true,15) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('small-water','appetizers','مية صغيرة','',10,'[]'::jsonb,true,16) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('big-cola','appetizers','بيج كولا','',12,'[]'::jsonb,true,17) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('extra-mozzarella','extras','موتزريلا','',20,'[]'::jsonb,true,1) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('extra-cheddar','extras','صوص شيدر','',20,'[]'::jsonb,true,2) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('extra-texas','extras','صوص تكساس','',20,'[]'::jsonb,true,3) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('extra-ranch','extras','صوص رانش','',20,'[]'::jsonb,true,4) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('extra-bbq','extras','صوص باربكيو','',20,'[]'::jsonb,true,5) on conflict (id) do nothing;
insert into public.menu_items (id,category_id,name,description,price,variants,is_available,sort_order) values ('extra-sweet-chili','extras','صوص سويت شيلي','',20,'[]'::jsonb,true,6) on conflict (id) do nothing;
-- Seed: addons
insert into public.addons (id,name,price,is_available,sort_order) values ('addon-mozzarella','موتزريلا',20,true,1) on conflict (id) do nothing;
insert into public.addons (id,name,price,is_available,sort_order) values ('addon-cheddar','صوص شيدر',20,true,2) on conflict (id) do nothing;
insert into public.addons (id,name,price,is_available,sort_order) values ('addon-texas','صوص تكساس',20,true,3) on conflict (id) do nothing;
insert into public.addons (id,name,price,is_available,sort_order) values ('addon-ranch','صوص رانش',20,true,4) on conflict (id) do nothing;
insert into public.addons (id,name,price,is_available,sort_order) values ('addon-bbq','صوص باربكيو',20,true,5) on conflict (id) do nothing;
insert into public.addons (id,name,price,is_available,sort_order) values ('addon-sweet-chili','صوص سويت شيلي',20,true,6) on conflict (id) do nothing;
-- Seed: settings
insert into public.settings (key,value) values ('delivery_fee','0'::jsonb),('delivery_zones','[{"name":"الإبراهيمية","fee":15},{"name":"اللاجيتيه","fee":15},{"name":"كامب شيزار","fee":15},{"name":"الإبراهيمية أبو قير","fee":20},{"name":"كامب شيزار أبو قير","fee":20},{"name":"الشاطبي بحر","fee":20},{"name":"سبورتنج بحر","fee":20},{"name":"كليوباترا","fee":20},{"name":"سيدي بشر بحري","fee":20},{"name":"ميامي","fee":20},{"name":"بير مسعود","fee":20},{"name":"ميامي أول كوبري الأكاديمية","fee":20},{"name":"إسكندر إبراهيم","fee":20},{"name":"سيدي جابر","fee":25},{"name":"سبورتنج أبوقير","fee":25},{"name":"سموحة 1","fee":25},{"name":"الأزاريطة","fee":25},{"name":"المنشية بحر","fee":25},{"name":"محطة الرمل","fee":25},{"name":"الشاطبي","fee":25},{"name":"العصافرة بحري","fee":25},{"name":"المندرة بحري","fee":25},{"name":"محمد نجيب","fee":25},{"name":"فيكتوريا","fee":25},{"name":"لوران","fee":25},{"name":"سيدي بشر قبلي","fee":25},{"name":"سيدي بشر ترام","fee":25},{"name":"ترام السيوف","fee":25},{"name":"مدينة فيصل","fee":25},{"name":"45 قبل أبو كمال","fee":25},{"name":"45 بحري","fee":25},{"name":"كفر عبده","fee":30},{"name":"بوكلي","fee":30},{"name":"ستانلي","fee":30},{"name":"رشدي","fee":30},{"name":"سموحة 2","fee":30},{"name":"قناة السويس","fee":30},{"name":"الحضرة البحرية","fee":30},{"name":"محطة مصر المحطة","fee":30},{"name":"كوم الدكة","fee":30},{"name":"بحري بحر","fee":30},{"name":"المنشية","fee":30},{"name":"العصافرة قبلي","fee":30},{"name":"المندرة قبلي","fee":30},{"name":"جليم","fee":30},{"name":"الساعة","fee":30},{"name":"ميامي الجديدة","fee":30},{"name":"المعهد الديني / عصافرة قبلي","fee":30},{"name":"أرض الفضالي","fee":30},{"name":"45 شارع 30","fee":30},{"name":"الرأس السودا","fee":30},{"name":"سان ستيفانو","fee":30},{"name":"عبد الوهاب","fee":30},{"name":"السيوف","fee":30},{"name":"المنتزة","fee":30},{"name":"ونجت","fee":35},{"name":"سابا باشا","fee":35},{"name":"تعاونيات سموحة","fee":35},{"name":"العطارين","fee":35},{"name":"محرم بيه","fee":35},{"name":"الحضرة القديمة","fee":35},{"name":"الحضرة القبلية","fee":35},{"name":"محطة مصر","fee":35},{"name":"رأس التين","fee":35},{"name":"بحري","fee":35},{"name":"باب 10","fee":35},{"name":"جناكليس","fee":35},{"name":"المعمورة الشاطئ","fee":35},{"name":"فلمنج","fee":35},{"name":"الفلكي","fee":35},{"name":"باكوس","fee":35},{"name":"أبو سليمان","fee":35},{"name":"إسكوت","fee":35},{"name":"ملاحة قسم منتزه ثالث","fee":35},{"name":"غبريال","fee":35},{"name":"جرين بلازا","fee":40},{"name":"راغب","fee":40},{"name":"الحضرة الجديدة","fee":40},{"name":"المعمورة البلد","fee":40},{"name":"طوسون","fee":45},{"name":"أبو قير","fee":50}]'::jsonb),('whatsapp','"01281097471"'::jsonb),('currency','"EGP"'::jsonb),('ordering_open','true'::jsonb) on conflict (key) do update set value = excluded.value where public.settings.key = 'delivery_zones';

-- ============================================================
-- ترقية حساب إلى Admin (نفّذها لوحدها بعد إنشاء الحساب من الموقع):
-- 1) اعمل حساب من الموقع بالإيميل اللي هتدير بيه المطعم.
-- 2) شغّل السطر اللي تحت بعد تغيير الإيميل:
-- update public.profiles set role = 'admin' where email = 'owner@example.com';
-- 3) سجل خروج ودخول تاني في الموقع عشان تظهر لوحة الإدارة.
-- ============================================================
