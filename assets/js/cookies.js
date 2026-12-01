document.addEventListener('DOMContentLoaded', () => {
    const banner = document.getElementById('bannerCookies');
    const btnEntendido = document.getElementById('btnEntendidoCookies');
    if (!banner || !btnEntendido) return;

    const CLAVE = 'daegro_aviso_cookies_visto';

    // El acceso al almacenamiento local puede fallar (por ejemplo, con cookies bloqueadas)
    let visto = false;
    try {
        visto = localStorage.getItem(CLAVE) === 'si';
    } catch (e) {
        // Sin almacenamiento disponible: se mostrará el aviso en cada visita
    }

    if (!visto) banner.hidden = false;

    btnEntendido.addEventListener('click', () => {
        try {
            localStorage.setItem(CLAVE, 'si');
        } catch (e) {
            // Sin almacenamiento disponible: se cierra el aviso solo en esta visita
        }
        banner.hidden = true;
    });
});