import "@fontsource-variable/geist"
import "./globals.css"

import type { Metadata } from "next"

import AuthProvider from "@/components/auth/AuthProvider"
import { DemoBanner } from "@/demo/shim"

export const metadata: Metadata = {
  title: "ThreatScan demo",
  description: "Live demo of ThreatScan, open-source threat modeling with STRIDE, LINDDUN and AI threats, with sample data",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased" style={{ ["--font-geist-sans" as string]: "'Geist Variable', sans-serif" }}>
      <body className="min-h-full">
        <DemoBanner />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  )
}
