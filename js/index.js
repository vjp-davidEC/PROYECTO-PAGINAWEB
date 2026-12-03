/* ==========================================================================
   index.js — Menú de navegación adaptable de la página principal (index.html)
   Abre y cierra el menú hamburguesa en móviles y lo oculta al pulsar un enlace.
   ========================================================================== */

const menuBtn = document.getElementById('menuBtn');
const navLinks = document.getElementById('navLinks');

if (menuBtn && navLinks) {
  // Alterna la visibilidad del menú desplegable y actualiza accesibilidad (aria-expanded)
  menuBtn.addEventListener('click', () => {
    const open = navLinks.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });

  // Cierra automáticamente el menú al hacer clic en cualquier sección
  navLinks.querySelectorAll('a').forEach((a) =>
    a.addEventListener('click', () => {
      navLinks.classList.remove('open');
      menuBtn.setAttribute('aria-expanded', 'false');
    })
  );
}
