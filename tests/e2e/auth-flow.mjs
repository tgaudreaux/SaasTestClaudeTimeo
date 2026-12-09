// Parcours complet d'authentification dans un vrai navigateur.
// Usage : créer un compte de recette (npm run setup -- --email recette@demo.prospectflow.test --org "Recette E2E"),
// puis : E2E_PW="<mot de passe affiché>" node tests/e2e/auth-flow.mjs   (application lancée sur localhost:3000)
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)(process.env.PW_PATH ?? "playwright");
const BASE = "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR ?? "test-results";
const EMAIL = "recette@demo.prospectflow.test";
const TEMP = process.env.E2E_PW;
const NEWPW = "NouveauMotDePasse2026x";
const log = (...a) => console.log("✔", ...a);
const fail = (m) => { console.error("✖", m); process.exitCode = 1; };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

await page.goto(BASE + "/dashboard");
if (!page.url().includes("/login?next=%2Fdashboard")) fail("pas de redirection vers login: " + page.url());
else log("accès protégé → redirigé vers /login");
await page.screenshot({ path: `${SHOTS}/1-login.png` });

// Afficher / masquer
await page.fill("#password:visible", "abc");
await page.click('button[aria-label="Afficher le mot de passe"]');
if ((await page.getAttribute("#password", "type")) !== "text") fail("toggle afficher"); else log("afficher/masquer le mot de passe");

// Mauvais mot de passe
await page.fill("#email:visible", EMAIL);
await page.fill("#password:visible", "MauvaisMotDePasse1");
await page.click('button[type="submit"]:visible');
await page.getByText("Adresse e-mail ou mot de passe incorrect.").waitFor();
log("message d'erreur sur mauvais mot de passe");
await page.screenshot({ path: `${SHOTS}/2-login-error.png` });

// Bon mot de passe provisoire → changement forcé
await page.fill("#email:visible", EMAIL);
await page.fill("#password:visible", TEMP);
await page.click('button[type="submit"]:visible');
await page.waitForURL("**/change-password");
log("1re connexion → page de changement de mot de passe obligatoire");
await page.goto(BASE + "/dashboard");
if (!page.url().endsWith("/change-password")) fail("dashboard accessible sans changer le mot de passe"); else log("tableau de bord bloqué tant que le mot de passe provisoire n'est pas changé");
await page.fill("#password:visible", NEWPW);
await page.screenshot({ path: `${SHOTS}/3-change-password.png` });
await page.fill("#confirm:visible", "PasPareil2026xx");
await page.click('button[type="submit"]:visible');
await page.getByText("ne correspondent pas").waitFor();
log("confirmation différente refusée");
await page.fill("#password:visible", NEWPW);
await page.fill("#confirm:visible", NEWPW);
await page.click('button[type="submit"]:visible');
await page.waitForURL("**/dashboard?notice=password_changed");
await page.getByText("Votre mot de passe a bien été enregistré").waitFor();
log("mot de passe changé → tableau de bord");
await page.screenshot({ path: `${SHOTS}/4-dashboard.png`, fullPage: true });

// Membres
await page.locator("a:visible", { hasText: "Membres de l'équipe" }).click();
await page.waitForURL("**/settings/members");
await page.locator("button:visible", { hasText: "Ajouter un membre" }).click();
await page.fill("#full_name:visible", "Camille Commerciale");
await page.fill("#m-email:visible", "camille.recette@demo.prospectflow.test");
await page.selectOption("#role", "sales");
await page.locator("button:visible", { hasText: "Créer le compte" }).click();
await page.getByText("Mot de passe provisoire pour camille.recette@demo.prospectflow.test").waitFor();
const memberPw = await page.locator("code").innerText();
log("membre créé, mot de passe provisoire affiché une fois (" + memberPw.length + " car.)");
await page.screenshot({ path: `${SHOTS}/5-members.png` });

// Déconnexion
await page.locator('button[aria-label="Se déconnecter"]:visible').click();
await page.waitForURL("**/login?logged_out=1");
log("déconnexion");

// Le commercial n'accède pas à la gestion des membres
await page.fill("#email:visible", "camille.recette@demo.prospectflow.test");
await page.fill("#password:visible", memberPw);
await page.click('button[type="submit"]:visible');
await page.waitForURL("**/change-password");
await page.fill("#password:visible", "CamilleMotDePasse2026");
await page.fill("#confirm:visible", "CamilleMotDePasse2026");
await page.click('button[type="submit"]:visible');
await page.waitForURL("**/dashboard**");
await page.goto(BASE + "/settings/members");
await page.getByText("Accès refusé").waitFor();
if (await page.locator("text=Ajouter un membre").count()) fail("commercial voit la gestion des membres"); else log("un commercial est refoulé de la gestion des membres");
await page.goto(BASE + "/dashboard");
if (await page.locator("text=Activité récente").count()) fail("commercial voit le journal"); else log("un commercial ne voit pas le journal d'activité");
await page.locator('button[aria-label="Se déconnecter"]:visible').click();
await page.waitForURL("**/login**");

// Mot de passe oublié (e-mail capté par Mailpit en local)
await page.locator("a:visible", { hasText: "Mot de passe oublié ?" }).click();
await page.waitForURL("**/forgot-password");
await page.fill("#email:visible", EMAIL);
await page.click('button[type="submit"]:visible');
await page.getByText("Si un compte correspond").waitFor();
log("demande de réinitialisation envoyée");
let link = null;
for (let i = 0; i < 20 && !link; i++) {
  const list = await (await fetch("http://127.0.0.1:54324/api/v1/search?query=" + encodeURIComponent("to:" + EMAIL))).json();
  if (list.messages?.length) {
    const msg = await (await fetch("http://127.0.0.1:54324/api/v1/message/" + list.messages[0].ID)).json();
    link = (msg.HTML || msg.Text).match(/https?:\/\/[^"'\s<>]+verify[^"'\s<>]+/)?.[0]?.replace(/&amp;/g, "&");
  }
  if (!link) await new Promise((r) => setTimeout(r, 500));
}
if (!link) fail("e-mail de réinitialisation introuvable");
else {
  await page.goto(link);
  await page.waitForURL("**/change-password");
  if (await page.locator("#current").count()) fail("mot de passe actuel demandé en récupération");
  await page.fill("#password:visible", "RecupereMotDePasse2026");
  await page.fill("#confirm:visible", "RecupereMotDePasse2026");
  await page.click('button[type="submit"]:visible');
  await page.waitForURL("**/dashboard**");
  log("lien reçu par e-mail → nouveau mot de passe → tableau de bord");
  await page.locator('button[aria-label="Se déconnecter"]:visible').click();
  await page.waitForURL("**/login**");
}

// Limitation des tentatives
for (let i = 0; i < 6; i++) {
  await page.fill("#email:visible", EMAIL);
  await page.fill("#password:visible", "Faux" + i + "MotDePasseX");
  await page.click('button[type="submit"]:visible');
  await page.locator('div.text-danger[role="alert"]:visible').waitFor();
  await page.waitForTimeout(150);
}
await page.getByText("Trop de tentatives").waitFor();
log("blocage après 5 échecs");
await page.screenshot({ path: `${SHOTS}/6-rate-limit.png` });

// Mobile
const mobile = await browser.newContext({ ...devices["iPhone 13"] });
const mp = await mobile.newPage();
await mp.goto(BASE + "/login");
await mp.screenshot({ path: `${SHOTS}/7-login-mobile.png` });
log("affichage mobile");

if (errors.length) console.log("Erreurs console :", errors);
await browser.close();
