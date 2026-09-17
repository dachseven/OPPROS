// ============================================================
// disable-devtools.js
// Deshabilita las DevTools en producción
// NOTA: Usuarios técnicos avanzados pueden saltarse esto
// ============================================================

export function disableDevTools() {
  // Solo ejecutar en producción REAL (no en localhost)
  const isDevelopment = 
    location.hostname === 'localhost' || 
    location.hostname === '127.0.0.1' ||
    location.hostname.startsWith('localhost:') ||
    location.hostname.startsWith('127.0.0.1:');

  if (isDevelopment) {
    console.log('✅ Modo desarrollo: DevTools enabled');
    return;
  }

  // ============================================================
  // PRODUCCIÓN: Proteger el código
  // ============================================================

  console.log('%c🔒 ACCESO DENEGADO', 'color: #ff0000; font-size: 20px; font-weight: bold;');
  console.log('%cEsta es una aplicación privada.', 'color: #ff6600; font-size: 12px;');

  // Deshabilitar F12
  document.addEventListener('keydown', (e) => {
    if (e.key === 'F12') {
      e.preventDefault();
    }
  });

  // Deshabilitar Ctrl+Shift+I
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key === 'I') {
      e.preventDefault();
    }
  });

  // Deshabilitar Ctrl+Shift+J
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key === 'J') {
      e.preventDefault();
    }
  });

  // Deshabilitar Ctrl+Shift+C
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key === 'C') {
      e.preventDefault();
    }
  });

  // Deshabilitar Ctrl+U
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'u') {
      e.preventDefault();
    }
  });

  // Deshabilitar click derecho
  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });
}
