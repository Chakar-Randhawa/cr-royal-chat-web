alter table public.profiles add column read_receipts_enabled boolean not null default true;
grant select (read_receipts_enabled), update (read_receipts_enabled) on public.profiles to authenticated;

-- read_status stays accurate (unread counts and self-destruct depend on it);
-- this flag tells the app not to show the sender a read receipt.
alter table public.messages add column receipt_hidden boolean not null default false;

create function public.mark_receipt_hidden() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.receipt_hidden := exists (
    select 1 from public.room_participants rp
    join public.profiles p on p.id = rp.user_id
    where rp.room_id = new.room_id and rp.user_id <> new.sender_id and not p.read_receipts_enabled
  );
  return new;
end $$;

create trigger trg_mark_receipt_hidden before update of read_status on public.messages
  for each row when (new.read_status = 'read' and old.read_status is distinct from 'read')
  execute function public.mark_receipt_hidden();
