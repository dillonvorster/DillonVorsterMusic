begin;
create or replace function public.reserve_order(purchase jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare item jsonb; available int; product jsonb;
begin
insert into public.records values('orders',purchase->>'id',purchase);
for item in select value from jsonb_array_elements(purchase->'items') order by value->>'id' loop
select data into strict product from public.records where bucket='content' and id=item->>'id' for update;
available:=(product#>>'{meta,stock}')::int;
if (product->>'published')::boolean is not true or product->>'kind'<>'product' or (product#>>'{meta,cents}')::int<>(item->>'cents')::int or available<(item->>'qty')::int or (item->>'qty')::int<1 then raise exception 'Inventory changed'; end if;
update public.records set data=jsonb_set(product,'{meta,stock}',to_jsonb((available-(item->>'qty')::int)::text)) where bucket='content' and id=item->>'id';
end loop;
end;$$;
create or replace function public.set_order_url(ref text,address text) returns void language sql security invoker set search_path='' as $$update public.records set data=data||jsonb_build_object('url',address) where bucket='orders' and id=ref$$;
create or replace function public.mark_paid(ref text) returns void language sql security invoker set search_path='' as $$update public.records set data=data||'{"payment":"paid"}'::jsonb where bucket='orders' and id=ref and data->>'payment'='pending'$$;
create or replace function public.release_order(ref text) returns void language plpgsql security invoker set search_path='' as $$
declare purchase jsonb; item jsonb;
begin
select data into purchase from public.records where bucket='orders' and id=ref for update;
if purchase is null or purchase->>'payment'<>'pending' then return;end if;
for item in select value from jsonb_array_elements(purchase->'items') order by value->>'id' loop
update public.records set data=jsonb_set(data,'{meta,stock}',to_jsonb(((data#>>'{meta,stock}')::int+(item->>'qty')::int)::text)) where bucket='content' and id=item->>'id';
end loop;
update public.records set data=data||'{"payment":"cancelled"}'::jsonb where bucket='orders' and id=ref;
end;$$;
revoke all on function public.release_order(text) from public,anon,authenticated;
grant execute on function public.release_order(text) to service_role;
revoke all on function public.reserve_order(jsonb),public.set_order_url(text,text),public.mark_paid(text) from public,anon,authenticated;
grant execute on function public.reserve_order(jsonb),public.set_order_url(text,text),public.mark_paid(text) to service_role;
commit;
