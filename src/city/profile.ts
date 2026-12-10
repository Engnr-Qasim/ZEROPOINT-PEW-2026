export type ProfileFields = { first_name: string; last_name: string; username: string; display_name: string }

export function profileFields(form: Pick<FormData, 'get'>): ProfileFields | undefined {
  const first_name = String(form.get('first_name') ?? '').trim()
  const last_name = String(form.get('last_name') ?? '').trim()
  const username = String(form.get('username') ?? '').trim()
  if (!first_name || first_name.length > 60 || !last_name || last_name.length > 60 || !/^[a-zA-Z0-9_]{3,24}$/.test(username)) return
  return { first_name, last_name, username, display_name: first_name + ' ' + last_name }
}
