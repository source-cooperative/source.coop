// Accounts & access. Content lives in content/accounts.js.
function accountGuide([label, path]) {
  return ext(esc(label), "https://docs.source.coop/" + path);
}

function accountTable(columns, rows, label) {
  return `<table class="comparison" aria-labelledby="${label}">
    <thead><tr>${columns.map((name) => `<th scope="col">${esc(name)}</th>`).join("")}</tr></thead>
    <tbody>${rows
      .map(
        ([name, value, guide]) => `<tr><th scope="row">${esc(name)}</th>
    <td>${guide ? accountGuide([value, guide]) : esc(value)}</td></tr>`,
      )
      .join("")}</tbody>
  </table>`;
}

function accountNext(id, text) {
  return `<a class="advance" href="#${id}">${icon("down")} ${text}</a>`;
}

const accountName = (id) => {
  const known = publisherName(id);
  return known === id ? CONTENT.accounts.yourRoles.names[id] || id : known;
};
const roleName = (rank) => CONTENT.accounts.roles.roles[rank].name;

// Every account the signed-in person holds a role in, each followed by its single products.
function viewerRoles() {
  if (!identity) return [];
  const best = new Map();
  for (const m of identity.members) {
    const key = m.membership_account_id + (m.product_id ? "/" + m.product_id : "");
    best.set(key, Math.max(best.get(key) || 0, roleIds.indexOf(m.role)));
  }
  return [...best]
    .map(([key, rank]) => ({ key, account: key.split("/")[0], product: key.split("/")[1], rank }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

// You, the organizations you belong to and your role in each: left to right, or as a list on narrow screens.
const SHOWN = 2; // Someone in many organizations sees the ones they can do most in.
const ACCOUNT_STEPS = 4;
function accountsScene() {
  const a = CONTENT.accounts.accounts;
  const own = viewerRoles().sort((x, y) => y.rank - x.rank);
  const orgs = own.length
    ? own.map((r) => ({
        name: accountName(r.account),
        product: r.product,
        role: roleName(r.rank),
      }))
    : identity
      ? []
      : a.examples.map(({ account, role }) => ({ name: accountName(account), role }));
  const shown = orgs.slice(0, SHOWN);
  const n = shown.length;
  const branches = shown
    .map((_, i) => {
      const y = ((i + 0.5) / n) * 240;
      const bend = Math.sign(Math.round(y - 120)) * 16;
      return `<path d="M0 120H${bend ? `68 Q84 120 84 ${120 + bend} V${y - bend} Q84 ${y} 100 ${y} H` : ""}400"/>`;
    })
    .join("");
  return `<section class="scene" id="accounts" data-step="0"><div class="stage">
    <div class="heading"><h1 id="accounts-title">${a.title}</h1></div>
    <div class="membership${identity ? " mine" : ""}" style="--orgs:${Math.max(1, n)}" role="group" aria-label="${a.diagramLabel}">
      <div class="person">
        <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8">
          <circle cx="16" cy="10" r="6.5"/><path d="M4 29v-2a12 8 0 0 1 24 0v2Z"/>
        </svg>
        <div><b>${identity ? esc(identity.id) : a.person}</b><span>${a.type}</span></div>${identity ? `<i class="you">${a.person}</i>` : ""}
      </div>
      <svg class="branches" aria-hidden="true" viewBox="0 0 400 240" preserveAspectRatio="none">${branches}</svg>
      ${shown
        .map(
          (org) => `<div class="membership-org">
        <span class="assignment">${org.role}</span>
        <div class="organization">${icon("team")}<div><b>${esc(org.name)}</b>${org.product ? `<span>${esc(org.product)}</span>` : ""}</div></div>
      </div>`,
        )
        .join("")}
      ${identity ? "" : `<p class="membership-note">${a.example}</p>`}
      ${orgs.length > n ? `<a class="membership-note" href="#your-roles">${a.more(orgs.length - n)}</a>` : ""}
    </div>
    <div class="tables approvals">${accountTable(a.columns, a.rows, "accounts-title")}</div>
    </div>${accountNext("roles", a.next)}</section>`;
}

let accountsView;
function initAccounts(signal) {
  const scene = $("#accounts"),
    last = ACCOUNT_STEPS - 1;
  let step = 0;
  function show(index) {
    step = index;
    scene.dataset.step = index;
    for (const org of $$(".membership-org", scene)) {
      org.setAttribute("aria-hidden", String(index < 1));
      $(".assignment", org).setAttribute("aria-hidden", String(index < 2));
    }
    // The table waits its turn in slides only.
    $(".approvals", scene).inert = slides && index < last;
  }
  accountsView = {
    step(dir) {
      if (step + dir < 0 || step + dir > last) return false;
      show(step + dir);
      return true;
    },
    reset: (dir) => show(dir < 0 ? last : 0),
  };
  if (slides) return show(0);
  if (reduce.matches || Visits.has("accounts")) return show(last);
  show(0);
  // The page draws once, in one quick move, when the drawing comes into view. Slides go step by step, by key.
  const draw = () => {
    Visits.add("accounts");
    show(last);
  };
  Dither.reach($(".membership", scene), draw, signal);
}

// Product and organization permissions can highlight different columns.
function cellMark(value) {
  const r = CONTENT.accounts.roles;
  return value
    ? icon("tick") + `<span class="sr">${r.yes}</span>`
    : `<span class="no" aria-hidden="true">–</span><span class="sr">${r.no}</span>`;
}

// The selector changes this comparison only. The walkthrough keeps the chosen public product.
function roleContext(account) {
  if (!identity) return null;
  const [publisher, id] = product.product.split("/");
  const options = [...new Set([publisher, ...identity.organizations])];
  const rank = (owner, productId) => identity.members.reduce((best, m) =>
    m.membership_account_id === owner && (m.product_id || undefined) === productId
      ? Math.max(best, roleIds.indexOf(m.role)) : best, 0);
  // With the default example and no matching role, start with an actual membership.
  const relevant = rank(publisher) || rank(publisher, id) || publisher === identity.id;
  account ??= product.product === ftw && !relevant ? identity.organizations[0] || publisher : publisher;
  const personal = account === identity.id;
  const selected = account === publisher;
  const orgRank = rank(account);
  const productRank = personal ? 4 : Math.max(orgRank, selected ? rank(account, id) : 0);
  return { account, personal, selected, options, orgRank, productRank };
}

function roleSelector(member) {
  if (!member) return "";
  const r = CONTENT.accounts.roles;
  const name = account => account === identity.id ? r.personal : publisherName(account);
  const options = member.options.map(account =>
    `<option value="${esc(account)}"${account === member.account ? " selected" : ""}>${esc(name(account))}</option>`
  ).join("");
  const choice = member.options.length > 1
    ? `<label class="role-select">${icon("team")}<select aria-label="${r.organization}">${options}</select></label>`
    : `<b>${esc(name(member.account))}</b>`;
  return `<div class="role-context">${choice}<span role="status">${roleSummary(member)}</span></div>`;
}

function roleSummary(member) {
  const r = CONTENT.accounts.roles;
  const role = r.roles[member.productRank].name;
  if (!member.selected) return role + " across the organization";
  const storage = product.writable === false ? " · " + r.readOnly : "";
  const organization = member.orgRank && member.orgRank !== member.productRank
    ? r.roles[member.orgRank].name + " in the organization · " : "";
  const productOnly = !member.personal && !member.orgRank && member.productRank > 0;
  return `${organization}${role} on ${esc(product.product)}${storage}${productOnly ? " · " + r.noOrganizationRole : ""}`;
}

function roleTable(member) {
  const r = CONTENT.accounts.roles;
  const selected = member?.productRank ?? 0;
  const highlight = (i, rank) => i === rank ? "role-highlight" : "";
  const head = r.roles.map(({ name }, i) =>
    `<th scope="col" data-col="${i}" class="${highlight(i, selected)}">${member
      ? `<span>${name}</span>${i === selected ? `<small>${r.you}</small>` : ""}`
      : `<button type="button" aria-pressed="${i === selected}" data-role="${i}">${name}</button>`}</th>`
  ).join("");
  const groups = r.groups.map((g, index) => {
    const organization = index === 1;
    if (member?.personal && organization) return "";
    const rank = organization && member ? member.orgRank : selected;
    const cells = minimum => r.roles.map((_, i) => {
      const marker = organization && rank !== selected && i === rank ? `<small>${r.you}</small>` : "";
      const value = minimum == null ? marker : cellMark(i >= minimum);
      return `<td data-col="${i}" class="${highlight(i, rank)}">${value}</td>`;
    }).join("");
    return `<tbody${organization ? "" : ' aria-labelledby="product-permissions"'}>
      ${organization ? `<tr class="group"><th scope="rowgroup">
        <span class="role-scope"><span>${g.name}</span>${inlineHelp("organization-tip", g.helpLabel, g.help)}</span>
      </th>${cells()}</tr>` : ""}
      ${g.abilities.map(([label, minimum]) => `<tr><th scope="row">${label}</th>${cells(minimum)}</tr>`).join("")}</tbody>`;
  }).join("");
  return `<thead><tr><th id="product-permissions" scope="col">${r.groups[0].name}</th>${head}</tr></thead>${groups}`;
}

function rolesScene() {
  const r = CONTENT.accounts.roles;
  const member = roleContext();
  return `<section class="scene compact" id="roles"><div class="stage">
    <div class="heading"><h2>${r.title}</h2>${roleSelector(member)}</div>
    <div class="tables"><table class="matrix" aria-label="${r.title}">${roleTable(member)}</table>
      <p class="footnote">${r.notes.map((note) => `<span>${note}</span>`).join(" ")}</p>
    </div></div>${identity ? accountNext("your-roles", CONTENT.accounts.yourRoles.title) : accountNext("visibility", r.next)}</section>`;
}

// All of a signed-in person's roles, next to an organization they are not in.
function yourRolesScene() {
  if (!identity) return "";
  const y = CONTENT.accounts.yourRoles;
  const own = viewerRoles();
  const other = y.others.find((id) => id !== identity.id && !own.some((r) => r.account === id));
  const rows = [
    { name: identity.id, detail: y.personal, rank: 4 },
    ...own.map((r) => ({ name: accountName(r.account), detail: r.product, rank: r.rank })),
    ...(other ? [{ name: accountName(other), rank: 0, outside: true }] : []),
  ];
  return `<section class="scene compact" id="your-roles"><div class="stage">
    <div class="heading"><h2 id="your-roles-title">${y.title}</h2></div>
    <div class="tables"><table aria-labelledby="your-roles-title">
      <thead><tr>${[...y.columns, ...y.abilities.map(([name]) => name)].map((name) => `<th scope="col">${name}</th>`).join("")}</tr></thead>
      <tbody>${rows
        .map(
          (r) => `<tr class="${r.outside ? "outside" : ""}"><th scope="row">${esc(r.name)}${r.detail ? `<small>${esc(r.detail)}</small>` : ""}</th>
        <td><b>${r.outside ? y.outside : roleName(r.rank)}</b></td>${y.abilities
          .map(([, minimum]) => `<td>${cellMark(r.rank >= minimum)}</td>`)
          .join("")}</tr>`,
        )
        .join("")}</tbody>
    </table></div>
    </div>${accountNext("visibility", y.next)}</section>`;
}

function visibilityScene() {
  const v = CONTENT.accounts.visibility;
  return `<section class="scene" id="visibility"><div class="stage">
    <div class="heading"><h2>${v.title}</h2></div>
    <dl class="visibility-levels">${v.levels.map(([name, description, note]) =>
      `<div><dt>${name}</dt><dd>${description}</dd>${note ? `<dd class="footnote">${note}</dd>` : ""}</div>`
    ).join("")}</dl>
    </div>${accountNext("service", v.next)}</section>`;
}

// What signs in, the service account and what it can reach: left to right, or top to bottom on narrow screens.
function serviceScene() {
  const s = CONTENT.accounts.service;
  const box = (end, side, i) =>
    `<div class="organization" data-${side}="${i}">${icon(end.icon)}<div><b>${end.name}</b><span>${end.detail.replace(/\/(.+)/, "/<wbr><i>$1</i>")}</span></div></div>`;
  const label = (end, side, i) => `<span class="assignment" data-${side}="${i}">${end.by}</span>`;
  // Two lines into one, drawn for the left. CSS turns them round for the other side.
  const lines = (side) => `<svg class="service-lines across" data-side="${side}" viewBox="0 0 100 240" preserveAspectRatio="none" aria-hidden="true">
        <path data-${side}="0" d="M0 60H38Q50 60 50 76V104Q50 120 62 120H100"/><path data-${side}="1" d="M0 180H38Q50 180 50 164V136Q50 120 62 120H100"/></svg>
      <svg class="service-lines down" data-side="${side}" viewBox="0 0 240 100" preserveAspectRatio="none" aria-hidden="true">
        <path data-${side}="0" d="M57 0V46Q57 60 67 60H110Q120 60 120 74V100"/><path data-${side}="1" d="M183 0V46Q183 60 173 60H130Q120 60 120 74V100"/></svg>`;
  return `<section class="scene compact" id="service"><div class="stage">
    <div class="heading"><h2>${s.title}</h2></div>
    <div class="service-map" role="group" aria-label="${s.diagramLabel}">
      ${lines("in")}
      ${s.from.map((end, i) => box(end, "in", i) + label(end, "in", i)).join("")}
      <div class="person">${icon("code")}<div><b>${s.account.name}</b><span>${s.account.type}</span><span>${s.account.owner}</span></div></div>
      ${lines("out")}
      ${s.to.map((end, i) => label(end, "out", i) + box(end, "out", i)).join("")}
    </div>
    <div class="service-foot">${accountGuide(s.guide)}<span>${s.example}</span></div>
    </div></section>`;
}

function initAccountsPage() {
  const controller = new AbortController();
  initHelp(controller.signal);
  initAccounts(controller.signal);
  const matrix = $(".matrix");
  const selector = $(".role-select select");
  if (selector) selector.onchange = () => {
    const member = roleContext(selector.value);
    $(".role-context [role=status]").innerHTML = roleSummary(member);
    matrix.innerHTML = roleTable(member);
  };
  const buttons = $$("[data-role]", matrix);
  if (buttons.length) {
    const highlight = (index) => {
      for (const cell of $$("[data-col]", matrix))
        cell.classList.toggle("role-highlight", +cell.dataset.col === index);
      for (const b of buttons) b.setAttribute("aria-pressed", String(+b.dataset.role === index));
    };
    document.addEventListener(
      "keydown",
      (event) => {
        if ($("#roles").hidden || $("dialog[open]") || event.altKey || event.ctrlKey || event.metaKey) return;
        if (!slides && !event.target.matches("[data-role]")) return;
        if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
        event.preventDefault();
        const current = buttons.findIndex((b) => b.getAttribute("aria-pressed") === "true");
        const next = (current + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
        if (!slides) buttons[next].focus();
        highlight(next);
      },
      { signal: controller.signal },
    );
    matrix.onpointerover = (event) => {
      const cell = event.target.closest("[data-col]");
      if (cell) highlight(+cell.dataset.col);
    };
    buttons.forEach((b, i) => (b.onfocus = b.onclick = () => highlight(i)));
  }
  return () => controller.abort();
}

definePage("accounts", {
  render: () => accountsScene() + rolesScene() + yourRolesScene() + visibilityScene() + serviceScene(),
  init: initAccountsPage,
  rail: CONTENT.accounts.rail,
  step: (scene, dir) => scene.id === "accounts" && accountsView.step(dir),
  resetSteps: (scene, dir) => scene.id === "accounts" && accountsView.reset(dir),
  followsProduct: true,
  followsIdentity: true,
});
