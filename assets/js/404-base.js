if (window.location.protocol !== 'file:') {
    const base = document.createElement('base');
    base.href = '/';
    document.head.appendChild(base);
}