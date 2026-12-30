// Before the first picture: the language, direction and theme that were chosen, so that a page does not start light or from
// the other side. A file of its own, because the content policy allows no script inside the page. Everything else is applied
// by the application itself (App.tsx), which also checks the settings.
try {
  const s = JSON.parse(localStorage.getItem('algevia:v2:settings')) ?? {};
  const root = document.documentElement;
  if (s.language === 'en') {
    root.lang = 'en';
    root.dir = 'ltr';
  }
  const dark = s.theme === 'dark' || (s.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', dark);
} catch {
  // no storage: the application starts with its defaults
}
