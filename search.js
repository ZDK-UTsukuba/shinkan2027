(() => {
  const $ = (s) => document.querySelector(s),
    all = (s) => [...document.querySelectorAll(s)];
  const message = (text) => {
    if ($("#message")) {
      $("#message").hidden = false;
      $("#message").textContent = text;
    }
  };
  let fav = new Set(),
    enabled = true,
    map = {};
  const key = "favoriteGroups";
  try {
    const raw = localStorage.getItem(key) || "";
    map = JSON.parse($("main").dataset.redirects);
    fav = new Set(
      raw
        .split(",")
        .filter(Boolean)
        .map((id) => (Object.hasOwn(map, id) && map[id] ? map[id] : id)),
    );
    if (raw && raw !== [...fav].join(","))
      localStorage.setItem(key, [...fav].join(","));
  } catch {
    enabled = false;
    message("お気に入りを読み込めません。ブラウザの保存設定をご確認ください。");
  }
  const form = $("form"),
    cards = all("[data-id]");
  const params = new URLSearchParams(location.search);
  if (form) {
    form.elements.q.value = params.get("q") || "";
    for (const c of all("input[type=checkbox]"))
      c.checked =
        (c.name === "c[]" && !params.has(c.name)) ||
        params.getAll(c.name).includes(c.value);
    let seed = Math.floor((Date.now() + 9 * 3600000) / 43200000);
    if (!params.get("q")) {
      for (let i = cards.length - 1; i > 0; i--) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const j = seed % (i + 1);
        [cards[i], cards[j]] = [cards[j], cards[i]];
      }
      $(".grid").append(...cards);
    }
  }
  const norm = (s) =>
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
  function render(update = false) {
    if ($("#faves-label"))
      $("#faves-label").textContent =
        "お気に入り (" +
        String([...fav].filter((id) => !Object.hasOwn(map, id)).length) +
        ")";
    for (const b of all("[data-favorite]")) {
      const selected = fav.has(b.dataset.favorite);
      b.disabled = !enabled;
      b.setAttribute("aria-pressed", String(selected));

      b.setAttribute(
        "aria-label",
        (b.closest("article")?.querySelector(".name")?.textContent ?? "") +
          (selected ? "をお気に入りから外す" : "をお気に入りに登録する"),
      );
    }
    if (!form) return;
    try {
      const query = new URLSearchParams(new FormData(form));
      const terms = norm(query.get("q") || "")
          .trim()
          .split(/\s+/),
        cats = query.getAll("c[]");
      if (cats.length === 5) query.delete("c[]");
      if (!cats.length) query.set("c[]", "");
      if (!query.get("q")) query.delete("q");
      if (update)
        history.replaceState(null, "", query.size ? "/?" + query : "/");
      let n = 0;
      for (const card of cards) {
        const { words, category, id } = card.dataset;
        card.hidden = !!(
          !cats.includes(category) ||
          (enabled && query.has("f") && !fav.has(id)) ||
          terms.some((t) => !norm(words).includes(t))
        );
        if (!card.hidden) n++;
      }

      $("#empty").hidden = n > 0;
    } catch {
      cards.forEach((card) => (card.hidden = false));

      $("#empty").hidden = cards.length > 0;
      message("検索できなかったため、一覧を表示しています。");
    }
  }
  for (const b of all("[data-favorite]"))
    b.onclick = () => {
      const next = new Set(fav),
        id = b.dataset.favorite;
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(key, [...next].join(","));
        fav = next;
        render();
        if (
          next.has(id) &&
          !matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          b.setAttribute("aria-pressed", "mixed");
          setTimeout(() => {
            if (fav.has(id)) b.setAttribute("aria-pressed", "true");
          }, 1000);
        }
      } catch {
        message("保存できませんでした。ブラウザの設定をご確認ください。");
      }
    };
  $("#faves-delete")?.addEventListener("click", () => {
    if (confirm("お気に入り情報をすべて削除しますか？")) {
      try {
        localStorage.removeItem(key);
        fav.clear();
        render();
        message("お気に入りを削除しました。");
      } catch {
        message("削除できませんでした。");
      }
    }
  });
  if (form) {
    if ("IntersectionObserver" in window)
      new IntersectionObserver(([entry]) =>
        form.classList.toggle("fixed", !entry.isIntersecting),
      ).observe(form.querySelector(".limit"));
    form.oninput = () => render(true);
    form.onsubmit = (e) => {
      e.preventDefault();
      render(true);
    };
  }
  render();
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });
  const events = $("#events");
  if (events)
    fetch("/activities.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .then((data) => {
        const key = events.dataset.key;
        if (!Object.hasOwn(data, key)) return;
        for (const text of data[key]) {
          if (typeof text !== "string") continue;
          const p = document.createElement("p");
          p.textContent = text;
          events.append(p);
          events.hidden = false;
        }
      })
      .catch(() => {});
})();
