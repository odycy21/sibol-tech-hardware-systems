-- Run this once in Supabase: SQL Editor > New query > paste > Run.
create table products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text default 'General',
  unit text default 'pc',
  price numeric(12,2) not null default 0,
  stock numeric not null default 0,
  reorder_level numeric not null default 0,
  created_at timestamptz default now()
);

create table movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete cascade,
  type text not null check (type in ('sale','in','adjust')),
  qty numeric not null,              -- negative for sales
  unit_price numeric(12,2),
  note text,
  created_at timestamptz default now()
);
create index on movements (created_at desc);

alter table products enable row level security;
alter table movements enable row level security;
create policy "staff full access" on products  for all to authenticated using (true) with check (true);
create policy "staff full access" on movements for all to authenticated using (true) with check (true);

-- Atomic sale: checks stock, deducts it, logs the movement
create or replace function record_sale(items jsonb) returns numeric
language plpgsql as $$
declare it jsonb; p products; total numeric := 0; q numeric;
begin
  for it in select * from jsonb_array_elements(items) loop
    q := (it->>'qty')::numeric;
    select * into p from products where id = (it->>'product_id')::uuid for update;
    if p.id is null then raise exception 'Item not found'; end if;
    if p.stock < q then raise exception 'Not enough stock for %', p.name; end if;
    update products set stock = stock - q where id = p.id;
    insert into movements (product_id, type, qty, unit_price) values (p.id, 'sale', -q, p.price);
    total := total + p.price * q;
  end loop;
  return total;
end $$;

create or replace function stock_in(pid uuid, amount numeric, note text) returns void
language plpgsql as $$
begin
  update products set stock = stock + amount where id = pid;
  insert into movements (product_id, type, qty, note) values (pid, 'in', amount, note);
end $$;
