# Servicios de La Banda

## Estado actual

- Supabase está conectado al dominio `https://la-banda-clan.github.io/`.
- Las tablas, permisos y almacenamiento de vídeos ya están creados.
- El registro usa Supabase Auth con correo y contraseña. Si aparece «Database error saving new user», ejecuta una vez `supabase/migrations/20261204_fix_profile_signup.sql` en el SQL Editor; corrige el perfil automático cuando dos personas eligen el mismo nombre público.
- Las solicitudes de acceso al clan requieren aprobación manual del administrador.
- Google y Facebook quedan desactivados hasta configurar las credenciales OAuth de esas plataformas. Sus botones aparecen inactivos mientras tanto.
- Las cifras de miembros y vídeos salen de Supabase. «Seguidores» cuenta las cuentas que pulsan el corazón para seguir al clan dentro de la web.
- El encabezado muestra la cuenta que ha iniciado sesión; no contiene un jugador de ejemplo ni un número de avisos inventado.
- La web publicada usa la rama `main`. La antigua referencia a `features/member-media` ya no es necesaria.

## Registro de cuentas

El formulario pide un nombre público, un correo y una contraseña de al menos 8 caracteres. Si Supabase tiene la confirmación de correo activada, la persona debe abrir el mensaje de confirmación antes de iniciar sesión. Revisa también la carpeta de correo no deseado. La interfaz mantiene visible el cambio entre entrar y crear cuenta y muestra los errores junto al formulario.

El nombre público es único, pero no debe impedir el alta de una cuenta: la migración añade automáticamente un sufijo cuando el nombre ya está ocupado. No desactives la protección de confirmación del correo para evitar este problema.

## Acceso de miembros

Todas las personas crean primero una cuenta normal. Pueden usar las funciones de comunidad disponibles, pero no aparecen en «Miembros» ni pueden publicar vídeos. Desde «Mi espacio de miembro» envían una solicitud; el rol sigue siendo `user` hasta que el administrador la apruebe.

La aprobación se hace manualmente en **Supabase → SQL Editor**. Primero ejecuta la migración `supabase/migrations/20261206_manual_member_approval.sql`. Para revisar solicitudes pendientes:

```sql
select r.user_id, p.display_name, u.email, r.message, r.created_at
from public.membership_requests r
join public.profiles p on p.id = r.user_id
join auth.users u on u.id = r.user_id
where r.status = 'pending'
order by r.created_at;
```

Para aprobar a una persona, sustituye el UUID por el `user_id` de la solicitud y ejecuta:

```sql
begin;
update public.profiles set role = 'member'
where id = 'UUID_DE_LA_SOLICITUD' and role = 'user';
update public.membership_requests
set status = 'approved', reviewed_at = now()
where user_id = 'UUID_DE_LA_SOLICITUD' and status = 'pending';
commit;
```

Para rechazarla, ejecuta `update public.membership_requests set status = 'rejected', reviewed_at = now() where user_id = 'UUID_DE_LA_SOLICITUD' and status = 'pending';`. La base de datos bloquea cambios de rol desde la web y la API; solo un administrador en SQL Editor puede aprobar miembros. Cualquier cuenta registrada puede pulsar el corazón de estadísticas para seguir o dejar de seguir al clan.

## Google y Facebook

Cada proveedor necesita un identificador y una clave OAuth creados en la consola de desarrolladores correspondiente. Se configuran en **Authentication → Providers** dentro de Supabase. Google y Facebook deben permitir el callback que muestra Supabase. No publiques las claves privadas en GitHub ni las compartas en el chat.

## Vídeos y chat

Solo las cuentas con rol `member` pueden publicar vídeos. Los usuarios normales, incluso con una sesión iniciada, no pueden insertar vídeos ni subir archivos: las políticas RLS de `member_videos` y `storage.objects` validan el rol en Supabase. Los archivos son públicos para su reproducción en la web, pero subirlos o borrarlos requiere ser miembro y usar la carpeta propia. En proyectos existentes, ejecuta `supabase/migrations/20261204_members_only_video_uploads.sql` en SQL Editor para reafirmar esas políticas. El chat compartido y las reacciones usan la base de datos en tiempo real de Supabase.

La clave `publishable` de `config.js` es pública y está limitada por las políticas RLS. Nunca pongas una clave `secret` o `service_role` en `config.js`, en el HTML ni en GitHub.
