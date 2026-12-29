-- =====================================================================
-- CHATMU - Tahap 1: profil, pertemanan, chat teks
-- Jalankan SELURUH file ini sekali di Supabase > SQL Editor > New query > Run
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- TABEL
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 50),
  avatar_url text,
  bio text not null default '' check (char_length(bio) <= 160),
  status text not null default 'Halo, saya pakai CHATMU' check (char_length(status) <= 80),
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> addressee_id)
);
create unique index if not exists friendships_pair_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists friendships_addressee_idx on public.friendships (addressee_id, status);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists follows_following_idx on public.follows (following_id);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 60),
  details text not null default '' check (char_length(details) <= 500),
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'direct' check (type in ('direct','group')),
  title text,
  avatar_url text,
  created_by uuid references public.profiles(id) on delete set null,
  direct_key text unique,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin','member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  last_delivered_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members (user_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'text',
  body text not null default '' check (char_length(body) <= 4000),
  reply_to uuid references public.messages(id) on delete set null,
  forwarded boolean not null default false,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists messages_conv_idx on public.messages (conversation_id, created_at desc);

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) <= 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists public.pinned_messages (
  message_id uuid primary key references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  pinned_by uuid not null references public.profiles(id) on delete cascade,
  pinned_at timestamptz not null default now()
);
create index if not exists pinned_conv_idx on public.pinned_messages (conversation_id);

-- ---------------------------------------------------------------------
-- FUNGSI BANTU (security definer agar RLS tidak saling berputar)
-- ---------------------------------------------------------------------
create or replace function public.blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create or replace function public.blocked_me(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where blocker_id = other and blocked_id = auth.uid());
$$;

create or replace function public.is_member(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = conv and user_id = auth.uid()
  );
$$;

create or replace function public.can_send(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1
    from public.conversations c
    join public.conversation_members m on m.conversation_id = c.id
    where c.id = conv and c.type = 'direct'
      and m.user_id <> auth.uid()
      and public.blocked_between(m.user_id, auth.uid())
  );
$$;

-- ---------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.pinned_messages enable row level security;

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or not public.blocked_me(id));
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- friendships (tulis lewat fungsi RPC; boleh hapus sendiri)
drop policy if exists friendships_select on public.friendships;
create policy friendships_select on public.friendships for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());
drop policy if exists friendships_delete on public.friendships;
create policy friendships_delete on public.friendships for delete to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- follows
drop policy if exists follows_select on public.follows;
create policy follows_select on public.follows for select to authenticated
  using (follower_id = auth.uid() or following_id = auth.uid());
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and not public.blocked_between(follower_id, following_id));
drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows for delete to authenticated
  using (follower_id = auth.uid());

-- blocks (blokir dibuat lewat RPC block_user)
drop policy if exists blocks_select on public.blocks;
create policy blocks_select on public.blocks for select to authenticated
  using (blocker_id = auth.uid());
drop policy if exists blocks_delete on public.blocks;
create policy blocks_delete on public.blocks for delete to authenticated
  using (blocker_id = auth.uid());

-- reports
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and reported_id <> auth.uid());
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = auth.uid());

-- conversations & anggota: hanya anggota yang bisa membaca
drop policy if exists conversations_select on public.conversations;
create policy conversations_select on public.conversations for select to authenticated
  using (public.is_member(id));
drop policy if exists members_select on public.conversation_members;
create policy members_select on public.conversation_members for select to authenticated
  using (public.is_member(conversation_id));

-- messages
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (public.is_member(conversation_id));
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_member(conversation_id) and public.can_send(conversation_id));
drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages for update to authenticated
  using (sender_id = auth.uid()) with check (sender_id = auth.uid());

-- reaksi
drop policy if exists reactions_select on public.message_reactions;
create policy reactions_select on public.message_reactions for select to authenticated
  using (public.is_member(conversation_id));
drop policy if exists reactions_insert on public.message_reactions;
create policy reactions_insert on public.message_reactions for insert to authenticated
  with check (
    user_id = auth.uid() and public.is_member(conversation_id)
    and exists (select 1 from public.messages m where m.id = message_id and m.conversation_id = message_reactions.conversation_id)
  );
drop policy if exists reactions_update on public.message_reactions;
create policy reactions_update on public.message_reactions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member(conversation_id));
drop policy if exists reactions_delete on public.message_reactions;
create policy reactions_delete on public.message_reactions for delete to authenticated
  using (user_id = auth.uid());

-- pesan tersemat
drop policy if exists pins_select on public.pinned_messages;
create policy pins_select on public.pinned_messages for select to authenticated
  using (public.is_member(conversation_id));
drop policy if exists pins_insert on public.pinned_messages;
create policy pins_insert on public.pinned_messages for insert to authenticated
  with check (
    pinned_by = auth.uid() and public.is_member(conversation_id)
    and exists (select 1 from public.messages m where m.id = message_id and m.conversation_id = pinned_messages.conversation_id)
  );
drop policy if exists pins_delete on public.pinned_messages;
create policy pins_delete on public.pinned_messages for delete to authenticated
  using (public.is_member(conversation_id));

-- ---------------------------------------------------------------------
-- TRIGGER
-- ---------------------------------------------------------------------
create or replace function public.messages_guard()
returns trigger language plpgsql as $$
begin
  new.id := old.id;
  new.conversation_id := old.conversation_id;
  new.sender_id := old.sender_id;
  new.created_at := old.created_at;
  new.kind := old.kind;
  new.reply_to := old.reply_to;
  new.forwarded := old.forwarded;
  if old.deleted_at is not null then
    new.body := '';
    new.deleted_at := old.deleted_at;
    new.edited_at := old.edited_at;
  elsif new.deleted_at is not null then
    new.body := '';
    new.edited_at := old.edited_at;
  elsif new.body is distinct from old.body then
    new.edited_at := now();
  else
    new.edited_at := old.edited_at;
  end if;
  return new;
end;
$$;
drop trigger if exists messages_guard_trg on public.messages;
create trigger messages_guard_trg before update on public.messages
  for each row execute function public.messages_guard();

create or replace function public.messages_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end;
$$;
drop trigger if exists messages_after_insert_trg on public.messages;
create trigger messages_after_insert_trg after insert on public.messages
  for each row execute function public.messages_after_insert();

-- ---------------------------------------------------------------------
-- RPC (dipanggil dari aplikasi)
-- ---------------------------------------------------------------------
create or replace function public.username_available(p_username text)
returns boolean language sql stable security definer set search_path = public as $$
  select lower(p_username) ~ '^[a-z0-9_.]{3,20}$'
    and lower(p_username) not in ('admin','chatmu','support','root','system','moderator','help','official')
    and not exists (select 1 from public.profiles where username = lower(p_username) and id <> auth.uid());
$$;

create or replace function public.profile_stats(p_user uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'friends', (select count(*) from public.friendships f
                where f.status = 'accepted' and (f.requester_id = p_user or f.addressee_id = p_user)),
    'followers', (select count(*) from public.follows where following_id = p_user),
    'following', (select count(*) from public.follows where follower_id = p_user)
  );
$$;

create or replace function public.send_friend_request(p_target uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  f public.friendships;
begin
  if me is null then raise exception 'Silakan masuk terlebih dulu'; end if;
  if p_target = me then raise exception 'Anda tidak bisa menambahkan diri sendiri'; end if;
  if not exists (select 1 from public.profiles where id = p_target) then
    raise exception 'Pengguna tidak ditemukan';
  end if;
  if public.blocked_between(me, p_target) then
    raise exception 'Permintaan tidak dapat dikirim ke pengguna ini';
  end if;
  select * into f from public.friendships
   where least(requester_id, addressee_id) = least(me, p_target)
     and greatest(requester_id, addressee_id) = greatest(me, p_target);
  if found then
    if f.status = 'accepted' then return 'already_friends'; end if;
    if f.requester_id = me then return 'already_sent'; end if;
    update public.friendships set status = 'accepted', responded_at = now() where id = f.id;
    return 'accepted';
  end if;
  insert into public.friendships (requester_id, addressee_id) values (me, p_target);
  return 'sent';
end;
$$;

create or replace function public.respond_friend_request(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.friendships where id = p_id and addressee_id = me and status = 'pending') then
    raise exception 'Permintaan tidak ditemukan';
  end if;
  if p_accept then
    update public.friendships set status = 'accepted', responded_at = now() where id = p_id;
  else
    delete from public.friendships where id = p_id;
  end if;
end;
$$;

create or replace function public.block_user(p_target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or p_target = me then raise exception 'Tidak dapat memblokir pengguna ini'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, p_target) on conflict do nothing;
  delete from public.friendships
   where (requester_id = me and addressee_id = p_target) or (requester_id = p_target and addressee_id = me);
  delete from public.follows
   where (follower_id = me and following_id = p_target) or (follower_id = p_target and following_id = me);
end;
$$;

create or replace function public.get_or_create_direct(p_other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k text;
  cid uuid;
begin
  if me is null or p_other = me then raise exception 'Percakapan tidak valid'; end if;
  k := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  select id into cid from public.conversations where direct_key = k;
  if cid is not null then return cid; end if;
  if public.blocked_between(me, p_other) then raise exception 'Tidak dapat memulai percakapan'; end if;
  if not exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = me and addressee_id = p_other) or (requester_id = p_other and addressee_id = me))
  ) then
    raise exception 'Kalian harus berteman dulu untuk memulai chat';
  end if;
  insert into public.conversations (type, direct_key, created_by) values ('direct', k, me) returning id into cid;
  insert into public.conversation_members (conversation_id, user_id, role) values (cid, me, 'member'), (cid, p_other, 'member');
  return cid;
end;
$$;

create or replace function public.mark_conversation_read(p_conv uuid)
returns void language sql security definer set search_path = public as $$
  update public.conversation_members
     set last_read_at = now(), last_delivered_at = now()
   where conversation_id = p_conv and user_id = auth.uid();
$$;

create or replace function public.mark_all_delivered()
returns void language sql security definer set search_path = public as $$
  update public.conversation_members cm
     set last_delivered_at = now()
   where cm.user_id = auth.uid()
     and exists (
       select 1 from public.messages m
       where m.conversation_id = cm.conversation_id
         and m.sender_id <> auth.uid()
         and m.created_at > cm.last_delivered_at
     );
$$;

-- Ringkasan daftar chat (security invoker: RLS tetap berlaku)
create or replace function public.conversation_overview()
returns table (
  conv_id uuid, conv_type text, conv_title text, conv_avatar text, conv_last_at timestamptz,
  last_id uuid, last_body text, last_kind text, last_sender uuid, last_deleted boolean, last_created timestamptz,
  unread_count bigint, other_user_id uuid
)
language sql stable set search_path = public as $$
  select c.id, c.type, c.title, c.avatar_url, c.last_message_at,
         lm.id, lm.body, lm.kind, lm.sender_id, (lm.deleted_at is not null), lm.created_at,
         (select count(*) from public.messages m
           where m.conversation_id = c.id and m.sender_id <> auth.uid()
             and m.deleted_at is null and m.created_at > me.last_read_at),
         (select o.user_id from public.conversation_members o
           where o.conversation_id = c.id and o.user_id <> auth.uid() limit 1)
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id
  join lateral (
    select * from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1
  ) lm on true
  where me.user_id = auth.uid()
  order by lm.created_at desc;
$$;

-- Hanya pengguna yang sudah masuk yang boleh memanggil fungsi
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;

-- ---------------------------------------------------------------------
-- STORAGE: foto profil (publik, hanya pemilik yang bisa mengubah)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists avatars_read on storage.objects;
create policy avatars_read on storage.objects for select
  using (bucket_id = 'avatars');
drop policy if exists avatars_insert on storage.objects;
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists avatars_update on storage.objects;
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists avatars_delete on storage.objects;
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- REALTIME
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['messages','message_reactions','pinned_messages','conversation_members','friendships','profiles']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
