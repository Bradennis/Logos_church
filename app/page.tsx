import { redirect } from 'next/navigation'

export default function RootPage() {
  // The admin landing route; the auth guard over every route arrives in Story 1.3.
  redirect('/dashboard')
}
