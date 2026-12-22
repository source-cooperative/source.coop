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

function accountHeading(id, level = "h2") {
  const section = CONTENT.accounts[id];
  return `<div class="heading"><${level} id="${id}-title">${section.title}</${level}>
    <button class="more" type="button" aria-haspopup="dialog" aria-controls="${id}-details">${CONTENT.accounts.details} <span aria-hidden="true">+</span></button></div>`;
}

function accountDialog(id) {
  const section = CONTENT.accounts[id],
    label = id + "-detail-title";
  return `<dialog closedby="any" id="${id}-details" aria-labelledby="${label}">
    <button type="button" class="close" aria-label="Close">×</button>
    <h2 id="${label}">${section.detailTitle}</h2>
    ${accountTable(section.columns, section.rows, label) + accountGuide(section.guide)}
  </dialog>`;
}

function accountNext(id, text) {
  return `<a class="advance" href="#${id}">${icon("down")} ${text}</a>`;
}

// The same two branches read left to right on desktop, top to bottom on narrow screens.
function accountsScene() {
  const a = CONTENT.accounts.accounts;
  return `<section class="scene" id="accounts" data-step="0">
    <div class="account-hold">
      <div>${accountHeading("accounts", "h1")}
        <p class="account-line" aria-live="polite">${a.steps.map(([, text]) => `<span>${text}</span>`).join("")}</p>
      </div>
      <div class="membership" role="group" aria-label="${a.exampleLabel}">
        <div class="person">
          <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8">
            <circle cx="16" cy="10" r="6.5"/><path d="M4 29v-2a12 8 0 0 1 24 0v2Z"/>
          </svg>
          <div><b>${a.person}</b><span>${a.type}</span></div>
        </div>
        <div class="branches" aria-hidden="true">
          <svg class="across" viewBox="0 0 400 240" preserveAspectRatio="none">
            <path pathLength="1" d="M0 120H68 Q84 120 84 104V16 Q84 0 100 0H400"/>
            <path pathLength="1" d="M0 120H68 Q84 120 84 136V224 Q84 240 100 240H400"/>
          </svg>
          <svg class="down" viewBox="0 0 300 160" preserveAspectRatio="none">
            <path pathLength="1" d="M150 0V22 Q150 34 138 34H12 Q0 34 0 46V160"/>
            <path pathLength="1" d="M150 0V22 Q150 34 162 34H288 Q300 34 300 46V160"/>
          </svg>
        </div>
        ${a.examples
          .map(
            ([name, role]) => `<div class="membership-org">
          <div class="organization">${icon("team")}<b>${esc(name)}</b></div>
          <span class="assignment">${role}</span>
        </div>`,
          )
          .join("")}
      </div>
      <div class="account-steps" role="group" aria-label="${a.title}">
        ${a.steps.map(([name]) => `<button type="button" aria-label="${name}">${name}</button>`).join("")}
      </div>
      ${accountNext("roles", a.next)}
    </div>
    ${accountDialog("accounts")}
  </section>`;
}

function initAccounts(signal) {
  const scene = $("#accounts"),
    hold = $(".account-hold", scene);
  const steps = $$(".account-steps button", scene),
    lines = $$(".account-line span", scene);
  let step;
  function show(index) {
    if (step === index) return;
    step = index;
    scene.dataset.step = index;
    steps.forEach((b, i) => {
      b.setAttribute("aria-pressed", String(i === index));
      lines[i].setAttribute("aria-hidden", String(i !== index));
    });
    for (const org of $$(".membership-org", scene)) {
      org.setAttribute("aria-hidden", String(index === 0));
      $(".assignment", org).setAttribute("aria-hidden", String(index < 2));
    }
  }
  function position() {
    return {
      distance: scene.clientHeight - hold.offsetHeight,
      offset: parseFloat(getComputedStyle(hold).top) - scene.getBoundingClientRect().top,
    };
  }
  function sync() {
    const { distance, offset } = position();
    // Reveal the complete example without extra scrolling in short windows and reduced motion.
    if (distance <= 0) return show(steps.length - 1);
    const progress = offset / distance;
    show(progress < 0.18 ? 0 : progress < 0.6 ? 1 : 2);
  }
  function select(index) {
    if (!slides) {
      const { distance, offset } = position();
      if (distance > 0) {
        const fraction = [0, 0.4, 0.8][index];
        scrollTo({ top: scrollY - offset + distance * fraction, behavior: "instant" });
      }
    }
    show(index);
  }
  steps.forEach((button, i) => (button.onclick = () => select(i)));
  if (slides) {
    show(0);
    document.addEventListener(
      "keydown",
      (event) => {
        if (scene.hidden || $("dialog[open]") || event.altKey || event.ctrlKey || event.metaKey) return;
        if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
        event.preventDefault();
        select((step + (event.key === "ArrowDown" ? 1 : -1) + steps.length) % steps.length);
      },
      { signal },
    );
  } else {
    window.addEventListener(
      "scroll",
      () => {
        if (!reduce.matches && scene.clientHeight > hold.offsetHeight) sync();
      },
      { passive: true, signal },
    );
    window.addEventListener("resize", sync, { signal });
    reduce.addEventListener("change", sync, { signal });
    sync();
  }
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
  return `${organization}${role} on ${esc(product.product)}${storage}`;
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
    const hint = member ? (organization && !rank ? "No organization role" : r.roles[rank].name) : g.hint;
    const cells = minimum => r.roles.map((_, i) => {
      const marker = organization && rank !== selected && i === rank ? `<small>${r.you}</small>` : "";
      const value = minimum == null ? marker : cellMark(i >= minimum);
      return `<td data-col="${i}" class="${highlight(i, rank)}">${value}</td>`;
    }).join("");
    return `<tbody>
      <tr class="group"><th scope="rowgroup">${g.name}<small>${hint}</small></th>${cells()}</tr>
      ${g.abilities.map(([label, minimum]) => `<tr><th scope="row">${label}</th>${cells(minimum)}</tr>`).join("")}</tbody>`;
  }).join("");
  return `<thead><tr><th scope="col">${r.caption}</th>${head}</tr></thead>${groups}`;
}

function rolesScene() {
  const r = CONTENT.accounts.roles;
  const member = roleContext();
  return `<section class="scene compact" id="roles"><div class="stage">
    <div class="heading"><h2>${r.title}</h2>${roleSelector(member)}</div>
    <div class="tables"><table class="matrix" aria-label="${r.caption}">${roleTable(member)}</table>
      <p class="note">${r.note}</p>
    </div></div>${accountNext("visibility", r.next)}</section>`;
}

function visibilityScene() {
  const v = CONTENT.accounts.visibility;
  return `<section class="scene compact" id="visibility"><div class="stage">
    <div class="heading"><h2>${v.title}</h2></div>
    <div class="tables"><table aria-label="${v.caption}">
      <thead><tr><th scope="col">${v.caption}</th>${v.levels.map((name) => `<th scope="col"><span>${name}</span></th>`).join("")}</tr></thead>
      <tbody>${v.rows.map(([label, ...row]) => `<tr><th scope="row">${label}</th>${row.map((value) => `<td>${cellMark(value)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table><p class="note">${v.note}</p></div>
    </div>${accountNext("service", v.next)}</section>`;
}

function serviceScene() {
  const s = CONTENT.accounts.service;
  return `<section class="scene compact" id="service"><div class="stage">
    <div class="heading"><h2 id="service-title">${s.title}</h2><p class="account-line">${s.line}</p></div>
    <div class="machine">
      <img src="media/machine.svg" alt="" width="216" height="180">
      <div><table aria-labelledby="service-title"><tbody>
        ${s.rows.map(([name, value]) => `<tr><th scope="row">${name}</th><td>${value}</td></tr>`).join("")}
      </tbody></table>${accountGuide(s.guide)}</div>
    </div>
    </div>${nextPage("hood")}</section>`;
}

function initAccountsPage() {
  const controller = new AbortController();
  initAccounts(controller.signal);
  for (const button of $$("main .more")) {
    const dialog = document.getElementById(button.getAttribute("aria-controls"));
    button.onclick = () => dialog.showModal();
    $(".close", dialog).onclick = () => dialog.close();
    dialog.onkeydown = (event) => event.stopPropagation();
  }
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
  render: () => accountsScene() + rolesScene() + visibilityScene() + serviceScene(),
  init: initAccountsPage,
  rail: CONTENT.accounts.rail,
  followsProduct: true,
  followsIdentity: true,
});
