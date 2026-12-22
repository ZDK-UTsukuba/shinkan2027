
(() => {
  let version;
  async function refresh() {
    try {
      const response = await fetch("/demo-version", { cache: "no-store" });
      if (!response.ok) return;
      const state = await response.json();
      if (version && version !== state.version) {
        const org = location.pathname.match(/^\/orgs\/([^/]+)/);
        if (org && !state.ids.includes(org[1])) {
          const { redirects } = await (await fetch("/organizations.json", { cache: "no-store" })).json();
          const target = Object.hasOwn(redirects, org[1]) && redirects[org[1]];
          location.replace(target ? "/orgs/" + target : "/");
        } else location.reload();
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
