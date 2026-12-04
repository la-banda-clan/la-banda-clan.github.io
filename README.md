# LA BANDA CLAN

Web de la comunidad La Banda para Battlefield 6: https://la-banda-clan.github.io/

## Compartir el proyecto entre cuentas de ChatGPT

GitHub es la copia central del proyecto. En cada cuenta de ChatGPT/Codex conecta la misma cuenta de GitHub y autoriza el repositorio `la-banda-clan/la-banda-clan.github.io`. Después abre este repositorio en Codex. Así ambas cuentas pueden continuar desde los mismos archivos y cambios.

No compartas contraseñas, códigos de verificación, claves privadas ni la clave de invitación del clan en el chat. La clave pública `publishable` de Supabase que usa la web está limitada por las políticas de la base de datos.

## Publicar en GitHub Pages

1. Abre **Settings → Pages** en el repositorio.
2. En **Build and deployment**, selecciona **Deploy from a branch**.
3. Selecciona la rama `main` y la carpeta `/ (root)`, y guarda.
4. Espera a que termine el despliegue de Pages. La web se publica en `https://la-banda-clan.github.io/`.

## Supabase

La web necesita que Supabase Auth y las tablas estén configurados. Ejecuta `supabase/schema.sql` al crear el proyecto. En un proyecto que ya existe, ejecuta las migraciones pendientes de `supabase/migrations/` desde el SQL Editor.

La migración `20261204_fix_profile_signup.sql` evita que un nombre público repetido bloquee el registro. Si el alta devuelve un error de base de datos, el administrador debe aplicar esa migración. No pongas la clave `service_role` en archivos públicos.

Consulta [CONFIGURAR-SERVICIOS.md](CONFIGURAR-SERVICIOS.md) para membresías, proveedores OAuth, vídeos y chat.
