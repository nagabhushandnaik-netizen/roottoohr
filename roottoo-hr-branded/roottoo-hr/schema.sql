create table public.profiles(id uuid primary key references auth.users on delete cascade,
 name text, email text, emp_code text, department text, designation text, phone text,
 role text not null default 'employee' check(role in('employee','admin')), active boolean not null default false);

create function public.new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.profiles(id,email,name) values(new.id,new.email,new.raw_user_meta_data->>'name'); return new; end $$;
create trigger on_signup after insert on auth.users for each row execute function public.new_user();

create function public.is_member() returns boolean language sql stable security definer set search_path='' as
$$select exists(select 1 from public.profiles where id=auth.uid() and active)$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as
$$select exists(select 1 from public.profiles where id=auth.uid() and active and role='admin')$$;

create table public.leaves(id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references public.profiles on delete cascade,
 type text not null, from_date date not null, to_date date not null check(to_date>=from_date), reason text, status text not null default 'Pending' check(status in('Pending','Approved','Rejected')));
create table public.attendance(id bigint generated always as identity primary key, user_id uuid not null references public.profiles on delete cascade,
 day date not null, in_at timestamptz not null default now(), out_at timestamptz, lat float8, lng float8, unique(user_id,day));
create table public.payslips(id bigint generated always as identity primary key, user_id uuid not null references public.profiles on delete cascade,
 month text not null, gross numeric not null check(gross>=0), deductions numeric not null default 0 check(deductions>=0), net numeric generated always as (gross-deductions) stored, unique(user_id,month));
create table public.tickets(id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references public.profiles on delete cascade,
 subject text not null, details text, reply text, status text not null default 'Open' check(status in('Open','Closed')));
create table public.announcements(id bigint generated always as identity primary key, title text not null, body text);

alter table public.profiles enable row level security;
alter table public.leaves enable row level security;
alter table public.attendance enable row level security;
alter table public.payslips enable row level security;
alter table public.tickets enable row level security;
alter table public.announcements enable row level security;

create policy p_read on public.profiles for select using(id=auth.uid() or public.is_member());
create policy p_admin on public.profiles for update using(public.is_admin()) with check(public.is_admin());
create policy l_read on public.leaves for select using(public.is_member() and (user_id=auth.uid() or public.is_admin()));
create policy l_add on public.leaves for insert with check(public.is_member() and user_id=auth.uid() and status='Pending');
create policy l_admin on public.leaves for update using(public.is_admin());
create policy a_read on public.attendance for select using(public.is_member() and (user_id=auth.uid() or public.is_admin()));
create policy s_read on public.payslips for select using(public.is_member() and (user_id=auth.uid() or public.is_admin()));
create policy s_add on public.payslips for insert with check(public.is_admin());
create policy t_read on public.tickets for select using(public.is_member() and (user_id=auth.uid() or public.is_admin()));
create policy t_add on public.tickets for insert with check(public.is_member() and user_id=auth.uid() and status='Open' and reply is null);
create policy t_admin on public.tickets for update using(public.is_admin());
create policy n_read on public.announcements for select using(public.is_member());
create policy n_add on public.announcements for insert with check(public.is_admin());

-- Server sets the punch time, so staff cannot edit it
create function public.punch(p_lat float8 default null,p_lng float8 default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_member() then raise exception 'Account not active'; end if;
 insert into public.attendance as a(user_id,day,lat,lng) values(auth.uid(),(now() at time zone 'Asia/Kolkata')::date,p_lat,p_lng)
 on conflict(user_id,day) do update set out_at=now() where a.out_at is null;
end $$;

grant select,insert,update on all tables in schema public to authenticated;
grant execute on function public.punch to authenticated;
