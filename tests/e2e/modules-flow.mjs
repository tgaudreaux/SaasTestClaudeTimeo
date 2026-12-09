// Parcours des nouveaux modules dans un vrai navigateur.
// Usage : E2E_EMAIL=... E2E_PW=... E2E_RUN=<id d'une recherche de test> node tests/e2e/modules-flow.mjs
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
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
const main = (sel) => page.locator(`main ${sel}`).first();

try {
  await page.goto(BASE + "/login");
  await page.fill("#email:visible", process.env.E2E_EMAIL);
  await page.fill("#password:visible", process.env.E2E_PW);
  await page.click('main button[type="submit"]:visible');
  await page.waitForURL("**/dashboard");
  log("connexion");

  // 1. Tous les menus sont cliquables et mènent à une vraie page
  const nav = page.locator('nav[aria-label="Navigation principale"]');
  if (await nav.getByText("Bientôt").count()) throw new Error("un menu est encore marqué « Bientôt »");
  const links = await nav.locator("a").evaluateAll((as) => as.map((a) => [a.textContent.trim(), a.getAttribute("href")]));
  for (const [label, href] of links) {
    const res = await page.goto(BASE + href);
    if (!res.ok()) throw new Error(`${label} → HTTP ${res.status()}`);
    await page.locator("h1:visible").first().waitFor();
  }
  log(`${links.length} menus cliquables, chacun ouvre une page réelle`);

  // 2. Intégrations : une clé non validée par le fournisseur n'est PAS enregistrée
  await page.goto(BASE + "/settings/integrations");
  const hunter = page.locator('section[aria-label="Hunter.io"]:visible');
  await hunter.locator('input[name="key"]').fill("cle-de-test-invalide-123");
  await hunter.getByRole("button", { name: "Tester et enregistrer" }).click();
  await hunter.locator('[role="alert"]').waitFor({ timeout: 40000 });
  console.log("   message affiché :", (await hunter.locator('[role="alert"]').innerText()).trim());
  if (!(await hunter.getByText("Non configuré").isVisible())) throw new Error("clé invalide enregistrée");
  log("clé refusée → non enregistrée, message clair");
  await page.screenshot({ path: `${SHOTS}/mod-integrations.png`, fullPage: true });

  // 3. Recherche : aucun fournisseur → avertissement honnête
  await page.goto(BASE + "/search");
  await page.getByText("Aucun fournisseur n'est encore connecté").waitFor();
  log("recherche : avertissement si aucun fournisseur");

  // 4. Résultats (recherche de test) → import dans le CRM
  await page.goto(`${BASE}/search/${process.env.E2E_RUN}`);
  await page.getByText("Hunter.io").first().waitFor();
  await page.screenshot({ path: `${SHOTS}/mod-results.png`, fullPage: true });
  await main('label:has-text("Tout sélectionner") input').check();
  await page.getByRole("button", { name: "Ajouter la sélection au CRM" }).click();
  await page.locator("main [role=status]", { hasText: "créé" }).waitFor();
  console.log("   ", (await page.locator("main [role=status]").first().innerText()).trim());
  await page.getByRole("link", { name: "Dans le CRM →" }).first().click();
  await page.waitForURL(/\/contacts\/[0-9a-f-]{36}/);
  const contactUrl = page.url();
  await page.getByText("Source : Hunter.io + Recherche web").first().waitFor();
  log("import : contact créé avec ses coordonnées et leurs sources");

  // 5. Modèle d'e-mail avec variables
  await page.goto(BASE + "/templates/new");
  await page.fill("#t-name", "Premier contact test");
  await page.fill("#t-subject", "Bonjour {{prenom}}");
  await page.fill("#t-body", "Bonjour {{prenom}},\n\nJe me permets de contacter {{entreprise}}.\n\n{{mon_nom}}");
  await page.getByText("Bonjour Camille").first().waitFor();
  await page.click('main button:has-text("Enregistrer le modèle")');
  await page.waitForURL(/\/templates\/[0-9a-f-]{36}/);
  const templateId = page.url().split("/").pop().split("?")[0];
  log("modèle créé, aperçu avec variables");

  // 6. Pièce jointe
  writeFileSync(`${SHOTS}/plaquette-test.txt`, "Plaquette commerciale de test");
  await page.goto(BASE + "/attachments");
  await page.setInputFiles('main input[type="file"]', `${SHOTS}/plaquette-test.txt`);
  await page.click('main button:has-text("Envoyer")');
  await page.getByText("1 fichier ajouté").waitFor({ timeout: 30000 });
  await page.locator("main td", { hasText: "plaquette-test.txt" }).waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), page.click('button[aria-label="Télécharger plaquette-test.txt"]')]);
  if (download.suggestedFilename() !== "plaquette-test.txt") throw new Error("nom de téléchargement inattendu");
  log("pièce jointe envoyée, listée et téléchargée");

  // 7. Agenda
  await page.goto(contactUrl);
  await page.click('main a:has-text("Planifier une tâche")');
  await page.waitForURL("**/agenda?contact=**");
  await page.fill('main input[name="title"]', "Appeler pour la démo");
  await page.fill('main input[name="due_date"]', "2026-12-20");
  await page.fill('main input[name="due_time"]', "10:30");
  await page.click('main button:has-text("Ajouter la tâche")');
  await page.getByText("Tâche ajoutée").waitFor();
  await page.locator("main li", { hasText: "Appeler pour la démo" }).first().waitFor();
  await page.check('input[aria-label="Terminer « Appeler pour la démo »"]');
  await page.waitForTimeout(1200);
  await page.reload();
  await page.locator("main section", { hasText: "Terminées récemment" }).getByText("Appeler pour la démo").waitFor();
  log("agenda : tâche liée au contact créée puis terminée");

  // 8. E-mail depuis le modèle → messagerie → confirmation d'envoi
  const contactId = contactUrl.split("/").pop();
  await page.goto(`${BASE}/emails/new?contact=${contactId}&template=${templateId}`);
  const subject = await page.inputValue("#e-subject");
  if (!subject.startsWith("Bonjour ") || subject.includes("{{")) throw new Error("objet non personnalisé : " + subject);
  await page.click('main button:has-text("Enregistrer le brouillon")');
  await page.waitForURL(/\/emails\/[0-9a-f-]{36}\?saved=1/);
  const href = await page.getAttribute('a:has-text("Ouvrir dans ma messagerie")', "href");
  if (!href.startsWith("mailto:") || !href.includes(encodeURIComponent(subject))) throw new Error("lien mailto incorrect");
  await page.click('button:has-text("J\'ai envoyé ce message")');
  await page.getByText(/Envoyé le/).waitFor();
  await page.goto(contactUrl);
  await page.getByText(`E-mail envoyé : ${subject}`).waitFor();
  await page.locator("select", { hasText: "Premier e-mail envoyé" }).first().waitFor();
  log(`e-mail « ${subject} » : mailto prêt, envoi confirmé, historique et statut mis à jour`);

  // 9. Campagne
  await page.goto(BASE + "/campaigns");
  await page.fill("#c-name", "Campagne test");
  await page.selectOption("#c-tpl", templateId);
  await page.click('main button:has-text("Créer la campagne")');
  await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}/);
  await page.click('main button:has-text("Ajouter les contacts correspondants")');
  await page.getByText(/contacts? ajoutés?/).waitFor();
  await page.click('main button:has-text("Préparer les brouillons")');
  await page.getByText(/brouillons? préparés?/).waitFor();
  console.log("   ", (await page.getByText(/brouillons? préparés?/).innerText()).trim());
  await page.screenshot({ path: `${SHOTS}/mod-campaign.png`, fullPage: true });
  log("campagne : destinataires ajoutés, brouillons personnalisés préparés");

  // 10. Tableau de bord
  await page.goto(BASE + "/dashboard");
  const sentCard = page.locator(".pf-card", { hasText: "E-mails envoyés" }).first();
  if ((await sentCard.innerText()).includes("—")) throw new Error("indicateur e-mails envoyés non branché");
  await page.screenshot({ path: `${SHOTS}/mod-dashboard.png`, fullPage: true });
  log("tableau de bord : indicateurs des nouveaux modules");
} catch (e) {
  console.error("✖", e.message);
  await page.screenshot({ path: `${SHOTS}/mod-failure.png`, fullPage: true });
  process.exitCode = 1;
}
const real = errors.filter((e) => !e.includes("favicon"));
if (real.length) { console.error("✖ erreurs console :", real); process.exitCode = 1; }
await browser.close();
