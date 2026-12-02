import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { LoginPage } from './LoginPage'

async function submit(label: string) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Nazwa użytkownika'), 'kierowca')
  await user.type(screen.getByLabelText(/^Hasło$/), 'haslo-testowe')
  await user.click(screen.getAllByRole('button', { name: label }).at(-1)!)
}

it.each([
  [401, 'Zaloguj się', 'Nieprawidłowa nazwa użytkownika lub hasło.'],
  [409, 'Utwórz konto', 'Ta nazwa jest już zajęta.'],
])('pokazuje komunikat formularza dla HTTP %i', async (status, label, message) => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({}, { status })))
  render(<LoginPage onSuccess={vi.fn()} />)
  if (status === 409) await userEvent.click(screen.getByRole('button', { name: label }))
  await submit(label)
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
})

it('przekazuje sesję po zalogowaniu', async () => {
  const session = { token: 'token-testowy', user: { id: '1', username: 'kierowca' } }
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(session)))
  const onSuccess = vi.fn()
  render(<LoginPage onSuccess={onSuccess} />)
  await submit('Zaloguj się')
  expect(onSuccess).toHaveBeenCalledExactlyOnceWith(session)
})
