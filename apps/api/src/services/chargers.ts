import { pool } from '../db/pool.js'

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
