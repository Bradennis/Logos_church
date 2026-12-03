import type { Metadata } from 'next'
import { Space_Grotesk, Sora } from 'next/font/google'
import './globals.css'

// Fonts per the spine: Sora for the light app (default), Space Grotesk for dark
// /ops surfaces; exposed to the frozen tokens as --font-sora / --font-space-grotesk.
const sora = Sora({
  subsets: ['latin'],
  variable: '--font-sora',
  display: 'swap',
})

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'Logos ChM',
    template: '%s · Logos ChM',
  },
  description: 'Logos ChM — church membership & administration.',
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sora.variable} ${spaceGrotesk.variable}`}>
      <body className="bg-page font-ui text-ink-900 antialiased">{children}</body>
    </html>
  )
}
