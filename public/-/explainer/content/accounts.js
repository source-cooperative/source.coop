// Words, sample data and source references for Accounts & access.
window.CONTENT = window.CONTENT || {};
CONTENT.accounts = {
  rail: {
    accounts: "Accounts",
    roles: "Roles",
    visibility: "Visibility",
    service: "Service accounts",
  },
  details: "Details",
  accounts: {
    title: "Accounts",
    steps: [
      ["Individual", "Anyone can create an individual account."],
      ["Organizations", "You can join multiple organizations to publish as a team."],
      ["Roles", "You could be a Writer in one organization and an Owner in another."],
    ],
    person: "You",
    type: "Individual account",
    // The organizations are real. These memberships and roles are only an example.
    examples: [
      ["Planet", "Writer"],
      ["Fields of The World", "Owner"],
    ],
    exampleLabel: "Example memberships",
    detailTitle: "Individual accounts",
    columns: ["Action", "What you need"],
    rows: [
      ["Download public data", "No account"],
      ["Join an organization", "An account and an invitation"],
      ["Publish your own product", "Publishing access", "create-a-data-product"],
      [
        "Create an organization",
        "Approval from Source",
        "create-an-account#creating-an-organizational-account",
      ],
      ["Connect your own bucket", "Approval from Source", "bring-your-own-bucket"],
    ],
    guide: ["Create an account", "create-an-account"],
    source: [
      "source.coop:src/types/shared.ts",
      "source.coop:src/lib/api/authz.ts",
      "source.coop:src/types/account.ts",
      "source.coop:src/types/membership.ts",
      "source.coop:src/lib/operations/memberships.ts",
    ],
    next: "Who can do what?",
  },
  roles: {
    title: "Who can do what?",
    organization: "Organization",
    personal: "Personal account",
    caption: "Permissions",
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
        name: "On a product",
        hint: "role on the product or its organization",
        abilities: [
          ["Read public files", 0],
          ["Read restricted files¹", 1],
          ["Upload or change files²", 2],
          ["Edit product details", 3],
          ["See full analytics", 3],
          ["Invite members", 3],
          ["Deactivate product", 3],
          ["Grant owner access", 4],
          ["Delete product", 4],
        ],
      },
      {
        name: "Across the organization",
        hint: "organization-wide role only",
        abilities: [
          ["Create products", 3],
          ["Manage data connections³", 3],
        ],
      },
    ],
    note: "¹ Where restricted access is available. ² Requires writable storage. ³ Its own buckets need <code>create_data_connections</code>.",
    readOnly: "Read-only storage",
    next: "Who can see the data?",
    source: [
      "source.coop:src/types/membership.ts",
      "source.coop:src/lib/api/authz.ts",
      "source.coop:src/lib/operations/mirrors.ts",
    ],
  },
  visibility: {
    title: "Who can see the data?",
    caption: "Visibility",
    levels: ["Public", "Unlisted", "Restricted¹"],
    rows: [
      ["In public search", true, false, false],
      ["Anyone with a link", true, true, false],
      ["Members", true, true, true],
    ],
    note: "¹ Works where the product’s data connection allows it. None of Source’s own connections do today.",
    next: "Service accounts",
    source: [
      "source.coop:src/types/product.ts",
      "source.coop:src/lib/api/authz.ts",
      "source.coop:src/types/data-connection.ts",
    ],
  },
  service: {
    title: "Service accounts",
    line: "A service account lets a machine access data on your behalf.",
    rows: [
      ["Owner", "You or your organization"],
      ["Access", "Read only or read and write, per product"],
      ["Sign-in", "API key or GitHub Actions token"],
    ],
    guide: ["Set up a service account", "automated-access"],
    source: [
      "source.coop:src/types/account.ts",
      "source.coop:src/lib/accounts/service-accounts.ts",
      "source.coop:src/types/account-trust.ts",
    ],
  },
};
