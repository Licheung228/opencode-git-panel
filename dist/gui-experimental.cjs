"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const e=require("solid-js/web"),de=require("@opencode/plugin/gui"),Ze=require("@opencode/plugin/gui/review"),o=require("solid-js"),y={type:"string"},ue={type:"boolean"},V={type:"number"},xe={type:"object",properties:{path:y,origPath:y,status:y,index:y,worktree:y,kind:y},required:["path","origPath","status","index","worktree","kind"],additionalProperties:!1},Ne={type:"object",properties:{kind:y,root:y,branch:y,detached:ue,unborn:ue,upstream:y,ahead:V,behind:V,operation:y,staged:{type:"array",items:xe},changes:{type:"array",items:xe},untracked:{type:"array",items:xe},conflicts:{type:"array",items:xe},error:y},required:["kind","root","branch","detached","unborn","upstream","ahead","behind","operation","staged","changes","untracked","conflicts","error"],additionalProperties:!1},et={type:"object",properties:{root:y,origin:y,depth:V,relativePath:y,status:Ne},required:["root","origin","depth","relativePath","status"],additionalProperties:!1},tt={type:"object",properties:{kind:y,directory:y,depth:V,repos:{type:"array",items:et},scanned:V,error:y},required:["kind","directory","depth","repos","scanned","error"],additionalProperties:!1},_e={type:"object",properties:{ok:ue,error:y},required:["ok","error"],additionalProperties:!1},nt={type:"object",properties:{ok:ue,error:y,hash:y,subject:y},required:["ok","error","hash","subject"],additionalProperties:!1},rt={type:"object",properties:{kind:y,oldNumber:V,newNumber:V,text:y,noNewline:ue},required:["kind","oldNumber","newNumber","text","noNewline"],additionalProperties:!1},it={type:"object",properties:{oldStart:V,oldLines:V,newStart:V,newLines:V,lines:{type:"array",items:rt}},required:["oldStart","oldLines","newStart","newLines","lines"],additionalProperties:!1},ot={type:"object",properties:{status:y,directory:y,path:y,origPath:y,section:y,oldLabel:y,newLabel:y,oldPath:y,newPath:y,additions:V,deletions:V,hunks:{type:"array",items:it},error:y,message:y},required:["status","directory","path","origPath","section","oldLabel","newLabel","oldPath","newPath","additions","deletions","hunks","error","message"],additionalProperties:!1},at={type:"object",properties:{directory:y,path:y,origPath:y,section:y},required:["directory","path","origPath","section"],additionalProperties:!1},lt={type:"object",properties:{directory:y},required:["directory"],additionalProperties:!1},st={type:"object",properties:{directory:y,depth:V,refresh:ue},required:["directory","depth","refresh"],additionalProperties:!1},Se={type:"object",properties:{directory:y,paths:{type:"array",items:y}},required:["directory","paths"],additionalProperties:!1},ct={type:"object",properties:{directory:y,message:y,stageAll:ue},required:["directory","message","stageAll"],additionalProperties:!1},dt={id:"git-panel",methods:{status:{input:lt,output:Ne},explore:{input:st,output:tt},stage:{input:Se,output:_e},unstage:{input:Se,output:_e},commit:{input:ct,output:nt},diff:{input:at,output:ot}},events:{}},pt=dt;function we(t){if(!t)return 0;const n=new Set(t.staged.map(p=>p.path)),i=new Set([...t.changes.map(p=>p.path),...t.untracked.map(p=>p.path),...t.conflicts.map(p=>p.path)]);for(const p of n)i.delete(p);return n.size+i.size}function je(t){const n=t.rpc(pt);return{status:i=>n.status(i),explore:i=>n.explore(i),stage:i=>n.stage(i),unstage:i=>n.unstage(i),commit:i=>n.commit(i),diff:i=>n.diff(i)}}function re(t){if(typeof t=="string")return t;if(t&&typeof t=="object"){const n=t;for(const i of["message","error","reason","detail"]){const p=n[i];if(typeof p=="string"&&p.trim())return p}}return"Git 操作失败"}function ut(t){return[{key:"conflicts",title:"合并冲突",files:t.conflicts},{key:"staged",title:"暂存的更改",files:t.staged},{key:"changes",title:"更改",files:t.changes},{key:"untracked",title:"未跟踪的文件",files:t.untracked}]}function gt(t){switch(t){case"conflicts":return"合并冲突";case"staged":return"暂存的更改";case"changes":return"更改";case"untracked":return"未跟踪的文件";default:return t}}function pe(t){const n=t.endsWith("/")?t.slice(0,-1):t,i=n.lastIndexOf("/");return i===-1?t:n.slice(i+1)+(t.endsWith("/")?"/":"")}function ft(t){const n=t.endsWith("/")?t.slice(0,-1):t,i=n.lastIndexOf("/");return i===-1?"":n.slice(0,i)}function Te(t){return t.origPath?`${t.origPath} → ${t.path}`:t.path}const ht={merge:"合并中",rebase:"变基中","cherry-pick":"拣选中",revert:"回退中",bisect:"二分查找中"};function Re(t){return ht[t]??t}function $e(t){return t.detached?"分离的 HEAD":t.branch||"HEAD"}function se(t){return pe(t.replace(/\/+$/,"")||t)||t}function qe(t){return!t.relativePath||t.relativePath==="."?"当前目录":t.origin==="enclosing"?`上级目录（${t.relativePath}）`:t.relativePath.includes("/")?t.relativePath:`./${t.relativePath}`}function mt(t){const n=se(t.root),i=qe(t);return i===`./${n}`?n:`${n} · ${i}`}function vt(t){switch(t){case"A":case"U":case"?":return"success";case"M":case"T":return"warning";case"D":return"danger";case"R":case"C":return"info";case"!":return"danger";default:return"muted"}}function Fe(t){return t.kind==="untracked"?"U":t.kind==="unmerged"?"!":t.status==="."?"?":t.status}function ze(t){const n=new Set;for(const i of t)i.origPath&&n.add(i.origPath),n.add(i.path);return Array.from(n)}const xt=`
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
`;var bt=e.template("<div class=gp-row><button type=button class=gp-row-main><span></span><span class=gp-name></span><span class=gp-dir></span></button><span class=gp-row-actions>"),wt=e.template("<span class=gp-repo-branch>"),yt=e.template('<span class="gp-repo-badge gp-repo-badge-error">读取失败'),$t=e.template('<span class="gp-repo-badge gp-repo-badge-clean">干净'),kt=e.template('<span class="gp-repo-badge gp-repo-badge-dirty"> 项更改'),Oe=e.template('<span class="gp-pill gp-pill-ahead">↑'),Be=e.template('<span class="gp-pill gp-pill-behind">↓'),Ge=e.template('<span class="gp-pill gp-pill-op">'),He=e.template('<span class="gp-pill gp-pill-neutral">尚无提交'),Ct=e.template('<button type=button><span class=gp-repo-main><span class=gp-repo-line><span class=gp-repo-name></span></span><span class="gp-repo-line gp-repo-meta"><span class=gp-repo-location></span><span class=gp-repo-flags>'),_t=e.template("<div class=gp-diff-notice-title>"),St=e.template("<div class=gp-diff-notice-desc>"),zt=e.template("<div class=gp-diff-notice><div>"),We=e.template("<span class=gp-d-nonl>无结尾换行"),Pt=e.template("<div><span class=gp-dln></span><span class=gp-dsign></span><span class=gp-dtext>"),Lt=e.template('<div><span class="gp-dln gp-dln-old"></span><span class="gp-dln gp-dln-new"></span><span class=gp-dsign></span><span class=gp-dtext>'),At=e.template('<span class="gp-diff-stat gp-diff-stat-add"title=新增行数>+'),Mt=e.template('<span class="gp-diff-stat gp-diff-stat-del"title=删除行数>−'),It=e.template("<span class=gp-diff-range> → "),Dt=e.template('<div class=gp-diff-colheads><div class=gp-diff-colhead><span class=gp-diff-collabel></span><span class=gp-diff-colpath></span></div><div class=gp-diff-colhead><span class="gp-diff-collabel gp-diff-collabel-new"></span><span class=gp-diff-colpath>'),Pe=e.template("<div class=gp-diff-notice-actions>"),Et=e.template("<div class=gp-diff-notice><div class=gp-diff-notice-desc>正在读取差异…"),Nt=e.template("<div role=region><div class=gp-diff-head><div class=gp-diff-title><span class=gp-diff-fileicon></span><div class=gp-diff-titlewrap><div class=gp-diff-filename></div><div class=gp-diff-filepath></div></div></div><div class=gp-diff-actions><div class=gp-seg role=group aria-label=差异显示方式><button type=button title=左右分栏对比旧版本与新版本>分栏</button><button type=button title=上下统一视图>统一</button></div></div></div><div class=gp-diff-sub><span class=gp-diff-repo><span></span></span><span class=gp-diff-section></span></div><div>"),jt=e.template("<div class=gp-diff-uscroll><div class=gp-diff-lines>"),Tt=e.template("<div class=gp-diff-cols><div class=gp-diff-col><div class=gp-diff-lines></div></div><div class=gp-diff-col><div class=gp-diff-lines>"),ye=e.template('<div class="gp-dline gp-dhunk"><span class=gp-dhunk-text>'),Rt=e.template("<div class=gp-ctx-layer><div class=gp-ctx role=menu tabindex=-1>"),qt=e.template("<div class=gp-ctx-sep role=separator>"),Ft=e.template("<button type=button role=menuitem class=gp-ctx-item><span class=gp-ctx-icon></span><span class=gp-ctx-label>"),Ot=e.template("<div class=gp-diff-dialog-body>"),Bt=e.template("<div class=gp-root>"),Gt=e.template("<div class=gp-center><div class=gp-center-desc>正在探查 Git 仓库…"),Le=e.template('<div class=gp-center><div class="gp-center-icon gp-center-danger"></div><div class=gp-center-title>无法读取 Git 状态</div><div class=gp-center-desc></div><div class=gp-center-actions>'),Ht=e.template("<div class=gp-toolbar>"),Wt=e.template("<div class=gp-picker-list role=group aria-label=发现的仓库>"),Ut=e.template("<div class=gp-picker><button type=button class=gp-picker-head><span></span><span class=gp-picker-title>仓库</span><span class=gp-count>"),Vt=e.template("<div class=gp-footer>"),Kt=e.template("<div class=gp-banner role=alert>"),Xt=e.template("<div class=gp-center><div class=gp-center-icon></div><div class=gp-center-title>未发现 Git 仓库</div><div class=gp-center-code></div><div class=gp-center-desc>已探查当前目录及下级 <!> 层子目录，共检查 <!> 个子目录。</div><div class=gp-center-desc>子文件夹包含 .git 时会自动列在这里；可点击刷新重试。"),Yt=e.template("<span class=gp-picker-current>当前 "),Jt=e.template("<div class=gp-center><div class=gp-center-desc>请选择一个仓库查看状态"),Qt=e.template("<div class=gp-header><div class=gp-branch><span class=gp-branch-icon></span><span class=gp-branch-name>"),Zt=e.template("<div class=gp-commit><textarea class=gp-textarea placeholder=输入提交信息… aria-label=提交信息 rows=3></textarea><div class=gp-commit-row><span>"),en=e.template("<div class=gp-list>"),tn=e.template("<div class=gp-center-desc>当前分支还没有任何提交，暂存文件后即可创建首次提交。"),nn=e.template('<div class=gp-center><div class="gp-center-icon gp-center-ok"></div><div class=gp-center-title>工作区干净</div><div class=gp-center-desc>没有需要提交的更改'),Ae=e.template("<span class=gp-row-actions>"),rn=e.template("<div class=gp-section><div class=gp-section-head><button type=button class=gp-section-toggle><span></span><span class=gp-section-title></span><span class=gp-count>"),Me=e.template("<span class=gp-footer-root>"),on=e.template("<span>已探查 <!> 层"),an=e.template("<span> 项更改"),ln=e.template("<div class=gp-difftab><span class=gp-difftab-name>");const be="git",sn="diff",ke="diff:",Ue="git-panel.diff.mode",Ve=2e3,cn=2,dn={A:"新增",M:"修改",D:"删除",R:"重命名",C:"复制",T:"类型变更",U:"未跟踪","!":"合并冲突","?":"未跟踪"};function pn(t){return t.kind==="unmerged"?"合并冲突":dn[Fe(t)]??"已更改"}function Ie(t){return we(t)===0?"没有可提交的更改":t.staged.length>0?`${t.staged.length} 个文件已暂存 · Ctrl/⌘ + Enter 提交`:"尚未暂存文件，提交时将询问是否全部暂存"}const un={id:be,title:"Git",closable:"compact"};function gn(t){const n=t.section==="staged"?t.file.origPath:"",i=[t.root,t.section,t.file.path,n].map(p=>encodeURIComponent(p)).join("|");return`${ke}${i}`}function Ke(t){if(!t.startsWith(ke))return null;const n=t.slice(ke.length).split("|");if(n.length!==4)return null;try{const[i,p,g,l]=n.map(m=>decodeURIComponent(m));return!i||!g||p!=="staged"&&p!=="changes"&&p!=="untracked"&&p!=="conflicts"?null:{root:i,section:p,path:g,origPath:l}}catch{return null}}function Ce(t,n){const i=n.replace(/\/+$/,"");return t.endsWith("/")?`${t}${i}`:`${t}/${i}`}function fn(t){try{const n=window.localStorage.getItem(Ue);if(n==="split"||n==="unified")return n}catch{}return t}function hn(t){try{window.localStorage.setItem(Ue,t)}catch{}}function mn(t){return/\.(html?|xhtml)$/i.test(t)}function Xe(t,n){const i=t.replace(/\\/g,"/").replace(/\/+$/,""),p=n.replace(/\\/g,"/");return p===i||p.startsWith(`${i}/`)}function Ye(t,n){const i=n.directory;return n.pending?!1:typeof i!="string"||!i?!0:Xe(t,i)}function Je(t,n,i){const p=i??t.sessions.current();if(!p)return{ok:!1,message:"请先打开一个会话，再打开文件。"};const g=p.directory;if(mn(n)&&typeof g=="string"&&g&&!Xe(g,n)){const l=t.desktop;return l?(t.toast.show({title:"工作区外的 HTML 文件",description:"内置查看器只能预览工作区内的 HTML，已交给系统默认应用打开。",duration:4e3}),l.launch(n).catch(m=>{t.toast.show({title:"无法用系统默认应用打开",description:re(m),variant:"error",duration:7e3})}),{ok:!0}):{ok:!1,message:"工作区外的 HTML 文件无法在内置查看器中预览，请改用桌面端或系统浏览器打开。"}}try{if(t.links.open({href:n,exact:!0,session:p}))return{ok:!0}}catch{}return{ok:!1,message:"当前没有可用的文件打开器，请确认文件存在且当前会话可用。"}}function vn(t,n){if(!t||t.status!==n.status||t.additions!==n.additions||t.deletions!==n.deletions||t.message!==n.message||t.error!==n.error||t.oldLabel!==n.oldLabel||t.newLabel!==n.newLabel||t.oldPath!==n.oldPath||t.newPath!==n.newPath||t.hunks.length!==n.hunks.length)return!1;for(let i=0;i<t.hunks.length;i++){const p=t.hunks[i],g=n.hunks[i];if(p.oldStart!==g.oldStart||p.oldLines!==g.oldLines||p.newStart!==g.newStart||p.newLines!==g.newLines||p.lines.length!==g.lines.length)return!1;for(let l=0;l<p.lines.length;l++){const m=p.lines[l],P=g.lines[l];if(m.kind!==P.kind||m.oldNumber!==P.oldNumber||m.newNumber!==P.newNumber||m.text!==P.text||m.noNewline!==P.noNewline)return!1}}return!0}function xn(t){const n=t.ui,i=()=>Fe(t.file),p=()=>vt(i()),g=()=>Te(t.file),l=()=>{const $=ft(t.file.path);return $?`${$}/`:""},m=()=>t.section==="conflicts",P=()=>m()?"标记为已解决":"暂存";return(()=>{var $=bt(),L=$.firstChild,_=L.firstChild,x=_.nextSibling,N=x.nextSibling,B=L.nextSibling;return $.$$keydown=z=>{(z.key==="ContextMenu"||z.shiftKey&&z.key==="F10")&&(z.preventDefault(),t.onMenu(z))},e.addEventListener($,"contextmenu",t.onMenu,!0),L.$$click=()=>t.onOpen(),e.insert(_,i),e.insert(x,()=>pe(t.file.path)),e.insert(N,(()=>{var z=e.memo(()=>!!t.file.origPath);return()=>z()?`← ${t.file.origPath}`:l()})()),e.insert(B,e.createComponent(o.Show,{get when(){return t.section==="staged"},get fallback(){return e.createComponent(n.Tooltip,{get value(){return P()},get children(){return e.createComponent(n.IconButton,{get icon(){return m()?"check":"plus"},get label(){return P()},size:"small",get disabled(){return t.busy},onClick:()=>t.onStage(t.file)})}})},get children(){return e.createComponent(n.Tooltip,{value:"取消暂存",get children(){return e.createComponent(n.IconButton,{icon:"minus",label:"取消暂存",size:"small",get disabled(){return t.busy},onClick:()=>t.onUnstage(t.file)})}})}})),e.effect(z=>{var F=`${g()}
点击查看差异 · 右键更多操作`,j=`查看 ${g()} 的差异`,T=`gp-status gp-tone-${p()}`,K=pn(t.file);return F!==z.e&&e.setAttribute(L,"title",z.e=F),j!==z.t&&e.setAttribute(L,"aria-label",z.t=j),T!==z.a&&e.className(_,z.a=T),K!==z.o&&e.setAttribute(_,"title",z.o=K),z},{e:void 0,t:void 0,a:void 0,o:void 0}),$})()}function bn(t){const n=()=>t.repo().status,i=()=>n().kind==="repo",p=()=>we(n());return(()=>{var g=Ct(),l=g.firstChild,m=l.firstChild,P=m.firstChild,$=m.nextSibling,L=$.firstChild,_=L.nextSibling;return g.$$click=()=>t.onSelect(t.repo().root),e.insert(P,()=>se(t.repo().root)),e.insert(m,e.createComponent(o.Show,{get when(){return i()},get children(){var x=wt();return e.insert(x,e.createComponent(t.ui.Icon,{name:"branch",size:"small"}),null),e.insert(x,()=>$e(n()),null),x}}),null),e.insert(m,e.createComponent(o.Show,{get when(){return!i()},get children(){return yt()}}),null),e.insert(m,e.createComponent(o.Show,{get when(){return e.memo(()=>!!i())()&&p()===0},get children(){var x=$t(),N=x.firstChild;return e.insert(x,e.createComponent(t.ui.Icon,{name:"check",size:"small"}),N),x}}),null),e.insert(m,e.createComponent(o.Show,{get when(){return e.memo(()=>!!i())()&&p()>0},get children(){var x=kt(),N=x.firstChild;return e.insert(x,p,N),x}}),null),e.insert(L,()=>qe(t.repo())),e.insert(_,e.createComponent(o.Show,{get when(){return e.memo(()=>!!i())()&&n().ahead>0},get children(){var x=Oe();return x.firstChild,e.insert(x,()=>n().ahead,null),e.effect(()=>e.setAttribute(x,"title",`领先上游 ${n().ahead} 个提交`)),x}}),null),e.insert(_,e.createComponent(o.Show,{get when(){return e.memo(()=>!!i())()&&n().behind>0},get children(){var x=Be();return x.firstChild,e.insert(x,()=>n().behind,null),e.effect(()=>e.setAttribute(x,"title",`落后上游 ${n().behind} 个提交`)),x}}),null),e.insert(_,e.createComponent(o.Show,{get when(){return e.memo(()=>!!i())()&&n().operation},get children(){var x=Ge();return e.insert(x,()=>Re(n().operation)),x}}),null),e.insert(_,e.createComponent(o.Show,{get when(){return e.memo(()=>!!i())()&&n().unborn},get children(){return He()}}),null),e.effect(x=>{var N=`gp-repo-item${t.selected?" gp-repo-item-selected":""}`,B=t.selected,z=t.repo().root;return N!==x.e&&e.className(g,x.e=N),B!==x.t&&e.setAttribute(g,"aria-pressed",x.t=B),z!==x.a&&e.setAttribute(g,"title",x.a=z),x},{e:void 0,t:void 0,a:void 0}),g})()}function le(t){return(()=>{var n=zt(),i=n.firstChild;return e.insert(i,e.createComponent(t.ui.Icon,{get name(){return t.icon},size:"large"})),e.insert(n,e.createComponent(o.Show,{get when(){return t.title},get children(){var p=_t();return e.insert(p,()=>t.title),p}}),null),e.insert(n,e.createComponent(o.Show,{get when(){return t.description},get children(){var p=St();return e.insert(p,()=>t.description),p}}),null),e.insert(n,()=>t.children,null),e.effect(()=>e.className(i,`gp-diff-notice-icon gp-diff-notice-${t.tone??"muted"}`)),n})()}function De(t){const n=()=>t.line,i=()=>{const l=n();return l?l.kind==="del"?"gp-dline-del":l.kind==="add"?"gp-dline-add":"gp-dline-context":"gp-dline-empty"},p=()=>{const l=n();if(!l)return"";const m=t.side==="old"?l.oldNumber:l.newNumber;return m>0?String(m):""},g=()=>{const l=n();return l?l.kind==="add"?"+":l.kind==="del"?"-":" ":""};return(()=>{var l=Pt(),m=l.firstChild,P=m.nextSibling,$=P.nextSibling;return e.insert(m,p),e.insert(P,g),e.insert($,()=>n()?.text,null),e.insert($,e.createComponent(o.Show,{get when(){return n()?.noNewline},get children(){return We()}}),null),e.effect(L=>{var _=`gp-dline ${i()}`,x=n()?void 0:"true";return _!==L.e&&e.className(l,L.e=_),x!==L.t&&e.setAttribute(l,"aria-hidden",L.t=x),L},{e:void 0,t:void 0}),l})()}function wn(t){const n=()=>t.line,i=()=>n().kind==="del"?"gp-dline-del":n().kind==="add"?"gp-dline-add":"gp-dline-context";return(()=>{var p=Lt(),g=p.firstChild,l=g.nextSibling,m=l.nextSibling,P=m.nextSibling;return e.insert(g,(()=>{var $=e.memo(()=>n().oldNumber>0);return()=>$()?n().oldNumber:""})()),e.insert(l,(()=>{var $=e.memo(()=>n().newNumber>0);return()=>$()?n().newNumber:""})()),e.insert(m,(()=>{var $=e.memo(()=>n().kind==="add");return()=>$()?"+":n().kind==="del"?"-":" "})()),e.insert(P,()=>n().text,null),e.insert(P,e.createComponent(o.Show,{get when(){return n().noNewline},get children(){return We()}}),null),e.effect(()=>e.className(p,`gp-dline gp-dline-unified ${i()}`)),p})()}function Ee(t){return`@@ -${t.oldStart},${t.oldLines} +${t.newStart},${t.newLines} @@`}function Qe(t){const n=t.ctx,i=n.ui,p=je(n.client),g=o.createMemo(()=>Ke(t.tabId)),[l,m]=o.createSignal(null),[P,$]=o.createSignal(!0),[L,_]=o.createSignal(!1),[x,N]=o.createSignal(""),[B,z]=o.createSignal(fn(t.dialog?"unified":"split"));let F=!1,j=0,T=!1,K,Y,ee=!0;function G(d){z(d),hn(d)}async function W(d=!1){const k=g();if(!k){$(!1),_(!1),N("差异标签无效或已损坏，请从 Git 面板重新打开文件。");return}if(T&&!d)return;const M=++j;T=!0,d&&(_(!0),N(""));try{const D=await p.diff({directory:k.root,path:k.path,origPath:k.origPath,section:k.section});if(F||M!==j)return;if(!D||typeof D.status!="string"){(d||!l())&&N("无法读取差异：服务端返回了空结果。");return}N(""),m(Q=>vn(Q,D)?Q:D)}catch(D){if(F||M!==j)return;(d||!l())&&N(re(D))}finally{M===j&&(T=!1,F||($(!1),_(!1)))}}o.createEffect(()=>{t.tabId,t.session.key,j++,T=!1,ee=!0,m(null),N(""),$(!0),_(!1),o.untrack(()=>{W(!1)})}),o.createEffect(()=>{t.tabId;const d=setInterval(()=>{F||T||document.visibilityState==="visible"&&o.untrack(t.active)&&W(!1)},Ve);o.onCleanup(()=>clearInterval(d))}),o.createEffect(()=>{const d=t.active();d&&!ee&&o.untrack(()=>{!F&&!T&&l()&&W(!1)}),ee=d}),o.onMount(()=>{const d=()=>{document.visibilityState==="visible"&&!F&&!T&&t.active()&&l()&&W(!1)};document.addEventListener("visibilitychange",d),o.onCleanup(()=>document.removeEventListener("visibilitychange",d))}),o.onCleanup(()=>{F=!0,j++,T=!1});const U=o.createMemo(()=>{const d=l();return!!d&&d.status==="ok"&&d.hunks.length>0}),ce=o.createMemo(()=>{const d=l();if(!d||d.status!=="ok")return[];const k=[];for(const M of d.hunks){k.push({hunk:Ee(M)});for(const D of M.lines)k.push({line:D})}return k}),J=o.createMemo(()=>{const d=l();if(!d||d.status!=="ok")return[];const k=[];for(const M of d.hunks){k.push({hunk:Ee(M)});let D=0;for(;D<M.lines.length;){const Q=M.lines[D];if(Q.kind==="context"){k.push({old:Q,new:Q}),D++;continue}const Z=[],ie=[];for(;D<M.lines.length&&M.lines[D].kind!=="context";)M.lines[D].kind==="del"?Z.push(M.lines[D]):ie.push(M.lines[D]),D++;const oe=Math.max(Z.length,ie.length);for(let te=0;te<oe;te++)k.push({old:Z[te],new:ie[te]})}}return k}),v=()=>{const d=g();if(!d||d.path.endsWith("/"))return!1;const k=l();return k?k.status==="folder"||k.status==="missing"?!1:k.status==="ok"||k.status==="binary"||k.status==="too-large"?k.newPath!=="":!0:!0},S=()=>{const d=t.changes();return d.status==="active"?d.value:void 0},b=()=>{const d=g();return!!S()&&!!d&&Ye(d.root,t.session)};function H(){const d=g();if(!d)return;const k=Je(n,Ce(d.root,d.path),t.session);k.ok||n.toast.show({title:"无法用 OpenCode 打开文件",description:k.message??"当前没有可用的文件打开器。",variant:"error",duration:7e3})}function I(){const d=S(),k=g();!d||!k||(d.open(t.session),d.focus(t.session,k.path))}function E(d){const k=d==="left"?K:Y,M=d==="left"?Y:K;!k||!M||(M.scrollLeft!==k.scrollLeft&&(M.scrollLeft=k.scrollLeft),M.scrollTop!==k.scrollTop&&(M.scrollTop=k.scrollTop))}const X=()=>{const d=g();return d?pe(d.path)||d.path:"差异"},ge=()=>{const d=g();return d?Ce(d.root,d.path):""},me=()=>{const d=g();return d?d.section==="staged"&&d.origPath?`${d.origPath} → ${d.path}`:d.path:""};return(()=>{var d=Nt(),k=d.firstChild,M=k.firstChild,D=M.firstChild,Q=D.nextSibling,Z=Q.firstChild,ie=Z.nextSibling,oe=M.nextSibling,te=oe.firstChild,fe=te.firstChild,he=fe.nextSibling,ve=k.nextSibling,ae=ve.firstChild,c=ae.firstChild,u=ae.nextSibling,s=ve.nextSibling;return e.insert(D,e.createComponent(i.Icon,{name:"code-lines",size:"normal"})),e.insert(Z,X),e.insert(ie,me),fe.$$click=()=>G("split"),he.$$click=()=>G("unified"),e.insert(oe,e.createComponent(o.Show,{get when(){return v()},get children(){return e.createComponent(i.Button,{variant:"neutral",size:"small",icon:"open-file",onClick:H,children:"用 OpenCode 打开"})}}),null),e.insert(oe,e.createComponent(o.Show,{get when(){return e.memo(()=>!!b())()&&v()},get children(){return e.createComponent(i.Tooltip,{value:"用原生 Review 打开（当前会话仓库的未提交更改）",get children(){return e.createComponent(i.IconButton,{icon:"review",label:"用原生 Review 打开",size:"small",onClick:I})}})}}),null),e.insert(oe,e.createComponent(i.Tooltip,{value:"刷新差异",get children(){return e.createComponent(i.IconButton,{icon:"refresh",label:"刷新差异",size:"small",get busy(){return L()},onClick:()=>{W(!0)}})}}),null),e.insert(ae,e.createComponent(i.Icon,{name:"folder",size:"small"}),c),e.insert(c,(()=>{var r=e.memo(()=>!!g());return()=>r()?se(g().root):""})()),e.insert(u,(()=>{var r=e.memo(()=>!!g());return()=>r()?gt(g().section):""})()),e.insert(ve,e.createComponent(o.Show,{get when(){return U()},get children(){return[(()=>{var r=At();return r.firstChild,e.insert(r,()=>l().additions,null),r})(),(()=>{var r=Mt();return r.firstChild,e.insert(r,()=>l().deletions,null),r})(),(()=>{var r=It(),a=r.firstChild;return e.insert(r,()=>l().oldLabel,a),e.insert(r,()=>l().newLabel,null),e.effect(()=>e.setAttribute(r,"title",`${l().oldLabel} → ${l().newLabel}`)),r})()]}}),null),e.insert(d,e.createComponent(o.Show,{get when(){return e.memo(()=>B()==="split")()&&U()},get children(){var r=Dt(),a=r.firstChild,f=a.firstChild,w=f.nextSibling,h=a.nextSibling,C=h.firstChild,O=C.nextSibling;return e.insert(f,()=>l().oldLabel),e.insert(w,()=>l().oldPath||"（无文件）"),e.insert(C,()=>l().newLabel),e.insert(O,()=>l().newPath||"（无文件）"),e.effect(q=>{var A=l().oldPath,R=l().newPath;return A!==q.e&&e.setAttribute(a,"title",q.e=A),R!==q.t&&e.setAttribute(h,"title",q.t=R),q},{e:void 0,t:void 0}),r}}),s),e.insert(s,e.createComponent(o.Switch,{get children(){return[e.createComponent(o.Match,{get when(){return!g()},get children(){return e.createComponent(le,{ui:i,icon:"circle-exclamation",tone:"danger",title:"无法显示差异",description:"差异标签无效或已损坏，请从 Git 面板重新打开文件。"})}}),e.createComponent(o.Match,{get when(){return x()},get children(){return e.createComponent(le,{ui:i,icon:"circle-exclamation",tone:"danger",title:"无法读取差异",get description(){return x()},get children(){var r=Pe();return e.insert(r,e.createComponent(i.Button,{variant:"neutral",size:"small",onClick:()=>{W(!0)},children:"重试"})),r}})}}),e.createComponent(o.Match,{get when(){return e.memo(()=>!l())()&&P()},get children(){var r=Et(),a=r.firstChild;return e.insert(r,e.createComponent(i.Loader,{size:"large"}),a),r}}),e.createComponent(o.Match,{get when(){return l()},children:r=>e.createComponent(o.Switch,{get children(){return[e.createComponent(o.Match,{get when(){return r().status==="error"},get children(){return e.createComponent(le,{ui:i,icon:"circle-exclamation",tone:"danger",title:"无法读取差异",get description(){return r().message||r().error||"未知错误"},get children(){var a=Pe();return e.insert(a,e.createComponent(i.Button,{variant:"neutral",size:"small",onClick:()=>{W(!0)},children:"重试"})),a}})}}),e.createComponent(o.Match,{get when(){return r().status==="binary"},get children(){return e.createComponent(le,{ui:i,icon:"file-ban",title:"二进制文件",get description(){return r().message||"二进制文件无法显示文本差异。"}})}}),e.createComponent(o.Match,{get when(){return r().status==="too-large"},get children(){return e.createComponent(le,{ui:i,icon:"file-document",title:"文件过大，已跳过差异",get description(){return r().message}})}}),e.createComponent(o.Match,{get when(){return r().status==="folder"},get children(){return e.createComponent(le,{ui:i,icon:"folder",title:"未跟踪的文件夹",get description(){return r().message||"这是一个未跟踪的文件夹，请选择其中的文件查看差异。"}})}}),e.createComponent(o.Match,{get when(){return r().status==="missing"},get children(){return e.createComponent(le,{ui:i,icon:"file-ban",title:"没有可显示的内容",get description(){return r().message||"文件可能已被移除或状态已变化。"}})}}),e.createComponent(o.Match,{get when(){return r().hunks.length===0},get children(){return e.createComponent(le,{ui:i,icon:"circle-check",tone:"ok",title:"没有文本差异",get description(){return r().message||"两边的文本内容一致。"}})}}),e.createComponent(o.Match,{get when(){return B()==="unified"},get children(){var a=jt(),f=a.firstChild;return e.insert(f,e.createComponent(o.For,{get each(){return ce()},children:w=>e.createComponent(o.Show,{get when(){return w.hunk!==void 0},get fallback(){return e.createComponent(wn,{get line(){return w.line}})},get children(){var h=ye(),C=h.firstChild;return e.insert(C,()=>w.hunk),h}})})),a}}),e.createComponent(o.Match,{get when(){return B()==="split"},get children(){var a=Tt(),f=a.firstChild,w=f.firstChild,h=f.nextSibling,C=h.firstChild;f.addEventListener("scroll",()=>E("left"));var O=K;typeof O=="function"?e.use(O,f):K=f,e.insert(w,e.createComponent(o.For,{get each(){return J()},children:A=>e.createComponent(o.Show,{get when(){return A.hunk!==void 0},get fallback(){return e.createComponent(De,{side:"old",get line(){return A.old}})},get children(){var R=ye(),ne=R.firstChild;return e.insert(ne,()=>A.hunk),R}})})),h.addEventListener("scroll",()=>E("right"));var q=Y;return typeof q=="function"?e.use(q,h):Y=h,e.insert(C,e.createComponent(o.For,{get each(){return J()},children:A=>e.createComponent(o.Show,{get when(){return A.hunk!==void 0},get fallback(){return e.createComponent(De,{side:"new",get line(){return A.new}})},get children(){var R=ye(),ne=R.firstChild;return e.insert(ne,()=>A.hunk),R}})})),a}})]}})})]}})),e.effect(r=>{var a=`gp-diff${t.dialog?" gp-diff-in-dialog":""}`,f=`差异 · ${me()||"文件"}`,w=ge(),h=ge(),C=`gp-seg-btn${B()==="split"?" gp-seg-active":""}`,O=B()==="split",q=`gp-seg-btn${B()==="unified"?" gp-seg-active":""}`,A=B()==="unified",R=g()?.root,ne=`gp-diff-body${U()?"":" gp-diff-body-plain"}`;return a!==r.e&&e.className(d,r.e=a),f!==r.t&&e.setAttribute(d,"aria-label",r.t=f),w!==r.a&&e.setAttribute(Z,"title",r.a=w),h!==r.o&&e.setAttribute(ie,"title",r.o=h),C!==r.i&&e.className(fe,r.i=C),O!==r.n&&e.setAttribute(fe,"aria-pressed",r.n=O),q!==r.s&&e.className(he,r.s=q),A!==r.h&&e.setAttribute(he,"aria-pressed",r.h=A),R!==r.r&&e.setAttribute(ae,"title",r.r=R),ne!==r.d&&e.className(s,r.d=ne),r},{e:void 0,t:void 0,a:void 0,o:void 0,i:void 0,n:void 0,s:void 0,h:void 0,r:void 0,d:void 0}),d})()}function yn(t){const n=t.ctx,i=t.ui,p=t.state,g=p.request,l=()=>g,m=()=>Ce(g.root,g.file.path),P=()=>g.file.path.endsWith("/"),$=()=>g.file.status==="D",L=()=>!P()&&!$(),_=n.desktop,x=_?.os==="windows"?"在文件资源管理器中显示":_?.os==="linux"?"在文件管理器中显示":"在访达中显示",[N,B]=o.createSignal({x:p.x,y:p.y,placed:!1});let z,F=!1;function j(v,S){n.toast.show({title:v,description:S,variant:"error",duration:7e3})}function T(v){F||(F=!0,t.onClose(v))}function K(){const v=Je(n,m());v.ok||j("无法用 OpenCode 打开文件",v.message??"请先打开一个会话，并确认文件存在。")}function Y(){_&&_.launch(m()).catch(v=>j("无法用系统默认应用打开",re(v)))}function ee(){_&&_.reveal(m()).then(v=>{v||j("无法在文件管理器中显示",m())}).catch(v=>j("无法在文件管理器中显示",re(v)))}function G(){n.system.copy(m()).then(()=>{n.toast.show({title:"已复制路径",description:m(),duration:2200})}).catch(v=>j("复制失败",re(v)))}function W(){const v=t.changes();if(v.status!=="active")return;const S=n.sessions.current();if(!S){j("无法打开原生 Review","请先打开一个会话。");return}v.value.open(S),v.value.focus(S,l().file.path)}const U=()=>{const v=[{id:"diff",label:"查看差异",icon:"code-lines",run:()=>t.onOpenDiff(l())},{id:"open",label:"用 OpenCode 打开文件",icon:"open-file",disabled:!L(),run:K},{id:"launch",label:"用系统默认应用打开",icon:"arrow-up-right",disabled:!_||!L(),run:Y},{id:"reveal",label:x,icon:"folder",disabled:!_,run:ee},{id:"copy",label:"复制路径",icon:"copy",run:G}],S=[],b=n.sessions.current();return t.changes().status==="active"&&b&&Ye(l().root,b)&&S.push({id:"review",label:"用原生 Review 打开",icon:"review",disabled:!L(),run:W}),S.length>0?[v,S]:[v]};o.onMount(()=>{const v=z;if(!v)return;const S=8,b=v.getBoundingClientRect(),H=Math.max(S,Math.min(p.x,window.innerWidth-b.width-S)),I=Math.max(S,Math.min(p.y,window.innerHeight-b.height-S));B({x:H,y:I,placed:!0}),queueMicrotask(()=>{if(F||!z)return;(z.querySelector('[role="menuitem"]:not(:disabled)')??z).focus({preventScroll:!0})});const E=()=>T(!1);window.addEventListener("resize",E),window.addEventListener("blur",E),o.onCleanup(()=>{window.removeEventListener("resize",E),window.removeEventListener("blur",E)})});function ce(v){if(v.key==="Escape"){v.preventDefault(),v.stopPropagation(),T(!0);return}if(v.key==="Tab"){v.preventDefault(),v.stopPropagation(),T(!0);return}const S=z;if(!S)return;const b=Array.from(S.querySelectorAll('[role="menuitem"]:not(:disabled)'));if(b.length===0)return;const H=b.indexOf(document.activeElement);let I=-1;v.key==="ArrowDown"?I=H<0?0:(H+1)%b.length:v.key==="ArrowUp"?I=H<=0?b.length-1:H-1:v.key==="Home"?I=0:v.key==="End"&&(I=b.length-1),I>=0&&(v.preventDefault(),v.stopPropagation(),b[I]?.focus({preventScroll:!0}))}function J(v){v.disabled||(T(!0),queueMicrotask(()=>{try{v.run()}catch(S){j("操作失败",re(S))}}))}return e.createComponent(e.Portal,{get mount(){return document.body},get children(){var v=Rt(),S=v.firstChild;return v.$$contextmenu=b=>{b.preventDefault(),T(!0)},v.$$pointerdown=b=>{b.target===b.currentTarget&&T(!0)},S.$$contextmenu=b=>{b.preventDefault(),b.stopPropagation()},S.$$keydown=ce,e.use(b=>{z=b},S),e.insert(S,e.createComponent(o.For,{get each(){return U()},children:(b,H)=>[e.createComponent(o.Show,{get when(){return H()>0},get children(){return qt()}}),e.createComponent(o.For,{each:b,children:I=>(()=>{var E=Ft(),X=E.firstChild,ge=X.nextSibling;return E.$$click=()=>J(I),e.insert(X,e.createComponent(i.Icon,{get name(){return I.icon},size:"small"})),e.insert(ge,()=>I.label),e.effect(()=>E.disabled=I.disabled),E})()})]})),e.effect(b=>{var H=`${Te(l().file)} 的操作`,I=`${N().x}px`,E=`${N().y}px`,X=N().placed?"visible":"hidden";return H!==b.e&&e.setAttribute(S,"aria-label",b.e=H),I!==b.t&&e.setStyleProperty(S,"left",b.t=I),E!==b.a&&e.setStyleProperty(S,"top",b.a=E),X!==b.o&&e.setStyleProperty(S,"visibility",b.o=X),b},{e:void 0,t:void 0,a:void 0,o:void 0}),v}})}function $n(t){const n=t.ctx,i=n.ui,p=je(n.client),[g,l]=o.createSignal(null),[m,P]=o.createSignal(""),[$,L]=o.createSignal(""),[_,x]=o.createSignal({}),[N,B]=o.createSignal({}),[z,F]=o.createSignal(null),[j,T]=o.createSignal(!0),[K,Y]=o.createSignal(null);let ee,G=!1,W=0,U=null,ce="";function J(c,u){n.toast.show({title:c,description:u,variant:"error",duration:8e3})}function v(c){return c.repos.length===0?"":(c.repos.find(s=>s.origin==="enclosing")??c.repos[0]).root}function S(c){const u=g(),s=!!u&&u.repos.length>0;l(c),F(r=>r&&c.repos.some(a=>a.root===r)?r:r===""&&s?"":v(c))}function b(c=!1){if(U)return c?U.catch(()=>{}).then(()=>b(!0)):U;const u=W,s=t.directory(),r=p.explore({directory:s,depth:cn,refresh:c}).then(a=>{if(G||u!==W)return;if(!a||a.kind==="error"){P(a&&a.error||"无法读取 Git 状态");return}P("");const f=JSON.stringify(a);f!==ce&&(ce=f,S(a))}).catch(a=>{!G&&u===W&&P(re(a))}).finally(()=>{U===r&&(U=null)});return U=r,r}function H(c){$()||F(c)}const I=o.createMemo(()=>g()?.repos??[]),E=o.createMemo(()=>{const c=z();if(c)return I().find(u=>u.root===c)}),X=o.createMemo(()=>{const c=E();return!c||c.status.kind!=="repo"?[]:ut(c.status).filter(u=>u.files.length>0)}),ge=()=>{const c=E();return c?_()[c.root]??"":""};function me(c,u){x(s=>({...s,[c]:u}))}async function d(c,u){if($())return!1;L(c);try{const s=await u();return G?!1:s.ok?(await b(!0),!0):(J("操作失败",s.error||"Git 操作失败"),!1)}catch(s){return G||J("操作失败",re(s)),!1}finally{G||L("")}}function k(c,u){d(`正在暂存 ${pe(u.path)}…`,()=>p.stage({directory:c,paths:[u.path]}))}function M(c,u){d(`正在取消暂存 ${pe(u.path)}…`,()=>p.unstage({directory:c,paths:ze([u])}))}function D(c,u){u.length!==0&&d("正在暂存更改…",()=>p.stage({directory:c,paths:u.map(s=>s.path)}))}function Q(c,u){u.length!==0&&d("正在取消暂存…",()=>p.unstage({directory:c,paths:ze(u)}))}function Z(c){const u=n.sessions.current();if(!u){J("无法查看差异","请先打开一个会话。");return}const s=gn(c);if(n.layout.narrow()){const r=`差异 · ${pe(c.file.path)||c.file.path}`;n.dialogs.open(a=>e.createComponent(i.Dialog,{title:r,size:"x-large",get footer(){return e.createComponent(i.Button,{variant:"neutral",size:"small",onClick:()=>a.close(),children:"关闭"})},get children(){var f=Ot();return e.insert(f,e.createComponent(Qe,{ctx:n,tabId:s,session:u,active:()=>!0,get changes(){return t.changes},dialog:!0})),f}}));return}n.layout.open(`${n.id}:${s}`,u,{tab:"open",background:!0})}function ie(c,u,s,r){c.preventDefault(),c.stopPropagation();const a=c.currentTarget;let f="clientX"in c?c.clientX:0,w="clientY"in c?c.clientY:0;if(f===0&&w===0){const C=a.getBoundingClientRect();f=C.left+24,w=C.bottom}const h=a.querySelector(".gp-row-main");Y({request:{root:u,section:s,file:r},x:f,y:w,trigger:h})}function oe(c){const u=o.untrack(K);if(Y(null),c&&u?.trigger){const s=u.trigger;queueMicrotask(()=>{s.isConnected&&s.focus({preventScroll:!0})})}}async function te(){if($())return;const c=E();if(!c||c.status.kind!=="repo")return;const u=c.root,s=c.status,r=(_()[u]??"").trim();if(!r){n.toast.show({title:"无法提交",description:"请先输入提交信息",variant:"error"}),ee?.focus();return}const a=we(s);if(a===0){n.toast.show({title:"没有可提交的更改",variant:"default"});return}let f=!1;if(s.staged.length===0){if(!await n.dialogs.confirm({title:"提交更改",description:`仓库“${se(u)}”当前没有暂存的文件。是否先暂存全部 ${a} 项更改，再一起提交？`,confirm:"全部暂存并提交",cancel:"取消"})||G)return;f=!0}L("commit");try{const w=await p.commit({directory:u,message:r,stageAll:f});if(G)return;if(!w.ok){J("提交失败",w.error||"git commit 失败");return}me(u,""),n.toast.show({title:"提交成功",description:w.hash?`${se(u)} · ${w.hash} · ${w.subject}`:`${se(u)} · ${w.subject}`,variant:"success"}),await b(!0)}catch(w){G||J("提交失败",re(w))}finally{G||L("")}}function fe(c){c.key==="Enter"&&(c.metaKey||c.ctrlKey)&&!c.isComposing&&(c.preventDefault(),te())}const he=(c,u)=>`${c}\0${u}`;function ve(c,u){const s=he(c,u);B(r=>({...r,[s]:!r[s]}))}function ae(c,u){return N()[he(c,u)]===!0}return o.createEffect(()=>{t.directory(),W++,ce="",U=null,l(null),P(""),L(""),x({}),B({}),F(null),T(!0),Y(null),o.untrack(()=>{b(!0)});const c=setInterval(()=>{!G&&!$()&&document.visibilityState==="visible"&&b()},Ve);o.onCleanup(()=>{clearInterval(c),W++})}),o.onMount(()=>{const c=()=>{document.visibilityState==="visible"&&!G&&!$()&&b(!0)};document.addEventListener("visibilitychange",c),o.onCleanup(()=>document.removeEventListener("visibilitychange",c))}),o.onCleanup(()=>{G=!0,U=null}),(()=>{var c=Bt();return e.insert(c,e.createComponent(o.Show,{get when(){return g()},get fallback(){return e.createComponent(o.Show,{get when(){return m()},get fallback(){return(()=>{var u=Gt(),s=u.firstChild;return e.insert(u,e.createComponent(i.Loader,{size:"large"}),s),u})()},children:u=>(()=>{var s=Le(),r=s.firstChild,a=r.nextSibling,f=a.nextSibling,w=f.nextSibling;return e.insert(r,e.createComponent(i.Icon,{name:"circle-exclamation",size:"large"})),e.insert(f,u),e.insert(w,e.createComponent(i.Button,{variant:"neutral",size:"small",onClick:()=>{b(!0)},children:"重试"})),s})()})},children:u=>[(()=>{var s=Ht();return e.insert(s,e.createComponent(i.Tooltip,{value:"刷新",get children(){return e.createComponent(i.IconButton,{icon:"refresh",label:"刷新",size:"small",get disabled(){return $()!==""},onClick:()=>{b(!0)}})}})),s})(),e.createComponent(o.Show,{get when(){return m()},children:s=>(()=>{var r=Kt();return e.insert(r,s),r})()}),e.createComponent(o.Show,{get when(){return I().length>0},get fallback(){return(()=>{var s=Xt(),r=s.firstChild,a=r.nextSibling,f=a.nextSibling,w=f.nextSibling,h=w.firstChild,C=h.nextSibling,O=C.nextSibling,q=O.nextSibling;return q.nextSibling,e.insert(r,e.createComponent(i.Icon,{name:"info",size:"large"})),e.insert(f,()=>u().directory||t.directory()),e.insert(w,()=>u().depth,C),e.insert(w,()=>u().scanned,q),s})()},get children(){return[e.createComponent(o.Show,{get when(){return I().length>1},get children(){var s=Ut(),r=s.firstChild,a=r.firstChild,f=a.nextSibling,w=f.nextSibling;return r.$$click=()=>T(h=>!h),e.insert(a,e.createComponent(i.Icon,{name:"chevron-down",size:"small"})),e.insert(w,()=>I().length),e.insert(r,e.createComponent(o.Show,{get when(){return E()},children:h=>(()=>{var C=Yt();return C.firstChild,e.insert(C,()=>se(h().root),null),C})()}),null),e.insert(s,e.createComponent(o.Show,{get when(){return j()},get children(){var h=Wt();return e.insert(h,e.createComponent(o.Index,{get each(){return I()},children:C=>e.createComponent(bn,{ui:i,repo:C,get selected(){return z()===C().root},onSelect:H})})),h}}),null),e.effect(h=>{var C=j(),O=`gp-chevron${j()?"":" gp-chevron-collapsed"}`;return C!==h.e&&e.setAttribute(r,"aria-expanded",h.e=C),O!==h.t&&e.className(a,h.t=O),h},{e:void 0,t:void 0}),s}}),e.createComponent(o.Show,{get when(){return E()},get fallback(){return Jt()},children:s=>e.createComponent(o.Show,{get when(){return s().status.kind==="repo"},get fallback(){return(()=>{var r=Le(),a=r.firstChild,f=a.nextSibling,w=f.nextSibling,h=w.nextSibling;return e.insert(a,e.createComponent(i.Icon,{name:"circle-exclamation",size:"large"})),e.insert(w,()=>s().status.error||"未知错误"),e.insert(h,e.createComponent(i.Button,{variant:"neutral",size:"small",onClick:()=>{b(!0)},children:"重试"})),r})()},get children(){return[(()=>{var r=Qt(),a=r.firstChild,f=a.firstChild,w=f.nextSibling;return e.insert(f,e.createComponent(i.Icon,{name:"branch",size:"small"})),e.insert(w,()=>$e(s().status)),e.insert(a,e.createComponent(o.Show,{get when(){return s().status.ahead>0},get children(){var h=Oe();return h.firstChild,e.insert(h,()=>s().status.ahead,null),e.effect(()=>e.setAttribute(h,"title",`领先上游 ${s().status.ahead} 个提交`)),h}}),null),e.insert(a,e.createComponent(o.Show,{get when(){return s().status.behind>0},get children(){var h=Be();return h.firstChild,e.insert(h,()=>s().status.behind,null),e.effect(()=>e.setAttribute(h,"title",`落后上游 ${s().status.behind} 个提交`)),h}}),null),e.insert(a,e.createComponent(o.Show,{get when(){return s().status.operation},get children(){var h=Ge();return e.insert(h,()=>Re(s().status.operation)),h}}),null),e.insert(a,e.createComponent(o.Show,{get when(){return s().status.unborn},get children(){return He()}}),null),e.effect(()=>e.setAttribute(w,"title",$e(s().status))),r})(),(()=>{var r=Zt(),a=r.firstChild,f=a.nextSibling,w=f.firstChild;a.$$keydown=fe,a.$$input=C=>me(s().root,C.currentTarget.value);var h=ee;return typeof h=="function"?e.use(h,a):ee=a,e.setAttribute(a,"spellcheck",!1),e.insert(w,()=>Ie(s().status)),e.insert(f,e.createComponent(i.Button,{variant:"contrast",size:"small",get busy(){return $()==="commit"},get disabled(){return $()!==""},onClick:()=>{te()},children:"提交"}),null),e.effect(C=>{var O=`gp-hint${s().status.staged.length>0?" gp-hint-staged":""}`,q=Ie(s().status);return O!==C.e&&e.className(w,C.e=O),q!==C.t&&e.setAttribute(w,"title",C.t=q),C},{e:void 0,t:void 0}),e.effect(()=>a.value=ge()),r})(),e.createComponent(o.Show,{get when(){return X().length>0},get fallback(){return(()=>{var r=nn(),a=r.firstChild,f=a.nextSibling;return f.nextSibling,e.insert(a,e.createComponent(i.Icon,{name:"circle-check",size:"large"})),e.insert(r,e.createComponent(o.Show,{get when(){return s().status.unborn},get children(){return tn()}}),null),r})()},get children(){var r=en();return e.insert(r,e.createComponent(o.For,{get each(){return X()},children:a=>(()=>{var f=rn(),w=f.firstChild,h=w.firstChild,C=h.firstChild,O=C.nextSibling,q=O.nextSibling;return h.$$click=()=>ve(s().root,a.key),e.insert(C,e.createComponent(i.Icon,{name:"chevron-down",size:"small"})),e.insert(O,()=>a.title),e.insert(q,()=>a.files.length),e.insert(w,e.createComponent(o.Show,{get when(){return e.memo(()=>a.key==="staged")()&&a.files.length>0},get children(){var A=Ae();return e.insert(A,e.createComponent(i.Tooltip,{value:"全部取消暂存",get children(){return e.createComponent(i.IconButton,{icon:"minus",label:"全部取消暂存",size:"small",get disabled(){return $()!==""},onClick:()=>Q(s().root,a.files)})}})),A}}),null),e.insert(w,e.createComponent(o.Show,{get when(){return e.memo(()=>a.key==="changes"||a.key==="untracked")()&&a.files.length>0},get children(){var A=Ae();return e.insert(A,e.createComponent(i.Tooltip,{value:"全部暂存",get children(){return e.createComponent(i.IconButton,{icon:"plus",label:"全部暂存",size:"small",get disabled(){return $()!==""},onClick:()=>D(s().root,a.files)})}})),A}}),null),e.insert(f,e.createComponent(o.Show,{get when(){return!ae(s().root,a.key)},get children(){return e.createComponent(o.For,{get each(){return a.files},children:A=>e.createComponent(xn,{ui:i,get section(){return a.key},file:A,get busy(){return $()!==""},onStage:R=>k(s().root,R),onUnstage:R=>M(s().root,R),onOpen:()=>Z({root:s().root,section:a.key,file:A}),onMenu:R=>ie(R,s().root,a.key,A)})})}}),null),e.effect(A=>{var R=!ae(s().root,a.key),ne=`gp-chevron${ae(s().root,a.key)?" gp-chevron-collapsed":""}`;return R!==A.e&&e.setAttribute(h,"aria-expanded",A.e=R),ne!==A.t&&e.className(C,A.t=ne),A},{e:void 0,t:void 0}),f})()})),r}})]}})})]}}),(()=>{var s=Vt();return e.insert(s,e.createComponent(o.Show,{get when(){return E()},get fallback(){return[(()=>{var r=Me();return e.insert(r,()=>u().directory||t.directory()),e.effect(()=>e.setAttribute(r,"title",u().directory||t.directory())),r})(),(()=>{var r=on(),a=r.firstChild,f=a.nextSibling;return f.nextSibling,e.insert(r,()=>u().depth,f),r})()]},children:r=>[(()=>{var a=Me();return e.insert(a,(()=>{var f=e.memo(()=>I().length>1);return()=>f()?mt(r()):r().root})()),e.effect(()=>e.setAttribute(a,"title",r().root)),a})(),(()=>{var a=an(),f=a.firstChild;return e.insert(a,()=>we(r().status),f),a})()]})),s})()]}),null),e.insert(c,e.createComponent(o.Show,{get when(){return K()},children:u=>e.createComponent(yn,{ctx:n,ui:i,get state(){return u()},get changes(){return t.changes},onClose:oe,onOpenDiff:Z})}),null),c})()}const kn=de.Plugin.define({setup(t){const n=t.use(Ze.Changes),i=new Map,p=l=>{const m=Ke(l);if(!m)return;const P=i.get(l);if(P)return P;const $=pe(m.path)||m.path,L={id:l,title:`${$} · ${se(m.root)}`,label:()=>(()=>{var _=ln(),x=_.firstChild;return e.insert(_,e.createComponent(t.ui.Icon,{name:"code-lines",size:"small"}),x),e.insert(x,$),_})(),closable:"compact"};return i.set(l,L),L},g=()=>{const l=t.sessions.current();if(!l){t.toast.show({title:"Git",description:"请先打开一个会话，再查看 Git 状态",variant:"default"});return}t.layout.open(`${t.id}:${be}`,l,{tab:"select",background:!0})};t.add(de.Style,xt),t.add(de.Panel,{id:be,region:"side",width:340,mobile:{title:"Git",order:50,kind:"menu",icon:"branch",cached:!0},list:l=>l.open.includes(be)?[un]:[],render:l=>e.createComponent($n,{ctx:t,directory:()=>l.session.directory,changes:n})}),t.add(de.Panel,{id:sn,region:"side",width:720,list:l=>l.open.flatMap(m=>{const P=p(m);return P?[P]:[]}),render:l=>{const m=de.usePanel();return e.createComponent(Qe,{ctx:t,get tabId(){return l.tab.id},get session(){return l.session},active:()=>m.visible(),changes:n})}}),t.add(de.Command,()=>({id:"open",title:"Git: 查看状态与提交",description:"打开源代码管理面板，探查当前目录及子文件夹中的 Git 仓库，查看分支、更改并提交",keywords:"git scm commit stage status 源代码管理 提交 暂存 仓库 子目录",group:"Git",section:"session",bind:"mod+shift+g",slash:{name:"git"},suggested:!0,run:()=>g()})),t.add(de.MenuItem,{id:"git",menu:"session.panel",title:"Git",icon:"branch",keybind:`${t.id}.open`,order:10,run:()=>g()})}});e.delegateEvents(["contextmenu","keydown","click","pointerdown","input"]);exports.default=kn;
