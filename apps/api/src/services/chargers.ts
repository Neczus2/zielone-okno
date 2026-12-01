import { pool } from '../db/pool.js'

type Charger = {
  id: string
  name: string
  location: string
}

export async function listChargers(): Promise<Charger[]> {
  const { rows } = await pool.query<Charger>(
    'select id, name, location from public.chargers order by name',
  )

  return rows
}
