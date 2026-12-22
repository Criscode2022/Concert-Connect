-- Demo concerts: invented artists in invented venues, eight weeks of one concert a week.
--
-- Only inserts, and safe to run again: a concert that already exists is left as it is. Dates are
-- relative to the day this runs; from then on the API keeps them in the future
-- (artifacts/api-server/src/lib/demoEvents.ts), so it never needs to run twice.
--
-- The owner is a system account, not a person: it has no login, no RSVPs and no matches. The API uses
-- its auth_id to mark these concerts as demo data. It is one statement, so it applies whole or not at all.
with new_account as (
  insert into users (auth_id, name)
  values ('system-conciergo-demo', 'Datos de demostración')
  on conflict (auth_id) do nothing
  returning id
),
account as (
  select id from new_account
  union all
  select id from users where auth_id = 'system-conciergo-demo'
),
demo (week, start_utc, title, artist_name, venue_name, city, lat, lng, genre) as (
  values
    (1, interval '20 hours',            'Gira de los faroles',          'Farolas de Cartón',       'Sala Bombilla',         'Madrid',    40.4262, -3.7038, 'Indie'),
    (2, interval '19 hours 30 minutes', 'Compás a media luz',           'Compás de Papel',         'Tablao La Peineta Azul', 'Sevilla',  37.3891, -5.9945, 'Flamenco'),
    (3, interval '20 hours 30 minutes', 'Chispas en el escenario',      'Los Paraguas Eléctricos', 'Nave Paraguas',         'Barcelona', 41.4036,  2.1744, 'Rock'),
    (4, interval '19 hours',            'Última parada: medianoche',    'Cuarteto Tranvía Azul',   'Café Tranvía',          'Madrid',    40.4095, -3.6931, 'Jazz'),
    (5, interval '22 hours 30 minutes', 'Inmersión total',              'Neón Submarino',          'Club Escafandra',       'Valencia',  39.4699, -0.3763, 'Electrónica'),
    (6, interval '20 hours',            'Órbita de bolsillo',           'Satélite de Hojalata',    'Teatro Cohete',         'Bilbao',    43.2630, -2.9350, 'Pop'),
    (7, interval '20 hours',            'Canciones con mala cobertura', 'Las Antenas Dormidas',    'Sala Tejado',           'Barcelona', 41.3888,  2.1590, 'Indie'),
    (8, interval '20 hours 30 minutes', 'Ruido para llevar',            'Niebla Portátil',         'Almacén Bruma',         'Málaga',    36.7213, -4.4214, 'Rock')
)
insert into events (title, artist_name, venue_name, venue_address, date, lat, lng, genre, created_by_user_id)
select
  d.title, d.artist_name, d.venue_name, d.city || ' (recinto inventado)',
  date_trunc('day', now() at time zone 'utc') + d.week * interval '7 days' + d.start_utc,
  d.lat, d.lng, d.genre, a.id
from demo d
cross join account a
where not exists (
  select 1 from events e where e.created_by_user_id = a.id and e.artist_name = d.artist_name
)
order by d.week
returning id, artist_name, date;
