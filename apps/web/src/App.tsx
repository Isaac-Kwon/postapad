// SPDX-License-Identifier: MIT
import { signal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { importNote } from "@postapad/core";
import { t } from "./i18n/index.js";
import { watchOnlineStatus } from "./pwa/register.js";
import { isSafeExternalUrl } from "./security/sanitize.js";
import { readSettings, writeSettings } from "./storage/settings-store.js";

const onlineState = signal<boolean>(
  typeof navigator !== "undefined" ? navigator.onLine : true,
);
const previewText = signal<string>("");
const previewTitle = signal<string>("");
const metadataFormatState = signal(readSettings().metadataFormat);

export function App() {
  useEffect(() => {
    const stopOnline = watchOnlineStatus((online) => {
      onlineState.value = online;
    });
    return () => {
      stopOnline();
    };
  }, []);

  const handleImportText = (raw: string) => {
    const { note } = importNote({ markdown: raw });
    previewTitle.value = note.meta.title;
    previewText.value = note.body;
  };

  const handleToggleFormat = () => {
    const next = metadataFormatState.value === "frontmatter" ? "sidecar" : "frontmatter";
    const updated = writeSettings({ metadataFormat: next });
    metadataFormatState.value = updated.metadataFormat;
  };

  const handleSafeLinkClick = (event: MouseEvent, href: string) => {
    // Never navigate the main app window away when clicking an external link.
    event.preventDefault();
    if (isSafeExternalUrl(href)) {
      window.open(href, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <main class="shell-placeholder">
      <section class="shell-card">
        <div class="shell-header">
          <h1>{t("app.name", "Postapad")}</h1>
          <span class="status-badge" data-testid="network-status">
            {onlineState.value
              ? t("status.online", "Online")
              : t("status.offline", "Offline")}
          </span>
        </div>
        <p>{t("app.tagline", "Local-first markdown notes and sticky board.")}</p>
        <p>{t("app.privacyNotice", "Your data never leaves this device.")}</p>

        <div class="shell-controls">
          <button
            type="button"
            data-testid="toggle-metadata-format"
            onClick={handleToggleFormat}
          >
            {t("settings.metadataFormat", "Metadata format")}: {metadataFormatState.value}
          </button>
          <a
            href="https://github.com/Isaac-Kwon/postapad"
            data-testid="external-repo-link"
            rel="noopener noreferrer"
            target="_blank"
            onClick={(e) => handleSafeLinkClick(e, "https://github.com/Isaac-Kwon/postapad")}
          >
            {t("app.projectLink", "Project repository")}
          </a>
        </div>

        <label class="shell-import-label" for="quick-import-input">
          {t("note.quickImport", "Quick import test")}
        </label>
        <textarea
          id="quick-import-input"
          data-testid="quick-import-input"
          rows={3}
          onInput={(e) => handleImportText((e.currentTarget as HTMLTextAreaElement).value)}
        />
        {previewText.value && (
          <article class="shell-preview" data-testid="safe-note-preview">
            <h2>{previewTitle.value}</h2>
            <pre>{previewText.value}</pre>
          </article>
        )}
      </section>
    </main>
  );
}
