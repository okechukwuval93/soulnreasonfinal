
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js').catch(() => {
        // Silent fail — site still works fully as a normal webpage without the service worker.
      });
    });
  }
