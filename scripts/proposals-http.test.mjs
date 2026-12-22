// Checks public access against the real production Next server.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const keepServing = process.argv.includes("--serve");
const port = Number(process.env.PROPOSALS_TEST_PORT || 3310);
const origin = `http://localhost:${port}`;
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
  {
    env: {
      ...process.env,
      PROPOSALS_ACCESS_KEY: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let serverLog = "";
child.stdout.on("data", (chunk) => {
  serverLog += chunk;
});
child.stderr.on("data", (chunk) => {
  serverLog += chunk;
});
const cleanup = () => {
  child.kill("SIGTERM");
  // Ensure the temporary server exits even if a library retains open handles.
  setTimeout(() => child.kill("SIGKILL"), 5000).unref();
};
process.on("SIGINT", () => {
  cleanup();
  process.exit();
});
process.on("SIGTERM", () => {
  cleanup();
  process.exit();
});
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`${origin}/`);
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(ready, serverLog);
  const request = (path, opts = {}) =>
    fetch(`${origin}${path}`, { redirect: "manual", ...opts });
  const paths = [
    "/",
    "/login",
    "/images/fachada.webp",
    "/images/logo-construccions.png",
    "/images/timelapse-scroll-germans-moya/fotogramas/000.jpg",
    "/images/timelapse-scroll-germans-moya/fotogramas/143.jpg",
    "/images/casa-y-pared-germans-moya/01-casa-base.webp",
    "/images/casa-y-pared-germans-moya/02-pared-logo-transparente.webp",
    "/images/cocina-antes-despues-horizontal/cocina-antes.webp",
    "/images/cocina-antes-despues-horizontal/cocina-despues.webp",
  ];
  for (const path of paths) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("set-cookie"), null, path);
  }
  const entry = await fetch(origin);
  assert.equal(entry.status, 200);
  assert.equal(new URL(entry.url).pathname, "/");
  assert.equal((await request("/")).status, 200);
  for (const [oldPath, destination] of [
    ["/propuestas", "/"],
    ["/propuestas/construccions-germans-moya", "/"],
    ["/propuestas/construccions-germans-moya/admin?modulo=crm", "/admin?modulo=crm"],
    ["/propuestas/construccions-germans-moya/fachada.webp", "/images/fachada.webp"],
  ]) {
    const response = await request(oldPath);
    assert.equal(response.status, 308, oldPath);
    const location = new URL(response.headers.get("location"), origin);
    assert.equal(location.pathname + location.search, destination);
  }
  const legacy = await request("/propuestas/acceso?next=https://example.com");
  assert.equal(legacy.status, 308);
  assert.equal(new URL(legacy.headers.get("location"), origin).pathname, "/");
  assert.equal((await request("/propuestas/session", { method: "POST" })).status, 404);
  const privateHTML = await entry.text();
  assert.doesNotMatch(privateHTML, /Palabra clave|Cerrar acceso privado|private-key|\/propuestas\//);
  const adminResponse = await request("/admin");
  assert.equal(adminResponse.status, 307);
  assert.equal(new URL(adminResponse.headers.get("location"), origin).pathname, "/login");
  const inspectionResponse = await request("/admin/inspeccion");
  assert.equal(inspectionResponse.status, 307);
  assert.equal(new URL(inspectionResponse.headers.get("location"), origin).pathname, "/login");
  const laborExport = await request("/api/laboral/export?from=2026-01-01&to=2026-01-31&format=pdf");
  assert.equal(laborExport.status, 401);
  const loginHTML = await (await request("/login")).text();
  assert.match(loginHTML, /Contraseña/);
  assert.match(privateHTML, /noindex/);
  assert.match(privateHTML, /Todo comienza/);
  assert.match(privateHTML, /Construimos\./);
  assert.match(privateHTML, /class="moya-wall-base"[^>]*loading="eager"/);
  assert.equal((privateHTML.match(/<h1[ >]/g) || []).length, 1);
  assert.ok(
    privateHTML.indexOf('class="moya-wall-opening"') <
      privateHTML.indexOf('class="moya-construction-opening"'),
  );
  assert.match(privateHTML, /moya-architecture-mount/);
  assert.match(privateHTML, /moya-main-navigation/);
  assert.ok(
    !privateHTML.includes('class="moya-logo"'),
    "El logo superior se ha retirado",
  );
  assert.match(
    privateHTML,
    /cocina-antes-despues-horizontal\/cocina-antes\.webp/,
  );
  assert.match(
    privateHTML,
    /cocina-antes-despues-horizontal\/cocina-despues\.webp/,
  );
  assert.match(privateHTML, /Saltar animación/);
  assert.ok(
    !privateHTML.includes("<video"),
    "La apertura utiliza dos capas fijas",
  );
  assert.ok(
    !privateHTML.includes("fotogramas/"),
    "La apertura ya no carga la secuencia del ZIP",
  );
  assert.ok(
    privateHTML.indexOf('class="moya-construction-opening"') <
      privateHTML.indexOf('id="servicios"'),
  );
  assert.match(await (await request("/robots.txt")).text(), /Disallow: \//);
  console.log("✓ Web y recursos accesibles; administración protegida mediante inicio de sesión");
  if (keepServing) {
    console.log(
      `Vista de QA disponible en ${origin} (servidor de prueba aislado)`,
    );
    await new Promise(() => {});
  }
} catch (error) {
  console.error(error);
  console.error(serverLog);
  process.exitCode = 1;
} finally {
  cleanup();
}
