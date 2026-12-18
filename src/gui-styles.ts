/** Styles for the Desktop Git panel. Colours come from the app's own theme variables, so light/dark and custom themes work. */
export const GUI_STYLES = `
.gp-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  min-width: 0;
  font-family: var(--v2-font-family-sans);
  font-size: 12.5px;
  line-height: 1.4;
  color: var(--v2-text-text-base);
  -webkit-font-smoothing: antialiased;
}

.gp-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 8px 8px 12px;
  min-width: 0;
}
.gp-branch {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
  color: var(--v2-text-text-base);
}
.gp-branch-icon {
  display: inline-flex;
  flex: 0 0 auto;
  color: var(--v2-icon-icon-muted);
}
.gp-branch-name {
  font-weight: 600;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.gp-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
}
.gp-pill-ahead { color: var(--v2-state-fg-success); background: var(--v2-state-bg-success); }
.gp-pill-behind { color: var(--v2-state-fg-warning); background: var(--v2-state-bg-warning); }
.gp-pill-op { color: var(--v2-state-fg-info); background: var(--v2-state-bg-info); }
.gp-pill-neutral { color: var(--v2-text-text-muted); background: var(--v2-background-bg-layer-03); }

.gp-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 5px;
  flex: 0 0 auto;
  padding: 8px 8px 4px 12px;
  min-width: 0;
}

.gp-picker {
  flex: 0 0 auto;
  margin: 0 8px 8px 10px;
  border: 1px solid var(--v2-border-border-muted);
  border-radius: 8px;
  background: var(--v2-background-bg-layer-01);
  overflow: hidden;
  min-width: 0;
}
.gp-picker-head {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-height: 28px;
  box-sizing: border-box;
  padding: 2px 8px 2px 6px;
  border: none;
  background: transparent;
  color: var(--v2-text-text-muted);
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
  text-align: left;
}
.gp-picker-head:hover { color: var(--v2-text-text-base); }
.gp-picker-head:focus-visible { outline: 1px solid var(--v2-border-border-focus); outline-offset: -2px; border-radius: 6px; }
.gp-picker-title { flex: 0 0 auto; }
.gp-picker-current {
  margin-left: auto;
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--v2-text-text-faint);
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0;
  font-variant-numeric: tabular-nums;
}
.gp-picker-list {
  max-height: 248px;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 3px;
  border-top: 1px solid var(--v2-border-border-muted);
  scrollbar-gutter: stable;
}
.gp-repo-item {
  position: relative;
  display: flex;
  align-items: stretch;
  width: 100%;
  box-sizing: border-box;
  padding: 5px 7px 5px 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  min-width: 0;
}
.gp-repo-item:hover { background: var(--v2-background-bg-layer-02); }
.gp-repo-item:focus-visible { outline: 1px solid var(--v2-border-border-focus); outline-offset: -1px; }
.gp-repo-item-selected,
.gp-repo-item-selected:hover { background: var(--v2-background-bg-layer-03); }
.gp-repo-item-selected::before {
  content: "";
  position: absolute;
  left: 3px;
  top: 7px;
  bottom: 7px;
  width: 2px;
  border-radius: 2px;
  background: var(--v2-text-text-base);
}
.gp-repo-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}
.gp-repo-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.gp-repo-name {
  flex: 0 1 auto;
  min-width: 24px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--v2-text-text-base);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.45;
}
.gp-repo-item-selected .gp-repo-name { font-weight: 700; }
.gp-repo-branch {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  color: var(--v2-text-text-muted);
  font-size: 11.5px;
  line-height: 1.45;
}
.gp-repo-badge {
  margin-left: auto;
  flex: 0 0 auto;
  white-space: nowrap;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.gp-repo-badge-dirty { color: var(--v2-state-fg-warning); }
.gp-repo-badge-clean { color: var(--v2-state-fg-success); }
.gp-repo-badge-error { color: var(--v2-state-fg-danger); }
.gp-repo-meta { justify-content: space-between; }
.gp-repo-location {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--v2-text-text-faint);
  font-size: 11px;
  line-height: 1.45;
}
.gp-repo-location-ancestor { color: var(--v2-state-fg-info); }
.gp-repo-flags {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
}
.gp-repo-flags .gp-pill { height: 15px; padding: 0 4px; font-size: 9.5px; }

.gp-commit {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0 12px 10px 12px;
}
.gp-textarea {
  width: 100%;
  box-sizing: border-box;
  min-height: 64px;
  max-height: 220px;
  resize: vertical;
  padding: 8px 9px;
  border-radius: 8px;
  border: 1px solid var(--v2-border-border-base);
  background: var(--v2-background-bg-layer-01);
  color: var(--v2-text-text-base);
  font-family: var(--v2-font-family-sans);
  font-size: 12.5px;
  line-height: 1.45;
  outline: none;
  transition: border-color 0.12s ease, box-shadow 0.12s ease;
}
.gp-textarea::placeholder { color: var(--v2-text-text-faint); }
.gp-textarea:focus {
  border-color: var(--v2-border-border-focus);
  box-shadow: 0 0 0 1px var(--v2-border-border-focus);
}
.gp-textarea:disabled { opacity: 0.6; }
.gp-commit-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.gp-hint {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--v2-text-text-faint);
  font-size: 11.5px;
}
.gp-hint-staged { color: var(--v2-state-fg-success); }

.gp-banner {
  margin: 0 10px 8px 12px;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid var(--v2-state-border-danger);
  background: var(--v2-state-bg-danger);
  color: var(--v2-state-fg-danger);
  font-size: 12px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 130px;
  overflow: auto;
  flex: 0 0 auto;
}
.gp-banner-info {
  border-color: var(--v2-state-border-warning);
  background: var(--v2-state-bg-warning);
  color: var(--v2-state-fg-warning);
}

.gp-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0 4px 8px 4px;
  scrollbar-gutter: stable;
}
.gp-section { margin-bottom: 2px; }
.gp-section-head {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 26px;
  padding: 0 2px 0 4px;
  border-radius: 6px;
}
.gp-section-head:hover { background: var(--v2-background-bg-layer-01); }
.gp-section-toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1 1 auto;
  min-width: 0;
  padding: 4px 2px;
  border: none;
  background: transparent;
  color: var(--v2-text-text-muted);
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  text-align: left;
}
.gp-section-toggle:hover { color: var(--v2-text-text-base); }
.gp-section-toggle:focus-visible { outline: 1px solid var(--v2-border-border-focus); outline-offset: 2px; border-radius: 4px; }
.gp-chevron {
  display: inline-flex;
  flex: 0 0 auto;
  transition: transform 0.12s ease;
}
.gp-chevron-collapsed { transform: rotate(-90deg); }
.gp-section-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gp-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  min-width: 16px;
  height: 16px;
  padding: 0 5px;
  margin-left: 2px;
  border-radius: 999px;
  background: var(--v2-background-bg-layer-03);
  color: var(--v2-text-text-muted);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.gp-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  padding: 0 2px 0 6px;
  border-radius: 6px;
  min-width: 0;
}
.gp-row:hover { background: var(--v2-background-bg-layer-02); }
.gp-row-actions {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  opacity: 0.55;
  transition: opacity 0.1s ease;
}
.gp-row:hover .gp-row-actions,
.gp-row:focus-within .gp-row-actions,
.gp-section-head:hover .gp-row-actions,
.gp-section-head:focus-within .gp-row-actions { opacity: 1; }
.gp-status {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  flex: 0 0 auto;
  font-family: var(--v2-font-family-code);
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1;
}
.gp-tone-success { color: var(--v2-state-fg-success); }
.gp-tone-warning { color: var(--v2-state-fg-warning); }
.gp-tone-danger { color: var(--v2-state-fg-danger); }
.gp-tone-info { color: var(--v2-state-fg-info); }
.gp-tone-muted { color: var(--v2-text-text-muted); }
.gp-name {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--v2-text-text-base);
}
.gp-dir {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--v2-text-text-faint);
  font-size: 11.5px;
}

.gp-center {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px 20px;
  text-align: center;
  color: var(--v2-text-text-muted);
}
.gp-center-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--v2-icon-icon-faint);
}
.gp-center-title {
  color: var(--v2-text-text-base);
  font-size: 13px;
  font-weight: 600;
}
.gp-center-desc {
  font-size: 12px;
  line-height: 1.5;
  color: var(--v2-text-text-muted);
  max-width: 100%;
  overflow-wrap: anywhere;
}
.gp-center-code {
  font-family: var(--v2-font-family-code);
  font-size: 11.5px;
  color: var(--v2-text-text-faint);
  max-width: 100%;
  overflow-wrap: anywhere;
}
.gp-center-ok { color: var(--v2-state-fg-success); }
.gp-center-danger { color: var(--v2-state-fg-danger); }
.gp-center-actions { margin-top: 4px; display: flex; gap: 8px; }

.gp-footer {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  padding: 6px 12px 8px 12px;
  border-top: 1px solid var(--v2-border-border-muted);
  color: var(--v2-text-text-faint);
  font-size: 11px;
  min-width: 0;
}
.gp-footer-root {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Clickable file row: the main area is a real button so Enter/Space work, actions stay separate buttons. */
.gp-row-main {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
  padding: 4px 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.gp-row-main:focus-visible {
  outline: 1px solid var(--v2-border-border-focus);
  outline-offset: -1px;
}

/* Diff tab label */
.gp-difftab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
}
.gp-difftab-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Diff panel */
.gp-diff {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  min-width: 0;
  font-family: var(--v2-font-family-sans);
  font-size: 12.5px;
  line-height: 1.4;
  color: var(--v2-text-text-base);
  -webkit-font-smoothing: antialiased;
}
.gp-diff-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  flex: 0 0 auto;
  padding: 10px 10px 8px 12px;
  min-width: 0;
}
.gp-diff-title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 160px;
  min-width: 0;
}
.gp-diff-fileicon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: var(--v2-background-bg-layer-02);
  color: var(--v2-icon-icon-muted);
}
.gp-diff-titlewrap { flex: 1 1 auto; min-width: 0; }
.gp-diff-filename {
  font-size: 13px;
  font-weight: 600;
  color: var(--v2-text-text-base);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gp-diff-filepath {
  font-family: var(--v2-font-family-code);
  font-size: 11px;
  color: var(--v2-text-text-faint);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.gp-diff-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 5px;
  flex: 0 0 auto;
  margin-left: auto;
}
.gp-seg {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  padding: 1px;
  border-radius: 6px;
  border: 1px solid var(--v2-border-border-muted);
  background: var(--v2-background-bg-layer-01);
}
.gp-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  padding: 0 9px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--v2-text-text-muted);
  font: inherit;
  font-size: 11.5px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
}
.gp-seg-btn:hover { color: var(--v2-text-text-base); }
.gp-seg-btn:focus-visible {
  outline: 1px solid var(--v2-border-border-focus);
  outline-offset: -1px;
}
.gp-seg-active,
.gp-seg-active:hover {
  background: var(--v2-background-bg-layer-03);
  color: var(--v2-text-text-base);
  font-weight: 600;
}
.gp-diff-sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  flex: 0 0 auto;
  padding: 0 12px 8px 12px;
  min-width: 0;
  font-size: 11.5px;
  color: var(--v2-text-text-muted);
}
.gp-diff-repo {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 260px;
  color: var(--v2-text-text-muted);
}
.gp-diff-repo > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gp-diff-section {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  height: 18px;
  padding: 0 7px;
  border-radius: 999px;
  border: 1px solid var(--v2-border-border-muted);
  background: var(--v2-background-bg-layer-01);
  color: var(--v2-text-text-muted);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}
.gp-diff-stat {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  height: 18px;
  padding: 0 5px;
  border-radius: 4px;
  font-family: var(--v2-font-family-code);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.gp-diff-stat-add { color: var(--v2-state-fg-success); background: var(--v2-state-bg-success); }
.gp-diff-stat-del { color: var(--v2-state-fg-danger); background: var(--v2-state-bg-danger); }
.gp-diff-range {
  margin-left: auto;
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--v2-text-text-faint);
  font-size: 11px;
}
.gp-diff-colheads {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  flex: 0 0 auto;
  min-width: 0;
  border-top: 1px solid var(--v2-border-border-muted);
  border-bottom: 1px solid var(--v2-border-border-muted);
  background: var(--v2-background-bg-layer-01);
}
.gp-diff-colhead {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  box-sizing: border-box;
  min-width: 0;
  overflow: hidden;
  font-size: 11px;
}
.gp-diff-colhead + .gp-diff-colhead { border-left: 1px solid var(--v2-border-border-muted); }
.gp-diff-collabel {
  flex: 0 0 auto;
  font-weight: 600;
  color: var(--v2-text-text-muted);
  white-space: nowrap;
}
.gp-diff-collabel-new { color: var(--v2-text-text-base); }
.gp-diff-colpath {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--v2-font-family-code);
  font-size: 11px;
  color: var(--v2-text-text-faint);
}
.gp-diff-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  border-bottom: 1px solid var(--v2-border-border-muted);
}
.gp-diff-body-plain {
  overflow-y: auto;
  justify-content: center;
}
.gp-diff-notice {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: auto;
  padding: 28px 24px;
  max-width: 520px;
  box-sizing: border-box;
  text-align: center;
  color: var(--v2-text-text-muted);
}
.gp-diff-notice-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--v2-background-bg-layer-02);
  color: var(--v2-icon-icon-muted);
}
.gp-diff-notice-danger {
  background: var(--v2-state-bg-danger);
  color: var(--v2-state-fg-danger);
}
.gp-diff-notice-ok {
  background: var(--v2-state-bg-success);
  color: var(--v2-state-fg-success);
}
.gp-diff-notice-title {
  color: var(--v2-text-text-base);
  font-size: 13.5px;
  font-weight: 600;
}
.gp-diff-notice-desc {
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--v2-text-text-muted);
  max-width: 100%;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.gp-diff-notice-actions { margin-top: 4px; display: flex; gap: 8px; }

.gp-diff-cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
}
.gp-diff-col {
  min-width: 0;
  min-height: 0;
  overflow: auto;
}
.gp-diff-col + .gp-diff-col { border-left: 1px solid var(--v2-border-border-muted); }
.gp-diff-uscroll {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: auto;
}
.gp-diff-lines {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-width: 100%;
  width: max-content;
}
.gp-dline {
  display: flex;
  align-items: stretch;
  flex: 0 0 auto;
  height: 20px;
  line-height: 20px;
  font-family: var(--v2-font-family-code);
  font-size: 12px;
  color: var(--v2-text-text-base);
  background: transparent;
  white-space: nowrap;
  user-select: text;
  -webkit-user-select: text;
}
.gp-dln {
  flex: 0 0 auto;
  width: 42px;
  box-sizing: border-box;
  padding: 0 6px 0 4px;
  text-align: right;
  font-size: 11px;
  color: var(--v2-text-text-faint);
  font-variant-numeric: tabular-nums;
  border-right: 1px solid var(--v2-border-border-muted);
  user-select: none;
  -webkit-user-select: none;
}
.gp-dsign {
  flex: 0 0 auto;
  width: 18px;
  text-align: center;
  font-weight: 600;
  color: var(--v2-text-text-muted);
  user-select: none;
  -webkit-user-select: none;
}
.gp-dtext {
  flex: 1 0 auto;
  padding: 0 16px 0 3px;
  white-space: pre;
  tab-size: 4;
  -moz-tab-size: 4;
}
.gp-dline-unified .gp-dln { width: 40px; border-right: none; }
.gp-dline-unified .gp-dln-new { border-right: 1px solid var(--v2-border-border-muted); }
.gp-dline-add { background: var(--v2-state-bg-success); }
.gp-dline-add .gp-dsign { color: var(--v2-state-fg-success); }
.gp-dline-add .gp-dln { color: var(--v2-state-fg-success); border-right-color: var(--v2-state-border-success); }
.gp-dline-del { background: var(--v2-state-bg-danger); }
.gp-dline-del .gp-dsign { color: var(--v2-state-fg-danger); }
.gp-dline-del .gp-dln { color: var(--v2-state-fg-danger); border-right-color: var(--v2-state-border-danger); }
.gp-dline-empty { background: var(--v2-background-bg-layer-01); }
.gp-dline-empty .gp-dln { border-right-color: var(--v2-border-border-muted); color: transparent; }
.gp-dline-empty .gp-dsign { color: transparent; }
.gp-dline-empty .gp-dtext { color: transparent; }
.gp-dhunk {
  height: 24px;
  line-height: 24px;
  font-size: 11px;
  color: var(--v2-text-text-faint);
  background: var(--v2-background-bg-layer-02);
  border-top: 1px solid var(--v2-border-border-muted);
  border-bottom: 1px solid var(--v2-border-border-muted);
}
.gp-dhunk-text {
  padding: 0 10px;
  white-space: nowrap;
  user-select: none;
  -webkit-user-select: none;
}
.gp-d-nonl {
  display: inline-block;
  margin-left: 10px;
  padding: 0 5px;
  height: 15px;
  line-height: 15px;
  border-radius: 4px;
  border: 1px solid var(--v2-state-border-warning);
  background: var(--v2-state-bg-warning);
  color: var(--v2-state-fg-warning);
  font-family: var(--v2-font-family-sans);
  font-size: 10px;
  font-weight: 600;
  vertical-align: 1px;
  user-select: none;
  -webkit-user-select: none;
}

/* Diff inside the narrow-screen dialog */
.gp-diff-dialog-body {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: min(72vh, 440px);
  min-height: 200px;
  min-width: 0;
  box-sizing: border-box;
}
.gp-diff-in-dialog {
  flex: 1 1 auto;
  height: auto;
  border: 1px solid var(--v2-border-border-muted);
  border-radius: 8px;
  overflow: hidden;
  background: var(--v2-background-bg-layer-01);
}

/* File context menu */
.gp-ctx-layer {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
}
.gp-ctx {
  position: fixed;
  z-index: 1;
  min-width: 224px;
  max-width: min(340px, calc(100vw - 16px));
  box-sizing: border-box;
  padding: 5px;
  border-radius: 10px;
  border: 1px solid var(--v2-border-border-base);
  background: var(--v2-background-bg-layer-02);
  color: var(--v2-text-text-base);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28), 0 2px 8px rgba(0, 0, 0, 0.18);
  font-family: var(--v2-font-family-sans);
  font-size: 12.5px;
  line-height: 1.35;
  outline: none;
  user-select: none;
  -webkit-user-select: none;
}
.gp-ctx-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--v2-text-text-base);
  font: inherit;
  text-align: left;
  cursor: pointer;
  outline: none;
  white-space: nowrap;
}
.gp-ctx-item:not(:disabled):hover,
.gp-ctx-item:not(:disabled):focus {
  background: var(--v2-background-bg-layer-03);
}
.gp-ctx-item:focus-visible {
  box-shadow: inset 0 0 0 1px var(--v2-border-border-focus);
}
.gp-ctx-item:disabled {
  color: var(--v2-text-text-faint);
  cursor: default;
  opacity: 0.55;
}
.gp-ctx-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 16px;
  color: var(--v2-icon-icon-muted);
}
.gp-ctx-item:not(:disabled):hover .gp-ctx-icon,
.gp-ctx-item:not(:disabled):focus .gp-ctx-icon {
  color: var(--v2-icon-icon-base);
}
.gp-ctx-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.gp-ctx-sep {
  height: 1px;
  margin: 4px 6px;
  background: var(--v2-border-border-muted);
}
`
