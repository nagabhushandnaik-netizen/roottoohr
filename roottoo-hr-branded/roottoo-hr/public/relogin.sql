-- Run once in Supabase > SQL Editor. Allows several work sessions per day.
alter table public.attendance add column if not exists mode text;
alter table public.attendance drop constraint if exists attendance_user_id_day_key;
-- At most one open session per person per day
create unique index if not exists attendance_one_open on public.attendance(user_id,day) where out_at is null;

create or replace function public.punch(p_lat float8 default null,p_lng float8 default null,p_mode text default null)
returns void language plpgsql security definer set search_path='' as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
begin
 if not public.is_member() then raise exception 'Account not active'; end if;
 update public.attendance set out_at=now() where user_id=auth.uid() and day=d and out_at is null;
 if not found then
  insert into public.attendance(user_id,day,mode,lat,lng) values(auth.uid(),d,p_mode,p_lat,p_lng);
 end if;
end $$;
grant execute on function public.punch(float8,float8,text) to authenticated;
