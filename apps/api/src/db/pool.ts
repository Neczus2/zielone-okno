import { attachDatabasePool } from '@vercel/functions'
import pg from 'pg'
import { ca } from './supabaseCa.js'

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('Ustaw DATABASE_URL, aby uruchomić API.')
}

if (new URL(connectionString).searchParams.has('sslmode')) {
  throw new Error('Usuń parametr sslmode z DATABASE_URL. API konfiguruje SSL z certyfikatem CA.')
}

export const pool = new pg.Pool({
  connectionString,
  ssl: { ca },
  idleTimeoutMillis: 5000,
  connectionTimeoutMillis: 5000,
})

pool.on('error', (error) => {
  console.error('Błąd połączenia w puli PostgreSQL:', error)
})

attachDatabasePool(pool)
