let installPrompt: any = null;
let installListenersBound = false;

function bindInstallPrompt() {
  if (installListenersBound || typeof window === 'undefined') return;
  installListenersBound = true;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    window.dispatchEvent(new CustomEvent('photo-plan-install-ready'));
  });
}

export async function promptInstallPlanPWA(): Promise<boolean> {
  bindInstallPrompt();
  if (!installPrompt) return false;
  try {
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    installPrompt = null;
    return choice?.outcome === 'accepted';
  } catch {
    return false;
  }
}

export function canInstallPlanPWA(): boolean {
  bindInstallPrompt();
  return Boolean(installPrompt);
}

export async function registerPlanServiceWorker(): Promise<void> {
  bindInstallPrompt();
  if (typeof document !== 'undefined' && !document.querySelector('link[data-photo-plan-manifest]')) {
    const manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = '/photo-plan.webmanifest';
    manifest.setAttribute('data-photo-plan-manifest', 'true');
    document.head.appendChild(manifest);
    const theme = document.createElement('meta');
    theme.name = 'theme-color';
    theme.content = '#0b0c0e';
    document.head.appendChild(theme);
  }
  if (
    typeof window === 'undefined' ||
    !import.meta.env.PROD ||
    !('serviceWorker' in navigator)
  ) {
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register('/plan-sw.js', {
      scope: '/',
    });
    await navigator.serviceWorker.ready;
    const worker = registration.active || navigator.serviceWorker.controller;
    if (!worker) return;
    const urls = new Set<string>();
    document
      .querySelectorAll<HTMLScriptElement>('script[src]')
      .forEach((node) => {
        if (node.src) urls.add(node.src);
      });
    document
      .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href], link[rel="modulepreload"][href]')
      .forEach((node) => {
        if (node.href) urls.add(node.href);
      });
    if (typeof performance !== 'undefined') {
      performance
        .getEntriesByType('resource')
        .forEach((entry) => {
          const name = (entry as PerformanceResourceTiming).name;
          if (name && /\.(?:js|css)(?:\?|$)/i.test(name)) urls.add(name);
        });
    }
    worker.postMessage({ type: 'CACHE_URLS', urls: Array.from(urls) });
  } catch {
    // PWA 是可选增强：注册失败不影响在线功能，IndexedDB 仍正常工作。
  }
}
