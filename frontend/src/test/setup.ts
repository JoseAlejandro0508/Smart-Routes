import '@testing-library/jest-dom/vitest'

// Los tests se escriben contra los textos en español: fijamos el idioma antes
// de inicializar i18next para que la detección del navegador (jsdom = en-US)
// no cambie las expectativas.
if (typeof localStorage !== 'undefined') {
  localStorage.setItem('smart-routes.language', 'es')
  await import('../i18n')
}
