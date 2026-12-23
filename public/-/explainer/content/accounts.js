// Words, sample data and source references for Accounts & access.
window.CONTENT = window.CONTENT || {};
CONTENT.accounts = {
  rail: {
    accounts: "Accounts",
    roles: "Permissions",
    "your-roles": "Your roles",
    visibility: "Visibility",
    service: "Service accounts",
  },
  accounts: {
    title: "Accounts",
    person: "You",
    type: "Individual account",
    // The organizations are real. These memberships are only an example: a signed-in person sees their own.
    examples: [
      { account: "planet", role: "Writer" },
      { account: "ftw", role: "Owner" },
    ],
    example: "Example",
    diagramLabel: "Memberships",
    more: (n) => "+ " + n + " more",
    // What needs approval, under the drawing.
    columns: ["Action", "What you need"],
    rows: [
      ["Read public data", "No account"],
      ["Join an organization", "An account and an invitation"],
      ["Publish a product", "Publishing access", "create-a-data-product"],
      [
        "Create an organization",
        "Source approval",
        "create-an-account#creating-an-organizational-account",
      ],
      ["Connect a bucket", "Source approval", "bring-your-own-bucket"],
    ],
    source: [
      "source.coop:src/types/shared.ts",
      "source.coop:src/lib/api/authz.ts",
      "source.coop:src/types/account.ts",
      "source.coop:src/types/membership.ts",
      "source.coop:src/lib/operations/memberships.ts",
    ],
    next: "Permissions",
  },
  roles: {
    title: "Permissions",
    organization: "Organization",
    personal: "Personal account",
    noOrganizationRole: "No organization role",
    you: "You",
    yes: "Yes",
    no: "No",
    roles: [
      { id: "", name: "Visitor" },
      { id: "read_data", name: "Reader" },
      { id: "write_data", name: "Writer" },
      { id: "maintainers", name: "Maintainer" },
      { id: "owners", name: "Owner" },
    ],
    groups: [
      {
        name: "Product",
        abilities: [
          ["Read public files", 0],
          ["Read restricted files¹", 1],
          ["Upload or edit files²", 2],
          ["Edit details", 3],
          ["View full analytics", 3],
          ["Invite members", 3],
          ["Deactivate product³", 3],
          ["Assign owners", 4],
          ["Delete product", 4],
        ],
      },
      {
        name: "Organization",
        helpLabel: "How do organization roles work?",
        help: "You can have different roles on different products within the same organization.",
        abilities: [
          ["Create products", 3],
          ["Manage connections⁴", 3],
        ],
      },
    ],
    notes: [
      "¹ Where restricted access is available.",
      "² Requires writable storage.",
      "³ Only Source can reactivate a product.",
      "⁴ Source must approve your bucket.",
    ],
    readOnly: "Read-only storage",
    next: "Visibility",
    source: [
      "source.coop:src/types/membership.ts",
      "source.coop:src/lib/api/authz.ts",
      "source.coop:src/lib/operations/mirrors.ts",
    ],
  },
  // Signed-in people only: every role they hold, then an organization they are not in.
  yourRoles: {
    title: "Your roles",
    columns: ["Account", "Role"],
    // The lowest role that can do each, as in the table above.
    abilities: [
      ["Read restricted files", 1],
      ["Upload files", 2],
      ["Edit details", 3],
      ["Assign owners", 4],
    ],
    personal: "Personal account",
    outside: "Not a member",
    // First one the person has no role in.
    others: ["planet", "ftw", "fika", "tessera", "protomaps", "ctrees"],
    names: { tessera: "Tessera", protomaps: "Protomaps", ctrees: "CTrees" },
    next: "Visibility",
  },
  visibility: {
    title: "Visibility",
    levels: [
      ["Public", "Anyone can find and access it."],
      ["Unlisted", "Anyone with the link can access it."],
      ["Restricted¹", "Only members can access it.", "¹ Currently unavailable on Source-managed storage."],
    ],
    next: "Service accounts",
    source: [
      "source.coop:src/types/product.ts",
      "source.coop:src/lib/api/authz.ts",
      "source.coop:src/types/data-connection.ts",
    ],
  },
  service: {
    title: "Service accounts",
    // The drawing: what signs in, the account, then the products it can reach. The names are an example.
    diagramLabel: "How a service account works",
    from: [
      { icon: "github", name: "GitHub Actions", detail: "One repository and branch", by: "Token" },
      { icon: "server", name: "Server or instrument", detail: "Any scheduled job", by: "API key" },
    ],
    account: { name: "nightly-sync", type: "Service account", owner: "Owned by your-org" },
    to: [
      { icon: "folder", name: "Climate Data", detail: "your-org/climate-data", by: "Read and write" },
      { icon: "folder", name: "Reference Data", detail: "your-org/reference-data", by: "Read" },
    ],
    example: "Example",
    guide: ["Set up a service account", "automated-access"],
    source: [
      "source.coop:src/types/account.ts",
      "source.coop:src/lib/accounts/service-accounts.ts",
      "source.coop:src/types/account-trust.ts",
    ],
  },
};
