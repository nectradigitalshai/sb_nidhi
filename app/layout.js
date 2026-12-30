import { Plus_Jakarta_Sans } from 'next/font/google'
import './portal.css'

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
})

export const metadata = {
  title: 'SMS Nidhi Limited | Operations',
  robots: { index: false, follow: false },
}

export default function Layout({ children }) {
  return (
    <html lang="en" className={plusJakartaSans.variable}>
      <body className={plusJakartaSans.className}>{children}</body>
    </html>
  )
}
