-- Evita que un nombre público repetido bloquee el registro completo de una cuenta.
-- Ejecutar una vez en el SQL Editor del proyecto Supabase.
create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  base_name text;
  chosen_name text;
  suffix integer := 0;
begin
  base_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(new.email, '@', 1), ''),
    'Jugador'
  );
  base_name := left(regexp_replace(trim(base_name), '\s+', ' ', 'g'), 32);
  if char_length(base_name) < 2 then
    base_name := left('Jugador-' || left(new.id::text, 8), 32);
  end if;

  loop
    chosen_name := case
      when suffix = 0 then base_name
      else left(base_name, 31 - char_length(suffix::text)) || '-' || suffix::text
    end;
    begin
      insert into public.profiles (id, display_name, role)
      values (new.id, chosen_name, 'user');
      return new;
    exception when unique_violation then
      suffix := suffix + 1;
      if suffix > 9999 then
        raise exception 'Could not generate a unique profile name';
      end if;
    end;
  end loop;
end;
$$;
