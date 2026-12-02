-- =============================================================================
-- MAMANÍ CLUB · Reloj de notificaciones con el cron de Supabase (pg_cron + pg_net)
--
-- Llama cada 30 minutos a la app para que mande las notificaciones a su hora.
-- NO es una migración: se corre UNA vez a mano en el SQL Editor, después de
-- reemplazar TU_CLAVE por el valor de CRON_SECRET (el mismo que está en Vercel).
-- La clave no se guarda en el repositorio.
-- =============================================================================

-- 1. Extensiones (también se pueden activar en Database → Extensions).
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 2. Si ya existía, se reemplaza.
select cron.unschedule('mamani-reloj') where exists (select 1 from cron.job where jobname = 'mamani-reloj');

-- 3. Cada 30 minutos (a las :00 y :30).
select cron.schedule(
  'mamani-reloj',
  '*/30 * * * *',
  $$
  select net.http_get(
    url := 'https://mamani-club.vercel.app/api/cron/reloj',
    headers := jsonb_build_object('Authorization', 'Bearer TU_CLAVE'),
    timeout_milliseconds := 60000
  );
  $$
);

-- Para revisar que corre (las últimas respuestas de la app):
-- select status_code, created from net._http_response order by created desc limit 5;
