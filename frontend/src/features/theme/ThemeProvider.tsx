// src/features/theme/ThemeProvider.tsx
// Gestión de modo claro/oscuro persistente en localStorage.
// Aplica la clase `dark` en <html> para que Tailwind y los estilos
// globales de .dark se activen.
import { createContext, useContext, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

interface ThemeContextType {
  theme: Theme
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextType | null>(null)

/** Proveedor de tema. Lee la preferencia guardada al montar y la
  refleja en la clase `dark` de <html> y en localStorage. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // The saved preference is read once, when the state is created: no effect is needed for it.
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('smart-routes.theme')
    return saved === 'dark' ? 'dark' : 'light'
  })

  useEffect(() => {
    localStorage.setItem('smart-routes.theme', theme)
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme(): ThemeContextType {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme debe usarse dentro de <ThemeProvider>')
  }
  return ctx
}
