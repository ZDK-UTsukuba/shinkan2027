
(() => {
  let version;
  async function refresh() {
    try {
      const response = await fetch("/demo-version", { cache: "no-store" });
      if (!response.ok) return;
      const state = await response.json();
      if (version && version !== state.version) {
        const org = location.pathname.match(/^\/orgs\/([^/]+)/);
        if (org && !state.ids.includes(org[1])) location.replace("/");
        else location.reload();
      }
      version = state.version;
    } catch {
      // Resume when the device reconnects to Wi-Fi.
    } finally {
      setTimeout(refresh, 3000);
    }
  }
  refresh();
})();
