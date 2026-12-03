# Servicios de La Banda

## Estado actual

- Supabase está conectado al dominio `https://la-banda-clan.github.io/`.
- Las tablas, permisos y almacenamiento de vídeos ya están creados.
- El registro con correo y contraseña está habilitado.
- La función de invitación está desplegada y el secreto `CLAN_INVITE_CODE` está guardado en Supabase.
- Google y Facebook quedan desactivados hasta configurar las credenciales OAuth de esas plataformas. Sus botones aparecen inactivos mientras tanto.
- Las cifras de miembros y vídeos salen de Supabase. «Seguidores» cuenta las cuentas que pulsan el corazón para seguir al clan dentro de la web.
- El encabezado muestra la cuenta que ha iniciado sesión; no contiene un jugador de ejemplo ni un número de avisos inventado.
- La versión nueva todavía debe publicarse desde la rama `features/member-media` del repositorio.

## Acceso de miembros

Cada persona crea primero una cuenta normal. Para pasar a miembro, abre «Unirse al clan» e introduce la clave de invitación que el administrador haya elegido. Esa clave se guarda como secreto de Supabase y no se incluye aquí ni en la web. Supabase no permite recuperar el valor después de guardarlo, así que el administrador debe conservar una copia privada. Cualquier cuenta registrada puede pulsar el corazón del panel de estadísticas para seguir o dejar de seguir al clan.

## Google y Facebook

Cada proveedor necesita un identificador y una clave OAuth creados en la consola de desarrolladores correspondiente. Se configuran en **Authentication → Providers** dentro de Supabase. Google y Facebook deben permitir el callback que muestra Supabase. No publiques las claves privadas en GitHub ni las compartas en el chat.

## Vídeos y chat

Los miembros pueden subir MP4 o WebM de hasta 50 MB, o pegar un enlace HTTPS. Los archivos subidos al bucket son públicos para que se reproduzcan en el sitio; cada miembro solo puede añadir o borrar contenido de su carpeta. El chat compartido y las reacciones usan la base de datos en tiempo real de Supabase.

La clave `publishable` de `config.js` es pública y está limitada por las políticas RLS. Nunca pongas una clave `secret` o `service_role` en `config.js`, en el HTML ni en GitHub.
