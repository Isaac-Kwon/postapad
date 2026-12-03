// SPDX-License-Identifier: MIT
import { t } from "./i18n/index.js";

export function App() {
  return (
    <main class="shell-placeholder">
      <section class="shell-card">
        <h1>{t("app.name", "Postapad")}</h1>
        <p>{t("app.tagline", "Local-first markdown notes and sticky board.")}</p>
        <p>{t("app.privacyNotice", "Your data never leaves this device.") + ""}</p>
      </section>
    </main>
  );
}
