import { pool } from '../db/pool.js'
import { ApiError } from '../errors.js'

type Charger = {
  id: string
  name: string
  location: string
  available?: boolean
}

export async function listChargers(range?: { from: string; to: string }): Promise<Charger[]> {
  if (range) {
    const { rows } = await pool.query<Charger>(`
      select c.id, c.name, c.location,
        not exists (
          select 1 from public.reservations r
          where r.charger_id = c.id
            and tstzrange(r.starts_at, r.ends_at, '[)') && tstzrange($1, $2, '[)')
        ) as available
      from public.chargers c
      order by c.name
    `, [range.from, range.to])
    return rows
  }

  const { rows } = await pool.query<Charger>(
    'select id, name, location from public.chargers order by name',
  )

  return rows
}

export async function listChargerAvailability(
  id: string, range: { from: string; to: string }, userId: string | undefined,
) {
  const charger = await pool.query('select id from public.chargers where id = $1', [id])
  if (!charger.rows.length) throw new ApiError(404, 'CHARGER_NOT_FOUND', 'Nie znaleziono ładowarki.')

  const { rows } = await pool.query<{ startsAt: Date; endsAt: Date; isOwn: boolean }>(`
    select starts_at as "startsAt", ends_at as "endsAt",
      coalesce(user_id = $4::uuid, false) as "isOwn"
    from public.reservations
    where charger_id = $1
      and tstzrange(starts_at, ends_at, '[)') && tstzrange($2, $3, '[)')
    order by starts_at
  `, [id, range.from, range.to, userId ?? null])
  return rows
}
