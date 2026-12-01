-- =============================================================================
-- MAMANÍ CLUB · Migración 0022 · Recordatorios para confirmar eventos
--
-- A quien no respondió un evento le llegan recordatorios: 12 h después de creado y
-- 21, 14, 7, 3, 1 días antes y el día del evento (se cortan al responder o cuando el
-- evento empieza). Las frases salen al azar de un grupo editable desde el panel de
-- admin (Notificaciones), sin repetir la misma dos veces seguidas a la misma integrante.
-- =============================================================================
begin;

alter type public.notification_kind add value if not exists 'rsvp_reminder';

alter table public.notification_messages drop constraint notification_messages_kind_check;
alter table public.notification_messages add constraint notification_messages_kind_check
  check (kind in ('weekly', 'birthday', 'birthday_week', 'event_new', 'rsvp_reminder'));

-- {evento} = nombre del evento · {fecha} = día y hora.
insert into public.notification_messages (kind, title, body)
select 'rsvp_reminder', t, '{evento} · {fecha}. Tocá para confirmar.'
from unnest(array[
  'Vas o no vas, mamita?',
  'Confirmá, pedazo de fantasma 👻',
  'Mucho misterio para un simple plancito......',
  'Dale, ministra, revisá tu agenda.',
  'Che, te dignás a confirmar?',
  'Manifestate, criatura de luz. ✨',
  '¿Contamos con tu distinguida presencia?',
  'Mamani Club solicita una señal de vida.',
  'Decinos que siii, hacenos felices.',
  '¿Te guardamos un lugarcito?',
  'Una confirmación y somos todas felices.',
  '¿Se suma la reina al plancito?',
  'Tu presencia es importante para nosotras',
  'Se solicita la confirmación de esta celebridad.',
  'Dale, que queremos verte esa carita linda.',
  '¿Tenemos el honorrrr de contar con vos?',
  'Hola, preciosa. Pasamos a recordarte que tenés un plancito por confirmar.'
]) as t
where not exists (select 1 from public.notification_messages where kind = 'rsvp_reminder');

commit;

-- Fin de la migración 0022.
