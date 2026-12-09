// Parcours CRM dans un vrai navigateur : entreprise, contact, coordonnées, statut, Kanban, note, tableau de bord.
// Usage : E2E_EMAIL=... E2E_PW=... node tests/e2e/crm-flow.mjs   (application lancée sur localhost:3000,
// compte dont le mot de passe provisoire a déjà été changé)
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH ?? "playwright");
const BASE = "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR ?? "test-results";
const log = (...a) => console.log("✔", ...a);
const errors = [];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
page.on("dialog", (d) => d.accept());
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

try {
  await page.goto(BASE + "/login");
  await page.fill("#email:visible", process.env.E2E_EMAIL);
  await page.fill("#password:visible", process.env.E2E_PW);
  await page.click('main button[type="submit"]:visible');
  await page.waitForURL("**/dashboard");
  log("connexion");

  // Entreprise
  await page.goto(BASE + "/companies/new");
  await page.fill("#c-name:visible", "Atelier Lumière");
  await page.fill('input[name="website"]:visible', "https://www.atelier-lumiere.fr/contact");
  await page.fill('input[name="city"]:visible', "Lyon");
  await page.click('main button[type="submit"]:visible');
  await page.waitForURL(/\/companies\/[0-9a-f-]{36}/);
  const companyUrl = page.url();
  await page.getByText("atelier-lumiere.fr").first().waitFor();
  log("entreprise créée, domaine déduit du site");

  // Doublon d'entreprise
  await page.goto(BASE + "/companies/new");
  await page.fill("#c-name:visible", "atelier lumière");
  await page.click('main button[type="submit"]:visible');
  await page.locator("text=/existe déjà|déjà/i").first().waitFor();
  log("doublon d'entreprise signalé");

  // Contact rattaché
  await page.goto(companyUrl);
  await page.click('a[href*="/contacts/new?company="]:visible');
  await page.waitForURL("**/contacts/new**");
  await page.fill("#p-first:visible", "Inès");
  await page.fill("#p-last:visible", "Martin");
  await page.fill("#p-job:visible", "Directrice commerciale");
  await page.fill("#p-email:visible", "Ines.Martin@Atelier-Lumiere.fr");
  await page.fill("#p-phone:visible", "06 12 34 56 78");
  await page.fill("#p-next:visible", "Rappeler pour la démo");
  await page.fill("#p-next-at:visible", "2026-12-15");
  await page.click('main button[type="submit"]:visible');
  await page.waitForURL(/\/contacts\/[0-9a-f-]{36}/);
  const contactUrl = page.url();
  await page.getByText("ines.martin@atelier-lumiere.fr").first().waitFor();
  log("contact créé, e-mail normalisé en minuscules");

  // Doublon d'e-mail
  await page.goto(BASE + "/contacts/new");
  await page.fill("#p-first:visible", "Autre");
  await page.fill("#p-last:visible", "Personne");
  await page.fill("#p-email:visible", "ines.martin@atelier-lumiere.fr");
  await page.click('main button[type="submit"]:visible');
  await page.locator("text=/déjà/i").first().waitFor();
  log("doublon d'e-mail bloqué");

  // Deuxième e-mail + principal + vérification
  await page.goto(contactUrl);
  await page.getByRole("button", { name: "Ajouter une adresse e-mail" }).click();
  await page.fill('input[aria-label="Adresse e-mail"]:visible', "contact@atelier-lumiere.fr");
  await page.locator('form:has(input[aria-label="Adresse e-mail"]) button[type="submit"]').click();
  await page.getByText("contact@atelier-lumiere.fr").first().waitFor();
  await page.getByRole("button", { name: "Définir contact@atelier-lumiere.fr comme principale" }).click();
  await page.getByRole("button", { name: "Définir ines.martin@atelier-lumiere.fr comme principale" }).waitFor();
  log("2e e-mail ajouté et défini comme principal");
  await page.selectOption('select[aria-label="Statut de vérification de ines.martin@atelier-lumiere.fr"]', "verified");
  await page.waitForTimeout(800);
  log("statut de vérification modifié");

  // Note
  await page.fill('textarea[name="body"]:visible', "Premier échange très positif, souhaite une démo.");
  await page.selectOption('select[name="kind"]:visible', "meeting");
  await page.locator('form:has(textarea[name="body"]) button[type="submit"]').click();
  await page.getByText("Premier échange très positif").first().waitFor();
  log("note de rendez-vous ajoutée à l'historique");
  await page.screenshot({ path: `${SHOTS}/crm-contact.png`, fullPage: true });

  // Kanban : glisser vers « À qualifier », puis menu « Déplacer vers… » pour une colonne éloignée
  await page.goto(BASE + "/contacts?view=kanban");
  const card = () => page.locator('li[draggable="true"]:visible', { hasText: "Inès Martin" });
  await card().dragTo(page.locator('section[aria-label="À qualifier"]:visible'));
  await page.locator('section[aria-label="À qualifier"]:visible li', { hasText: "Inès Martin" }).waitFor();
  log("Kanban : glisser-déposer change le statut");
  await page.selectOption('select[aria-label="Déplacer Inès Martin vers"]:visible', "interested");
  await page.locator('section[aria-label="Contact intéressé"]:visible li', { hasText: "Inès Martin" }).waitFor();
  await page.waitForTimeout(800);
  await page.goto(contactUrl);
  await page.locator("text=/À qualifier → Contact intéressé|Contact intéressé/ >> visible=true").first().waitFor();
  log("Kanban : « Déplacer vers… » fonctionne, changement inscrit dans l'historique");

  // Tableau de bord
  await page.goto(BASE + "/dashboard");
  await page.getByText("Rappeler pour la démo").waitFor();
  await page.screenshot({ path: `${SHOTS}/crm-dashboard.png`, fullPage: true });
  log("tableau de bord : indicateurs + prochaines actions");
  await page.goto(BASE + "/contacts?view=kanban");
  await page.screenshot({ path: `${SHOTS}/crm-kanban.png` });
} catch (e) {
  console.error("✖", e.message);
  await page.screenshot({ path: `${SHOTS}/crm-failure.png`, fullPage: true });
  process.exitCode = 1;
}
const real = errors.filter((e) => !e.includes("favicon"));
if (real.length) { console.error("✖ erreurs console :", real); process.exitCode = 1; }
await browser.close();
