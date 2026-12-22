export const categories = Object.freeze({
  athletic_department: "体育系",
  artistic_union: "芸術系",
  cultural_federation: "文化系",
  general: "一般学生団体",
  others: "その他",
});
function ensure(ok, field) {
  if (!ok) throw Error("公開データを確認してください。 " + field);
}
function exact(obj, keys) {
  ensure(
    obj &&
      typeof obj === "object" &&
      !Array.isArray(obj) &&
      Object.keys(obj).length === keys.split(" ").length &&
      keys.split(" ").every((k) => Object.hasOwn(obj, k)),
    "項目構成",
  );
}
const publicKey = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export function validate(data, slots = []) {
  exact(data, "year organizations redirects");
  ensure(
    data.year === 2027 && Array.isArray(data.organizations),
    "年度または団体一覧",
  );
  const ids = new Set();
  for (const org of data.organizations) {
    exact(org, "id attributes");
    const { id, attributes: a } = org;
    ensure(
      typeof id === "string" && id.length <= 64 && publicKey.test(id) && !ids.has(id),
      "公開 ID",
    );
    ids.add(id);
    const strings =
      "name name_kana type short_description contacts_website description activity_date activity_location contacts_x contacts_instagram contacts_line contacts_email";
    exact(a, strings + " tags images");
    for (const k of strings.split(" ")) ensure(typeof a[k] === "string", k);
    ensure(
      a.name.trim() &&
        a.name_kana.trim() &&
        a.description.trim() &&
        Object.hasOwn(categories, a.type),
      "基本情報",
    );
    for (const u of [
      a.contacts_website,
      a.contacts_x,
      a.contacts_instagram,
      a.contacts_line,
    ]) {
      if (!u) continue;
      const url = new URL(u);
      ensure(
        u.startsWith("https://") &&
          url.protocol === "https:" &&
          !url.username &&
          !url.password,
        "URL",
      );
    }
    ensure(
      !a.contacts_email ||
        /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+[.][a-zA-Z]+$/.test(a.contacts_email),
      "メール",
    );
    for (const k of ["tags", "images"])
      ensure(
        a[k] === null ||
          (Array.isArray(a[k]) &&
            a[k].every(
              (v) =>
                typeof v === "string" &&
                (k === "tags" || /^[0-9a-f]{64}$/.test(v)),
            )),
        k,
      );
  }
  ensure(
    data.redirects &&
      typeof data.redirects === "object" &&
      !Array.isArray(data.redirects),
    "転送表",
  );
  for (const [from, to] of Object.entries(data.redirects)) {
    ensure(
      /^[a-zA-Z0-9_-]+$/.test(from) &&
        !ids.has(from) &&
        (to === "" || ids.has(to)),
      "転送先",
    );
  }
  ensure(Array.isArray(slots), "出演枠");
  for (const s of slots) {
    exact(s, "time title orgPageId");
    ensure(
      typeof s.time === "string" &&
        typeof s.title === "string" &&
        (s.orgPageId === null || ids.has(s.orgPageId) ||
          (typeof s.orgPageId === "string" && Object.hasOwn(data.redirects, s.orgPageId) &&
            ids.has(data.redirects[s.orgPageId]))),
      "出演枠の参照",
    );
  }
  return data;
}
