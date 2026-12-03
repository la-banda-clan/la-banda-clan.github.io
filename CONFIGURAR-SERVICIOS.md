# Activar las cuentas, miembros, vídeos y chat de La Banda

La web ya incluye las pantallas para registro e inicio de sesión, perfiles separados de usuarios y miembros, clave de invitación, enlaces de Twitch/YouTube/TikTok, vídeos por miembro y chat con reacciones. Para que las cuentas y publicaciones se compartan entre visitantes, hay que conectar una base de datos de Supabase.

## Pasos de activación

1. Crear un proyecto de Supabase y ejecutar `supabase/schema.sql` en **SQL Editor**.
2. En **Authentication → URL Configuration**, poner `https://la-banda-clan.github.io/` como URL del sitio y añadir esa dirección como redirección permitida.
3. En **Authentication → Providers**, activar correo y contraseña. Para Google y Facebook, introducir las credenciales OAuth de sus respectivas consolas de desarrollador y registrar la URL callback que indique Supabase.
4. Desplegar `supabase/functions/redeem-clan-invite/index.ts` como Edge Function `redeem-clan-invite`.
5. Guardar una clave privada para miembros como secreto `CLAN_INVITE_CODE` de la función. Esa clave se entrega a los miembros y nunca se escribe en la web.
6. Copiar el Project URL y la clave pública `anon`/`publishable` en `config.js`. La clave `service_role` no debe incluirse en la web ni en GitHub.
7. Publicar `index.html`, `app.js`, `config.js`, `la-banda-original.jpg` y la carpeta `supabase` en el repositorio de GitHub Pages.

## Qué hace cada parte

- Una cuenta nueva comienza como **Usuario**. Solo la función privada que acepta la clave cambia su rol a **Miembro de La Banda**.
- Cada miembro puede guardar su nombre, sus propios enlaces y subir o enlazar vídeos. La web muestra el contenido bajo el perfil de su autor.
- El chat y sus reacciones se guardan en la base de datos y se actualizan para quienes estén conectados.
- Los archivos MP4/WebM se limitan a 50 MB. Para vídeos mayores, se puede pegar un enlace externo.
- Los archivos subidos al bucket son públicos para que se puedan reproducir en el sitio; solo el miembro propietario puede añadir o borrar archivos de su carpeta.

## Inicio de sesión social

Google y Facebook necesitan credenciales creadas por el propietario de cada aplicación en sus consolas OAuth. Facebook puede requerir pasar la aplicación a modo Live y completar su revisión antes de aceptar registros del público. No se deben compartir contraseñas ni claves privadas en el chat.
