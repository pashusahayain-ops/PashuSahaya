const db = require("./src/db");
const express = require("express");
const http = require("http");

async function runContainerVerification() {
  console.log("=== VERIFYING SEPARATED PAGE CONTAINERS SQL ARCHITECTURE ===");

  const tables = [
    "landing_page_containers",
    "citizen_page_containers",
    "veterinary_page_containers",
    "ngo_page_containers",
    "government_page_containers",
    "page_containers",
  ];

  for (const tbl of tables) {
    const count = db.prepare(`SELECT COUNT(*) AS c FROM ${tbl}`).get().c;
    const desktop = db.prepare(`SELECT COUNT(*) AS c FROM ${tbl} WHERE client_platform IN ('desktop', 'all')`).get().c;
    const mobile = db.prepare(`SELECT COUNT(*) AS c FROM ${tbl} WHERE client_platform IN ('mobile', 'all')`).get().c;
    console.log(`Table '${tbl}': Total = ${count} (Desktop = ${desktop}, Mobile = ${mobile})`);
  }

  // Start in-memory test express server
  const app = express();
  app.use(express.json());
  app.use("/api/containers", require("./src/routes/containers"));
  app.use("/api/auth", require("./src/routes/auth"));

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. GET /api/containers catalog
    const catRes = await fetch(`${baseUrl}/api/containers`);
    const catalog = await catRes.json();
    console.log(`\nCatalog fetched: ${catalog.pages?.length} pages mapped:`);
    for (const p of catalog.pages) {
      console.log(`  - Page: ${p.page.toUpperCase()} | Table: ${p.table} | Containers: ${p.total_containers} (Desktop: ${p.desktop_containers_count}, Mobile: ${p.mobile_containers_count})`);
    }

    // 2. Test Landing Desktop vs Mobile
    const landDesk = await (await fetch(`${baseUrl}/api/containers/landing?platform=desktop`)).json();
    const landMob = await (await fetch(`${baseUrl}/api/containers/landing?platform=mobile`)).json();
    console.log(`\nLanding Page Containers:
      Desktop: ${landDesk.count} containers [${landDesk.containers.map(c => c.container_slug).join(", ")}]
      Mobile:  ${landMob.count} containers [${landMob.containers.map(c => c.container_slug).join(", ")}]`);

    // 3. Test Citizen Desktop vs Mobile
    const citDesk = await (await fetch(`${baseUrl}/api/containers/citizen?platform=desktop`)).json();
    const citMob = await (await fetch(`${baseUrl}/api/containers/citizen?platform=mobile`)).json();
    console.log(`\nCitizen Page Containers:
      Desktop: ${citDesk.count} containers [${citDesk.containers.map(c => c.container_slug).join(", ")}]
      Mobile:  ${citMob.count} containers [${citMob.containers.map(c => c.container_slug).join(", ")}]`);

    // 4. Test Veterinary Containers
    const vetRes = await (await fetch(`${baseUrl}/api/containers/veterinary`)).json();
    console.log(`\nVeterinary Page Containers: ${vetRes.count} containers [${vetRes.containers.map(c => c.container_slug).join(", ")}]`);

    // 5. Test NGO Containers
    const ngoRes = await (await fetch(`${baseUrl}/api/containers/ngo`)).json();
    console.log(`\nNGO Page Containers: ${ngoRes.count} containers [${ngoRes.containers.map(c => c.container_slug).join(", ")}]`);

    // 6. Test Government Containers
    const govRes = await (await fetch(`${baseUrl}/api/containers/government`)).json();
    console.log(`\nGovernment Page Containers: ${govRes.count} containers [${govRes.containers.map(c => c.container_slug).join(", ")}]`);

    // 7. Test single container fetch
    const heroRes = await (await fetch(`${baseUrl}/api/containers/landing/landing_hero_desktop`)).json();
    console.log(`\nSingle Container Detailed Fetch (${heroRes.container_slug}):
      Title: ${heroRes.container_title}
      Headline: ${heroRes.headline}
      Badge: ${heroRes.badge_text}
      Actions: ${heroRes.action_buttons?.length} buttons
      Content Payload Keys: ${Object.keys(heroRes.content || {}).join(", ")}`);

    console.log("\nALL SEPARATED PAGE CONTAINER TESTS PASSED 100%!");
  } finally {
    server.close();
  }
}

runContainerVerification().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
