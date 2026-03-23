import { useState, useEffect, useRef } from "react";

const STAGES = [
  { id: "pre", label: "Ingest", icon: "⬆", desc: "Upload & Analyse" },
  { id: "stage1", label: "Parameters", icon: "⚙", desc: "12 ID Inputs" },
  { id: "stage2", label: "IDD", icon: "📋", desc: "Outline & Strategy" },
  { id: "stage3", label: "Storyboard", icon: "🎬", desc: "Screen by Screen" },
  { id: "stage4", label: "Mockups", icon: "🎨", desc: "Visual Concepts" },
];

const COLORS = {
  ink: "#0D0D0F",
  paper: "#F7F5F0",
  cream: "#EDE9DF",
  sage: "#4A7C6F",
  sage2: "#6BA894",
  rust: "#B85C38",
  gold: "#C9A84C",
  mist: "#8A9BAB",
  slate: "#2C3E50",
  white: "#FEFEFE",
};

const css = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Mono:wght@300;400;500&family=Instrument+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --ink: #0D0D0F;
    --paper: #F7F5F0;
    --cream: #EDE9DF;
    --sage: #4A7C6F;
    --sage2: #6BA894;
    --rust: #B85C38;
    --gold: #C9A84C;
    --mist: #8A9BAB;
    --slate: #2C3E50;
    --white: #FEFEFE;
  }

  body { background: var(--paper); color: var(--ink); font-family: 'Instrument Sans', sans-serif; }

  .platform-root {
    min-height: 100vh;
    display: grid;
    grid-template-columns: 260px 1fr;
    grid-template-rows: auto 1fr;
  }

  /* TOP BAR */
  .topbar {
    grid-column: 1 / -1;
    background: var(--ink);
    color: var(--paper);
    padding: 0 32px;
    height: 56px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 2px solid var(--sage);
  }
  .topbar-brand {
    font-family: 'DM Serif Display', serif;
    font-size: 20px;
    letter-spacing: -0.5px;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .topbar-brand span.accent { color: var(--sage2); }
  .topbar-brand .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--rust); display: inline-block; }
  .topbar-meta {
    font-family: 'DM Mono', monospace;
    font-size: 11px;
    color: var(--mist);
    display: flex;
    align-items: center;
    gap: 20px;
  }
  .topbar-meta .badge {
    background: var(--sage);
    color: white;
    padding: 2px 10px;
    border-radius: 20px;
    font-size: 10px;
    letter-spacing: 0.5px;
    text-transform: uppercase;
  }

  /* SIDEBAR */
  .sidebar {
    background: var(--ink);
    color: var(--paper);
    padding: 32px 0;
    border-right: 1px solid rgba(255,255,255,0.06);
    display: flex;
    flex-direction: column;
    gap: 0;
    position: sticky;
    top: 56px;
    height: calc(100vh - 56px);
    overflow-y: auto;
  }

  .sidebar-section-label {
    font-family: 'DM Mono', monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 2px;
    color: var(--mist);
    padding: 0 24px 12px;
    opacity: 0.6;
  }

  .stage-nav-item {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 24px;
    cursor: pointer;
    transition: all 0.2s;
    border-left: 3px solid transparent;
    position: relative;
  }
  .stage-nav-item:hover { background: rgba(255,255,255,0.04); }
  .stage-nav-item.active {
    background: rgba(74,124,111,0.15);
    border-left-color: var(--sage2);
  }
  .stage-nav-item.completed .stage-icon-wrap { background: var(--sage); color: white; }
  .stage-nav-item.locked { opacity: 0.35; cursor: not-allowed; }

  .stage-icon-wrap {
    width: 36px; height: 36px;
    border-radius: 8px;
    background: rgba(255,255,255,0.08);
    display: flex; align-items: center; justify-content: center;
    font-size: 16px;
    flex-shrink: 0;
    transition: all 0.2s;
  }
  .stage-nav-item.active .stage-icon-wrap {
    background: var(--sage);
  }

  .stage-nav-text { flex: 1; min-width: 0; }
  .stage-nav-text .stage-label {
    font-size: 13px;
    font-weight: 600;
    color: var(--paper);
    display: block;
  }
  .stage-nav-text .stage-desc {
    font-family: 'DM Mono', monospace;
    font-size: 10px;
    color: var(--mist);
    display: block;
    margin-top: 1px;
  }
  .stage-nav-item.active .stage-nav-text .stage-label { color: var(--sage2); }

  .check-mark { color: var(--sage2); font-size: 14px; }

  .sidebar-divider { height: 1px; background: rgba(255,255,255,0.06); margin: 16px 24px; }

  .sidebar-project-info {
    padding: 16px 24px;
    margin-top: auto;
  }
  .project-chip {
    background: rgba(255,255,255,0.05);
    border: 1px solid rgba(255,255,255,0.1);
    border-radius: 8px;
    padding: 12px;
  }
  .project-chip .proj-label {
    font-family: 'DM Mono', monospace;
    font-size: 9px;
    color: var(--mist);
    text-transform: uppercase;
    letter-spacing: 1px;
    display: block;
    margin-bottom: 4px;
  }
  .project-chip .proj-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--paper);
  }
  .project-chip .proj-stage {
    font-size: 11px;
    color: var(--sage2);
    margin-top: 2px;
  }

  /* MAIN CONTENT */
  .main-content {
    background: var(--paper);
    overflow-y: auto;
    min-height: calc(100vh - 56px);
  }

  /* PAGE HEADER */
  .page-header {
    padding: 40px 48px 32px;
    border-bottom: 1px solid var(--cream);
    background: var(--white);
  }
  .page-header .stage-tag {
    font-family: 'DM Mono', monospace;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 2px;
    color: var(--sage);
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }
  .stage-tag::before { content: ''; display: block; width: 24px; height: 1px; background: var(--sage); }
  .page-header h1 {
    font-family: 'DM Serif Display', serif;
    font-size: 36px;
    line-height: 1.1;
    letter-spacing: -1px;
    color: var(--ink);
    margin-bottom: 8px;
  }
  .page-header .subtitle {
    font-size: 14px;
    color: var(--mist);
    max-width: 560px;
    line-height: 1.6;
  }

  .page-body { padding: 40px 48px; }

  /* UPLOAD ZONE */
  .upload-zone {
    border: 2px dashed var(--mist);
    border-radius: 16px;
    background: var(--white);
    padding: 60px 40px;
    text-align: center;
    cursor: pointer;
    transition: all 0.25s;
    position: relative;
    overflow: hidden;
  }
  .upload-zone::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, rgba(74,124,111,0.03) 0%, rgba(107,168,148,0.03) 100%);
    opacity: 0;
    transition: opacity 0.25s;
  }
  .upload-zone:hover { border-color: var(--sage); }
  .upload-zone:hover::before { opacity: 1; }
  .upload-zone .upload-icon { font-size: 40px; margin-bottom: 16px; }
  .upload-zone h3 { font-family: 'DM Serif Display', serif; font-size: 22px; margin-bottom: 8px; }
  .upload-zone p { font-size: 13px; color: var(--mist); margin-bottom: 20px; }
  .upload-types { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; }
  .type-pill {
    background: var(--cream);
    border-radius: 20px;
    padding: 4px 12px;
    font-family: 'DM Mono', monospace;
    font-size: 11px;
    color: var(--slate);
  }

  /* AI BRIEF PANEL */
  .brief-panel {
    background: var(--ink);
    color: var(--paper);
    border-radius: 16px;
    padding: 32px;
    margin-top: 32px;
    position: relative;
    overflow: hidden;
  }
  .brief-panel::after {
    content: 'AI';
    position: absolute;
    top: -20px;
    right: -10px;
    font-family: 'DM Serif Display', serif;
    font-size: 120px;
    color: rgba(255,255,255,0.03);
    font-style: italic;
    pointer-events: none;
  }
  .brief-panel .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 24px;
  }
  .brief-panel h2 {
    font-family: 'DM Serif Display', serif;
    font-size: 22px;
    display: flex; align-items: center; gap: 10px;
  }
  .ai-pill {
    background: var(--sage);
    color: white;
    font-family: 'DM Mono', monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    padding: 3px 10px;
    border-radius: 20px;
  }
  .brief-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 16px;
  }
  .brief-item {
    background: rgba(255,255,255,0.05);
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 10px;
    padding: 16px;
  }
  .brief-item .item-label {
    font-family: 'DM Mono', monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    color: var(--sage2);
    display: block;
    margin-bottom: 6px;
  }
  .brief-item .item-value {
    font-size: 14px;
    line-height: 1.5;
    color: var(--paper);
  }
  .brief-item .item-value.highlight { color: var(--gold); font-weight: 600; }
  .brief-item.full-width { grid-column: 1 / -1; }
  .gap-list { list-style: none; display: flex; flex-direction: column; gap: 6px; }
  .gap-list li {
    display: flex; align-items: flex-start; gap: 8px;
    font-size: 13px;
  }
  .gap-list li::before { content: '⚠'; font-size: 12px; flex-shrink: 0; margin-top: 1px; }
  .gap-list li.sme::before { content: '👤'; }
  .gap-list li.legal::before { content: '⚖'; }

  /* FORM SECTIONS */
  .form-sections { display: flex; flex-direction: column; gap: 32px; }
  .form-section {
    background: var(--white);
    border-radius: 16px;
    border: 1px solid var(--cream);
    overflow: hidden;
  }
  .form-section-header {
    padding: 20px 28px;
    border-bottom: 1px solid var(--cream);
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .section-number {
    width: 32px; height: 32px;
    border-radius: 8px;
    background: var(--ink);
    color: var(--sage2);
    font-family: 'DM Mono', monospace;
    font-size: 12px;
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
    font-weight: 500;
  }
  .section-title { font-size: 15px; font-weight: 600; color: var(--ink); }
  .section-subtitle { font-size: 12px; color: var(--mist); margin-top: 1px; }
  .form-section-body { padding: 24px 28px; }

  .field-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 20px; }
  .field-group:last-child { margin-bottom: 0; }
  .field-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--slate);
    display: flex; align-items: center; gap: 6px;
  }
  .field-label .optional {
    font-family: 'DM Mono', monospace;
    font-size: 9px;
    color: var(--mist);
    font-weight: 400;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .field-input {
    padding: 10px 14px;
    border: 1.5px solid var(--cream);
    border-radius: 8px;
    font-family: 'Instrument Sans', sans-serif;
    font-size: 13px;
    background: var(--paper);
    color: var(--ink);
    transition: all 0.2s;
    outline: none;
    width: 100%;
  }
  .field-input:focus { border-color: var(--sage); background: var(--white); }

  select.field-input { cursor: pointer; }

  .field-with-ai {
    display: flex; gap: 8px;
  }
  .field-with-ai .field-input { flex: 1; }
  .ai-suggest-btn {
    flex-shrink: 0;
    padding: 0 14px;
    border: 1.5px solid var(--sage);
    border-radius: 8px;
    background: transparent;
    color: var(--sage);
    font-family: 'DM Mono', monospace;
    font-size: 10px;
    cursor: pointer;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    transition: all 0.2s;
    white-space: nowrap;
    display: flex; align-items: center; gap: 6px;
  }
  .ai-suggest-btn:hover { background: var(--sage); color: white; }
  .ai-suggest-btn.loading { opacity: 0.6; cursor: wait; }
  .ai-suggest-btn .spin {
    display: inline-block;
    animation: spin 1s linear infinite;
  }
  @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

  .field-ai-tag {
    display: flex; align-items: center; gap: 6px;
    font-family: 'DM Mono', monospace;
    font-size: 10px;
    color: var(--sage);
    margin-top: 4px;
  }
  .field-ai-tag::before { content: '✦'; }

  /* MULTI SELECT */
  .multi-select-grid {
    display: flex; flex-wrap: wrap; gap: 8px;
  }
  .multi-chip {
    padding: 7px 14px;
    border-radius: 20px;
    border: 1.5px solid var(--cream);
    background: var(--paper);
    font-size: 12px;
    cursor: pointer;
    transition: all 0.2s;
    color: var(--slate);
    white-space: nowrap;
  }
  .multi-chip:hover { border-color: var(--sage); color: var(--sage); }
  .multi-chip.selected {
    background: var(--sage);
    border-color: var(--sage);
    color: white;
  }

  /* FIELDS ROW */
  .fields-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }

  /* OBJECTIVES LIST */
  .objectives-list { display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px; }
  .objective-item {
    display: flex; align-items: flex-start; gap: 10px;
    background: var(--paper);
    border: 1.5px solid var(--cream);
    border-radius: 10px;
    padding: 12px 14px;
  }
  .objective-item.ai-gen { border-color: rgba(74,124,111,0.3); background: rgba(74,124,111,0.04); }
  .obj-bloom {
    flex-shrink: 0;
    padding: 3px 8px;
    border-radius: 6px;
    font-family: 'DM Mono', monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .obj-bloom.remember { background: #EBF5FB; color: #1A5276; }
  .obj-bloom.understand { background: #E9F7EF; color: #1D6A3E; }
  .obj-bloom.apply { background: #FEF9E7; color: #784212; }
  .obj-bloom.analyse { background: #F4ECF7; color: #6C3483; }
  .obj-bloom.evaluate { background: #FDEDEC; color: #922B21; }
  .obj-bloom.create { background: #FDF2E9; color: #784212; }
  .obj-text { flex: 1; font-size: 13px; color: var(--ink); line-height: 1.5; }
  .obj-actions { display: flex; gap: 6px; flex-shrink: 0; }
  .obj-action-btn {
    width: 26px; height: 26px; border-radius: 6px; border: none;
    background: transparent; cursor: pointer; color: var(--mist);
    display: flex; align-items: center; justify-content: center;
    font-size: 13px; transition: all 0.15s;
  }
  .obj-action-btn:hover { background: var(--cream); color: var(--ink); }
  .obj-action-btn.delete:hover { background: #FDEDEC; color: var(--rust); }

  /* CONTENT OUTLINE */
  .outline-tree { display: flex; flex-direction: column; gap: 2px; }
  .outline-module {
    border: 1px solid var(--cream);
    border-radius: 12px;
    overflow: hidden;
    background: var(--white);
    margin-bottom: 12px;
  }
  .module-header {
    padding: 16px 20px;
    background: var(--ink);
    color: var(--paper);
    display: flex; align-items: center; gap: 14px;
    cursor: pointer;
  }
  .module-num {
    width: 28px; height: 28px; border-radius: 6px;
    background: var(--sage);
    display: flex; align-items: center; justify-content: center;
    font-family: 'DM Mono', monospace; font-size: 11px; font-weight: 500;
    flex-shrink: 0;
  }
  .module-title { flex: 1; font-size: 14px; font-weight: 600; }
  .module-meta { font-family: 'DM Mono', monospace; font-size: 10px; color: var(--mist); display: flex; gap: 16px; }
  .module-meta span { display: flex; align-items: center; gap: 4px; }
  .module-body { padding: 16px 20px; display: flex; flex-direction: column; gap: 10px; }

  .topic-item {
    border-left: 2px solid var(--cream);
    padding: 10px 16px;
    margin-left: 12px;
  }
  .topic-item .topic-title { font-size: 13px; font-weight: 600; color: var(--ink); margin-bottom: 6px; }
  .topic-points { list-style: none; display: flex; flex-direction: column; gap: 4px; }
  .topic-points li {
    font-size: 12px; color: var(--slate); display: flex; align-items: flex-start; gap: 8px;
  }
  .topic-points li::before { content: '–'; color: var(--sage); flex-shrink: 0; }
  .gap-flag {
    margin-top: 8px;
    background: rgba(184,92,56,0.08);
    border: 1px solid rgba(184,92,56,0.2);
    border-radius: 6px;
    padding: 6px 10px;
    font-size: 11px;
    color: var(--rust);
    display: flex; align-items: center; gap: 6px;
  }
  .gap-flag::before { content: '⚠'; flex-shrink: 0; }

  /* STORYBOARD */
  .storyboard-layout {
    display: grid;
    grid-template-columns: 280px 1fr;
    gap: 0;
    background: var(--white);
    border: 1px solid var(--cream);
    border-radius: 16px;
    overflow: hidden;
    min-height: 600px;
  }
  .screen-list {
    border-right: 1px solid var(--cream);
    background: var(--paper);
    padding: 16px 0;
    overflow-y: auto;
  }
  .screen-list-header {
    padding: 0 16px 12px;
    font-family: 'DM Mono', monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    color: var(--mist);
    border-bottom: 1px solid var(--cream);
    margin-bottom: 8px;
  }
  .screen-list-item {
    padding: 10px 16px;
    cursor: pointer;
    display: flex; align-items: center; gap: 10px;
    transition: all 0.15s;
    border-left: 3px solid transparent;
  }
  .screen-list-item:hover { background: var(--cream); }
  .screen-list-item.active { background: rgba(74,124,111,0.08); border-left-color: var(--sage); }
  .screen-num {
    font-family: 'DM Mono', monospace;
    font-size: 10px;
    color: var(--mist);
    flex-shrink: 0;
    width: 28px;
  }
  .screen-info { flex: 1; min-width: 0; }
  .screen-info .s-title { font-size: 12px; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .screen-info .s-type {
    font-size: 10px; color: var(--mist); font-family: 'DM Mono', monospace;
    margin-top: 1px;
  }
  .screen-status { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
  .screen-status.draft { background: var(--mist); }
  .screen-status.approved { background: var(--sage); }
  .screen-status.review { background: var(--gold); }

  .screen-editor {
    padding: 28px 32px;
    display: flex; flex-direction: column; gap: 20px;
    overflow-y: auto;
  }
  .screen-editor-header {
    display: flex; align-items: flex-start; justify-content: space-between;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--cream);
  }
  .screen-editor-header h3 {
    font-family: 'DM Serif Display', serif;
    font-size: 20px;
    color: var(--ink);
  }
  .screen-meta-tags { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
  .meta-tag {
    padding: 3px 10px;
    border-radius: 20px;
    font-family: 'DM Mono', monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .meta-tag.type { background: var(--cream); color: var(--slate); }
  .meta-tag.bloom { background: rgba(74,124,111,0.1); color: var(--sage); }
  .meta-tag.time { background: rgba(201,168,76,0.1); color: #8B6914; }

  .screen-field { display: flex; flex-direction: column; gap: 8px; }
  .screen-field-label {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: var(--mist);
    display: flex; align-items: center; justify-content: space-between;
  }
  .screen-field-label .hint { font-weight: 400; text-transform: none; letter-spacing: 0; font-size: 10px; color: var(--sage); }
  .screen-field textarea {
    padding: 14px;
    border: 1.5px solid var(--cream);
    border-radius: 10px;
    font-family: 'Instrument Sans', sans-serif;
    font-size: 13px;
    background: var(--paper);
    color: var(--ink);
    resize: none;
    line-height: 1.6;
    transition: border-color 0.2s;
    outline: none;
    min-height: 80px;
  }
  .screen-field textarea:focus { border-color: var(--sage); background: var(--white); }
  .dev-notes-field textarea {
    background: rgba(13,13,15,0.03);
    border-color: rgba(13,13,15,0.1);
    font-family: 'DM Mono', monospace;
    font-size: 12px;
  }
  .dev-notes-field textarea:focus { border-color: var(--ink); background: rgba(13,13,15,0.05); }

  /* ACTIONS BAR */
  .actions-bar {
    display: flex; align-items: center; gap: 12px;
    padding: 20px 48px;
    background: var(--white);
    border-top: 1px solid var(--cream);
    position: sticky;
    bottom: 0;
  }
  .btn {
    padding: 10px 22px;
    border-radius: 8px;
    font-family: 'Instrument Sans', sans-serif;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
    border: none;
    display: flex; align-items: center; gap: 8px;
  }
  .btn-primary {
    background: var(--ink);
    color: var(--paper);
  }
  .btn-primary:hover { background: var(--slate); }
  .btn-secondary {
    background: transparent;
    color: var(--ink);
    border: 1.5px solid var(--cream);
  }
  .btn-secondary:hover { border-color: var(--ink); }
  .btn-sage {
    background: var(--sage);
    color: white;
  }
  .btn-sage:hover { background: #3D6B5E; }
  .btn-export {
    background: transparent;
    color: var(--sage);
    border: 1.5px solid var(--sage);
    margin-left: auto;
  }
  .btn-export:hover { background: var(--sage); color: white; }

  /* PROGRESS BAR */
  .progress-container { padding: 0 48px 0; background: var(--white); padding-bottom: 24px; }
  .progress-steps {
    display: flex; align-items: center; gap: 0;
  }
  .progress-step {
    display: flex; align-items: center; gap: 0; flex: 1;
  }
  .prog-dot {
    width: 10px; height: 10px; border-radius: 50%;
    background: var(--cream);
    border: 2px solid var(--cream);
    flex-shrink: 0;
    transition: all 0.3s;
    position: relative;
    z-index: 1;
  }
  .prog-dot.done { background: var(--sage); border-color: var(--sage); }
  .prog-dot.active {
    background: var(--white);
    border-color: var(--sage);
    box-shadow: 0 0 0 4px rgba(74,124,111,0.15);
  }
  .prog-line {
    flex: 1; height: 2px; background: var(--cream);
  }
  .prog-line.done { background: var(--sage); }

  /* MOCKUP STAGE */
  .mockup-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 20px;
    margin-top: 8px;
  }
  .mockup-card {
    border: 1px solid var(--cream);
    border-radius: 12px;
    overflow: hidden;
    background: var(--white);
    cursor: pointer;
    transition: all 0.2s;
  }
  .mockup-card:hover { box-shadow: 0 8px 32px rgba(0,0,0,0.08); transform: translateY(-2px); }
  .mockup-preview {
    height: 180px;
    background: linear-gradient(135deg, var(--ink) 0%, var(--slate) 100%);
    display: flex; align-items: center; justify-content: center;
    position: relative;
    overflow: hidden;
  }
  .mockup-preview .mock-inner {
    width: 80%; background: rgba(255,255,255,0.05);
    border-radius: 6px; padding: 12px;
    border: 1px solid rgba(255,255,255,0.1);
  }
  .mock-header-bar { height: 6px; background: var(--sage); border-radius: 3px; width: 60%; margin-bottom: 8px; }
  .mock-line { height: 4px; background: rgba(255,255,255,0.15); border-radius: 2px; margin-bottom: 5px; }
  .mock-line.short { width: 45%; }
  .mock-line.medium { width: 70%; }
  .mock-line.long { width: 90%; }
  .mockup-card-body { padding: 14px 16px; }
  .mockup-card-title { font-size: 13px; font-weight: 600; color: var(--ink); margin-bottom: 4px; }
  .mockup-card-meta { font-family: 'DM Mono', monospace; font-size: 10px; color: var(--mist); }

  .branding-form {
    background: var(--white);
    border: 1px solid var(--cream);
    border-radius: 16px;
    padding: 28px;
    margin-bottom: 28px;
  }
  .branding-form h3 {
    font-family: 'DM Serif Display', serif;
    font-size: 20px;
    margin-bottom: 20px;
    display: flex; align-items: center; gap: 10px;
  }
  .color-swatches { display: flex; gap: 10px; margin-bottom: 20px; }
  .color-swatch {
    width: 40px; height: 40px; border-radius: 8px;
    border: 2px solid var(--cream);
    cursor: pointer;
    transition: transform 0.15s;
    position: relative;
  }
  .color-swatch:hover { transform: scale(1.1); }
  .color-swatch .swatch-label {
    position: absolute; bottom: -18px; left: 50%; transform: translateX(-50%);
    font-family: 'DM Mono', monospace; font-size: 8px; color: var(--mist);
    white-space: nowrap;
  }

  /* NOTIFICATION */
  .notification {
    position: fixed;
    bottom: 80px;
    right: 32px;
    background: var(--ink);
    color: var(--paper);
    padding: 14px 20px;
    border-radius: 10px;
    font-size: 13px;
    display: flex; align-items: center; gap: 10px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.2);
    animation: slideIn 0.3s ease;
    z-index: 1000;
    max-width: 320px;
  }
  .notification .notif-icon { font-size: 18px; }
  @keyframes slideIn {
    from { opacity: 0; transform: translateY(16px); }
    to { opacity: 1; transform: translateY(0); }
  }

  /* TABS */
  .tabs { display: flex; gap: 0; border-bottom: 1.5px solid var(--cream); margin-bottom: 24px; }
  .tab {
    padding: 10px 20px;
    font-size: 13px; font-weight: 500;
    cursor: pointer;
    color: var(--mist);
    border-bottom: 2px solid transparent;
    transition: all 0.2s;
    margin-bottom: -1.5px;
  }
  .tab:hover { color: var(--ink); }
  .tab.active { color: var(--sage); border-bottom-color: var(--sage); }

  /* ASSESSMENT TABLE */
  .assessment-table { width: 100%; border-collapse: collapse; }
  .assessment-table th {
    padding: 10px 14px;
    text-align: left;
    font-family: 'DM Mono', monospace;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: var(--mist);
    border-bottom: 1px solid var(--cream);
    background: var(--paper);
  }
  .assessment-table td {
    padding: 12px 14px;
    font-size: 13px;
    border-bottom: 1px solid var(--cream);
    vertical-align: top;
  }
  .assessment-table tr:last-child td { border-bottom: none; }
  .assessment-table tr:hover td { background: rgba(74,124,111,0.03); }
  .q-type-badge {
    padding: 2px 8px; border-radius: 4px;
    font-family: 'DM Mono', monospace; font-size: 9px;
    text-transform: uppercase; letter-spacing: 0.5px;
    background: var(--cream); color: var(--slate);
  }

  /* ANIMATED LOADING */
  .ai-loading {
    display: flex; align-items: center; gap: 10px;
    padding: 16px;
    background: rgba(74,124,111,0.06);
    border: 1px solid rgba(74,124,111,0.2);
    border-radius: 10px;
    font-size: 13px;
    color: var(--sage);
  }
  .dots { display: flex; gap: 4px; }
  .dot-anim {
    width: 6px; height: 6px; border-radius: 50%;
    background: var(--sage); animation: bounce 1.2s infinite;
  }
  .dot-anim:nth-child(2) { animation-delay: 0.2s; }
  .dot-anim:nth-child(3) { animation-delay: 0.4s; }
  @keyframes bounce {
    0%, 80%, 100% { transform: scale(0.8); opacity: 0.4; }
    40% { transform: scale(1.2); opacity: 1; }
  }

  /* Scrollbar */
  ::-webkit-scrollbar { width: 6px; height: 6px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: var(--cream); border-radius: 3px; }
  ::-webkit-scrollbar-thumb:hover { background: var(--mist); }
`;

// Sample Data
const sampleBrief = {
  topic: "GDPR Compliance & Data Handling for Retail Banking Staff",
  themes: ["Data Subject Rights", "Lawful Basis for Processing", "Breach Notification", "Data Minimisation", "Third-Party Sharing", "Consent Management"],
  complexity: "Intermediate",
  volume: "~45 mins seat time",
  structure: "Partially structured — Policy sections are detailed but practical scenarios are missing",
  gaps: [
    { type: "content", text: "No worked examples for Subject Access Requests" },
    { type: "sme", text: "SME input needed for breach escalation thresholds" },
    { type: "legal", text: "References to ICO guidance may be outdated (2021)" },
    { type: "content", text: "Missing definition of 'Special Category Data'" },
  ],
  tone: "Formal, regulatory, UK-centric",
};

const sampleObjectives = [
  { id: 1, text: "Identify the six lawful bases for processing personal data under UK GDPR", level: "remember", aiGen: true },
  { id: 2, text: "Explain the rights of data subjects and how to respond to requests within statutory timeframes", level: "understand", aiGen: true },
  { id: 3, text: "Apply the data minimisation principle when handling customer information in day-to-day banking operations", level: "apply", aiGen: true },
  { id: 4, text: "Analyse a scenario to determine whether a personal data breach has occurred and the appropriate escalation path", level: "analyse", aiGen: false },
  { id: 5, text: "Evaluate the suitability of consent as a lawful basis for specific retail banking use cases", level: "evaluate", aiGen: true },
];

const sampleModules = [
  {
    num: "01",
    title: "Introduction to UK GDPR",
    objectives: 2,
    duration: "15 mins",
    topics: [
      {
        title: "What is UK GDPR and Why It Matters",
        points: ["Post-Brexit divergence from EU GDPR", "Key regulatory bodies — ICO enforcement powers", "Consequences of non-compliance for individuals and the bank"],
        gap: null,
      },
      {
        title: "The Six Lawful Bases for Processing",
        points: ["Definitions and examples of each basis", "Choosing the right basis for retail banking scenarios", "Documentation and record-keeping requirements"],
        gap: "No practical bank-specific examples provided in source material",
      },
    ],
  },
  {
    num: "02",
    title: "Data Subject Rights in Practice",
    objectives: 2,
    duration: "18 mins",
    topics: [
      {
        title: "Subject Access Requests (SARs)",
        points: ["30-day response window and extensions", "How to verify identity before responding", "What to include and what can be redacted"],
        gap: "SME input needed: internal workflow for SAR handling not documented",
      },
      {
        title: "Right to Erasure & Portability",
        points: ["When erasure can and cannot be applied", "Portability in the context of banking products", "Interaction with retention obligations"],
        gap: null,
      },
    ],
  },
  {
    num: "03",
    title: "Breach Response & Reporting",
    objectives: 1,
    duration: "12 mins",
    topics: [
      {
        title: "Identifying a Personal Data Breach",
        points: ["Types of breaches — confidentiality, integrity, availability", "Examples in retail banking context", "The 72-hour notification rule"],
        gap: null,
      },
    ],
  },
];

const sampleScreens = [
  { id: "1.1", title: "Welcome & Course Overview", type: "Introduction", bloom: "–", time: "1 min", status: "approved" },
  { id: "1.2", title: "What is UK GDPR?", type: "Content", bloom: "Understand", time: "2 min", status: "approved" },
  { id: "1.3", title: "The Six Lawful Bases", type: "Content", bloom: "Remember", time: "3 min", status: "review" },
  { id: "1.4", title: "Spot the Lawful Basis", type: "Interaction", bloom: "Apply", time: "4 min", status: "draft" },
  { id: "1.5", title: "Module 1 Knowledge Check", type: "Assessment", bloom: "Remember", time: "3 min", status: "draft" },
  { id: "1.6", title: "Module 1 Summary", type: "Summary", bloom: "–", time: "1 min", status: "draft" },
  { id: "2.1", title: "Data Subject Rights Overview", type: "Content", bloom: "Understand", time: "2 min", status: "draft" },
  { id: "2.2", title: "Subject Access Request Scenario", type: "Interaction", bloom: "Apply", time: "5 min", status: "draft" },
];

const screenData = {
  "1.3": {
    ost: "The Six Lawful Bases for Processing Personal Data\n\nUnder UK GDPR, every time your organisation processes personal data, it must have a valid lawful basis. There are six to choose from — and choosing the right one matters.\n\n• Contract\n• Legal Obligation\n• Vital Interests\n• Public Task\n• Legitimate Interests\n• Consent",
    vo: "Welcome to one of the most fundamental concepts in UK GDPR — the six lawful bases for processing personal data.\n\nEvery time the bank handles a customer's personal information, there must be a lawful reason for doing so. Without one, the processing is unlawful, and that's where the ICO's enforcement powers come into play.\n\nLet's walk through each of the six bases together.",
    dev: "SCREEN TYPE: Content screen with animated reveal\nINTERACTION: Six tiles appear sequentially on click — each tile shows the basis name, then flips to reveal a one-sentence definition\nNAVIGATION: Next button locks until all six tiles have been revealed\nBRANCHING: None\nACCESSIBILITY: All flip tiles must be keyboard-navigable; include alt text describing tile content",
  },
};

const assessmentBlueprint = [
  { obj: "LO1 — Lawful Bases", qType: "MCQ", bloom: "Remember", q: "Which of the following is NOT one of the six lawful bases under UK GDPR?", pass: "80%" },
  { obj: "LO2 — Data Subject Rights", qType: "Scenario", bloom: "Apply", q: "A customer emails requesting all data held about them. Which steps should you take first?", pass: "80%" },
  { obj: "LO3 — Data Minimisation", qType: "Drag & Drop", bloom: "Apply", q: "Sort the following data fields into 'Necessary' and 'Excessive' for onboarding a new account", pass: "80%" },
  { obj: "LO4 — Breach Response", qType: "Scenario", bloom: "Analyse", q: "An unencrypted USB containing 500 customer records is reported lost. Identify breach type and next steps.", pass: "100%" },
  { obj: "LO5 — Consent", qType: "True/False", bloom: "Evaluate", q: "Consent is always the best lawful basis for sending marketing communications. True or False?", pass: "80%" },
];

// =========== COMPONENTS ===========

function AiLoading({ text = "AI is generating content..." }) {
  return (
    <div className="ai-loading">
      <div className="dots">
        <div className="dot-anim"></div>
        <div className="dot-anim"></div>
        <div className="dot-anim"></div>
      </div>
      <span>{text}</span>
    </div>
  );
}

function PreStage({ onNext }) {
  const [uploaded, setUploaded] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const [showBrief, setShowBrief] = useState(false);

  const handleUpload = () => {
    setUploaded(true);
    setAnalysing(true);
    setTimeout(() => { setAnalysing(false); setShowBrief(true); }, 2200);
  };

  return (
    <div>
      <div className="page-header">
        <div className="stage-tag">Pre-Stage</div>
        <h1>Content Ingestion<br /><em style={{fontStyle:"italic",color:COLORS.sage}}>& Analysis</em></h1>
        <p className="subtitle">Upload your raw source materials. The AI will analyse the corpus and generate a structured Content Brief before you begin the design process.</p>
      </div>
      <div className="page-body">
        {!uploaded ? (
          <div className="upload-zone" onClick={handleUpload}>
            <div className="upload-icon">⬆</div>
            <h3>Drop your content here</h3>
            <p>Upload one or more files — they'll be merged into a single content corpus</p>
            <div className="upload-types">
              {[".pdf", ".docx", ".pptx", ".txt"].map(t => <span key={t} className="type-pill">{t}</span>)}
            </div>
            <br />
            <button className="btn btn-sage" style={{margin:"0 auto",display:"inline-flex"}}>
              Browse Files
            </button>
          </div>
        ) : analysing ? (
          <div>
            <div className="upload-zone" style={{cursor:"default",borderColor:COLORS.sage,borderStyle:"solid"}}>
              <div className="upload-icon">📄</div>
              <h3 style={{color:COLORS.sage}}>3 files uploaded</h3>
              <p>GDPR_Policy_v3.pdf · Staff_Handbook_Extract.docx · Compliance_Slides.pptx</p>
              <div className="upload-types">
                <span className="type-pill">2.4 MB total</span>
                <span className="type-pill" style={{background:COLORS.sage,color:"white"}}>✓ Parsed</span>
              </div>
            </div>
            <div style={{marginTop:24}}>
              <AiLoading text="Analysing content corpus — extracting themes, assessing complexity, identifying gaps…" />
            </div>
          </div>
        ) : (
          <div>
            <div className="upload-zone" style={{cursor:"default",borderColor:COLORS.sage,borderStyle:"solid",padding:"20px 40px"}}>
              <p style={{color:COLORS.sage,fontWeight:600,fontSize:14}}>
                ✓ 3 files parsed · 14,200 words · Content Brief generated
              </p>
            </div>
            <div className="brief-panel">
              <div className="panel-header">
                <h2>📋 AI Content Brief <span className="ai-pill">AI Generated</span></h2>
                <button className="btn btn-secondary" style={{color:"rgba(255,255,255,0.7)",borderColor:"rgba(255,255,255,0.2)"}}>Edit Brief</button>
              </div>
              <div className="brief-grid">
                <div className="brief-item">
                  <span className="item-label">Topic Summary</span>
                  <span className="item-value">{sampleBrief.topic}</span>
                </div>
                <div className="brief-item">
                  <span className="item-label">Complexity & Volume</span>
                  <span className="item-value highlight">{sampleBrief.complexity} · {sampleBrief.volume}</span>
                </div>
                <div className="brief-item full-width">
                  <span className="item-label">Key Themes ({sampleBrief.themes.length})</span>
                  <div style={{display:"flex",flexWrap:"wrap",gap:6,marginTop:6}}>
                    {sampleBrief.themes.map(t => <span key={t} className="type-pill" style={{background:"rgba(107,168,148,0.15)",color:COLORS.sage2,fontFamily:"'DM Mono',monospace",fontSize:11}}>{t}</span>)}
                  </div>
                </div>
                <div className="brief-item">
                  <span className="item-label">Source Tone</span>
                  <span className="item-value">{sampleBrief.tone}</span>
                </div>
                <div className="brief-item">
                  <span className="item-label">Structural Assessment</span>
                  <span className="item-value">{sampleBrief.structure}</span>
                </div>
                <div className="brief-item full-width">
                  <span className="item-label">Content & SME Gaps ({sampleBrief.gaps.length})</span>
                  <ul className="gap-list" style={{marginTop:8}}>
                    {sampleBrief.gaps.map((g, i) => (
                      <li key={i} className={g.type}>{g.text}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      {showBrief && (
        <div className="actions-bar">
          <button className="btn btn-secondary">↩ Re-upload</button>
          <button className="btn btn-primary" onClick={onNext}>Accept Brief → Begin Parameters ⚙</button>
          <button className="btn btn-export">Export Brief PDF</button>
        </div>
      )}
    </div>
  );
}

function MultiChip({ options, value, onChange }) {
  const toggle = (opt) => {
    if (value.includes(opt)) onChange(value.filter(v => v !== opt));
    else onChange([...value, opt]);
  };
  return (
    <div className="multi-select-grid">
      {options.map(opt => (
        <span key={opt} className={`multi-chip ${value.includes(opt) ? "selected" : ""}`} onClick={() => toggle(opt)}>{opt}</span>
      ))}
    </div>
  );
}

function AiField({ label, value, onChange, placeholder, textarea, aiLabel }) {
  const [loading, setLoading] = useState(false);
  const [aiGenerated, setAiGenerated] = useState(false);

  const handleSuggest = () => {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setAiGenerated(true);
      if (onChange) onChange(aiLabel || placeholder || "AI-generated suggestion");
    }, 1400);
  };

  return (
    <div className="field-group">
      <label className="field-label">{label}</label>
      <div className="field-with-ai">
        {textarea ? (
          <textarea className="field-input" value={value} onChange={e => { setAiGenerated(false); onChange(e.target.value); }} placeholder={placeholder} rows={3} style={{resize:"vertical"}} />
        ) : (
          <input className="field-input" value={value} onChange={e => { setAiGenerated(false); onChange(e.target.value); }} placeholder={placeholder} />
        )}
        <button className={`ai-suggest-btn ${loading ? "loading" : ""}`} onClick={handleSuggest} disabled={loading}>
          {loading ? <span className="spin">⟳</span> : "✦"} AI Suggest
        </button>
      </div>
      {aiGenerated && <div className="field-ai-tag">AI Generated — review before proceeding</div>}
    </div>
  );
}

function Stage1({ onNext }) {
  const [treatment, setTreatment] = useState(["Scenario-Based Learning", "Branching Scenarios"]);
  const [methods, setMethods] = useState(["Gagné's Nine Events", "Action Mapping"]);
  const [objectives, setObjectives] = useState(sampleObjectives);
  const [trainingFn, setTrainingFn] = useState("Compliance & Regulatory Training");
  const [audience, setAudience] = useState("Retail banking frontline staff — branch advisors, customer service agents, and tellers. Intermediate prior knowledge, low-to-moderate tech literacy.");
  const [duration, setDuration] = useState("45");

  return (
    <div>
      <div className="page-header">
        <div className="stage-tag">Stage 1</div>
        <h1>Project <em style={{fontStyle:"italic",color:COLORS.sage}}>Parameters</em></h1>
        <p className="subtitle">Define the 12 core design parameters. Every field includes AI Suggest — use it to generate recommendations based on your uploaded content brief.</p>
      </div>
      <div className="page-body">
        <div className="form-sections">

          {/* Section 1 */}
          <div className="form-section">
            <div className="form-section-header">
              <div className="section-number">01</div>
              <div>
                <div className="section-title">Target Audience</div>
                <div className="section-subtitle">Who is this learning designed for?</div>
              </div>
            </div>
            <div className="form-section-body">
              <AiField label="Audience Description" value={audience} onChange={setAudience} textarea aiLabel="Retail banking frontline staff — branch advisors, customer service agents, and tellers. Intermediate prior knowledge, low-to-moderate tech literacy." placeholder="Describe the learner profile — role, seniority, prior knowledge…" />
              <div className="fields-row">
                <div className="field-group">
                  <label className="field-label">Seniority Level</label>
                  <select className="field-input">
                    <option>Frontline / Individual Contributor</option>
                    <option>Team Leader / Supervisor</option>
                    <option>Middle Management</option>
                    <option>Senior Leadership</option>
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label">Tech Literacy</label>
                  <select className="field-input">
                    <option>Basic</option>
                    <option>Low-to-Moderate</option>
                    <option>Moderate</option>
                    <option>High</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2 */}
          <div className="form-section">
            <div className="form-section-header">
              <div className="section-number">02</div>
              <div>
                <div className="section-title">Training Function</div>
                <div className="section-subtitle">What category of training is this?</div>
              </div>
            </div>
            <div className="form-section-body">
              <div className="field-group">
                <label className="field-label">Training Function <span className="ai-pill" style={{fontSize:9,padding:"2px 8px",background:COLORS.sage,color:"white",borderRadius:20,marginLeft:8}}>AI: Compliance & Regulatory</span></label>
                <select className="field-input" value={trainingFn} onChange={e => setTrainingFn(e.target.value)}>
                  {["Compliance & Regulatory Training","Sales Training","Induction & Onboarding","Leadership & Management Development","Product Knowledge","Technical / Systems Training","Soft Skills","Customer Service","Health & Safety","DEI Training"].map(o => <option key={o}>{o}</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* Section 3 & 4 */}
          <div className="form-section">
            <div className="form-section-header">
              <div className="section-number">03 – 04</div>
              <div>
                <div className="section-title">Client Information & Nature of Business</div>
                <div className="section-subtitle">Enter a website URL for automatic company profile extraction</div>
              </div>
            </div>
            <div className="form-section-body">
              <div className="fields-row">
                <div className="field-group">
                  <label className="field-label">Client Name</label>
                  <input className="field-input" defaultValue="NatWest Group plc" />
                </div>
                <div className="field-group">
                  <label className="field-label">Industry Sector</label>
                  <input className="field-input" defaultValue="Retail & Commercial Banking" />
                </div>
              </div>
              <div className="field-group">
                <label className="field-label">Website URL</label>
                <div className="field-with-ai">
                  <input className="field-input" defaultValue="https://www.natwest.com" />
                  <button className="ai-suggest-btn">🌐 Fetch & Populate</button>
                </div>
              </div>
              <AiField label="Nature of Business" textarea aiLabel="NatWest Group is a major UK retail and commercial bank serving over 19 million customers. Operating in a heavily regulated environment (FCA/PRA oversight), the organisation must ensure all staff are trained to current UK GDPR and FCA data standards. Culture is formal and risk-conscious." placeholder="Describe the organisation, market, culture, and regulatory environment…" value="" onChange={() => {}} />
            </div>
          </div>

          {/* Section 5 */}
          <div className="form-section">
            <div className="form-section-header">
              <div className="section-number">05</div>
              <div>
                <div className="section-title">Learning Objectives</div>
                <div className="section-subtitle">Define what learners will be able to do — mapped to Bloom's Taxonomy</div>
              </div>
            </div>
            <div className="form-section-body">
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
                <div className="field-ai-tag" style={{fontSize:12,color:COLORS.sage}}>5 objectives generated from content brief</div>
                <button className="btn btn-secondary" style={{padding:"6px 14px",fontSize:12}}>✦ Regenerate All</button>
              </div>
              <div className="objectives-list">
                {objectives.map(obj => (
                  <div key={obj.id} className={`objective-item ${obj.aiGen ? "ai-gen" : ""}`}>
                    <span className={`obj-bloom ${obj.level}`}>{obj.level}</span>
                    <span className="obj-text">{obj.text}</span>
                    <div className="obj-actions">
                      <button className="obj-action-btn">✎</button>
                      <button className="obj-action-btn delete" onClick={() => setObjectives(objectives.filter(o => o.id !== obj.id))}>✕</button>
                    </div>
                  </div>
                ))}
              </div>
              <button className="btn btn-secondary" style={{marginTop:8,fontSize:12}}>+ Add Objective</button>
            </div>
          </div>

          {/* Section 7 */}
          <div className="form-section">
            <div className="form-section-header">
              <div className="section-number">07</div>
              <div>
                <div className="section-title">Preferred Instructional Treatment</div>
                <div className="section-subtitle">Select one or more approaches — AI recommends based on audience + objectives</div>
              </div>
            </div>
            <div className="form-section-body">
              <div style={{marginBottom:12,padding:"10px 14px",background:"rgba(74,124,111,0.07)",borderRadius:8,fontSize:12,color:COLORS.sage,border:`1px solid rgba(74,124,111,0.2)`}}>
                ✦ <strong>AI Recommendation:</strong> Scenario-Based Learning + Branching Scenarios — Apply-level objectives and regulatory context map well to practice-based approaches where consequences of wrong decisions are made tangible.
              </div>
              <MultiChip
                options={["Scenario-Based Learning","Branching Scenarios","Gamified Learning","Microlearning","Storytelling / Narrative Arc","Case Studies","Guided Discovery","Talking Head Video","Animated Explainer","Podcast/Audio-First","Simulations"]}
                value={treatment}
                onChange={setTreatment}
              />
            </div>
          </div>

          {/* Section 8 */}
          <div className="form-section">
            <div className="form-section-header">
              <div className="section-number">08</div>
              <div>
                <div className="section-title">Instructional Methodologies</div>
                <div className="section-subtitle">The strategic framework underpinning the course design</div>
              </div>
            </div>
            <div className="form-section-body">
              <MultiChip
                options={["Bloom's Taxonomy","Gagné's Nine Events","ADDIE","SAM","Merrill's Principles","Kirkpatrick Model","Action Mapping","Spaced Repetition","Constructivism","4MAT"]}
                value={methods}
                onChange={setMethods}
              />
            </div>
          </div>

          {/* Section 9 */}
          <div className="form-section">
            <div className="form-section-header">
              <div className="section-number">09</div>
              <div>
                <div className="section-title">Duration / Seat Time</div>
                <div className="section-subtitle">AI estimates 45 minutes based on content volume and treatment</div>
              </div>
            </div>
            <div className="form-section-body">
              <div className="fields-row">
                <div className="field-group">
                  <label className="field-label">Total Seat Time (minutes)</label>
                  <input className="field-input" value={duration} onChange={e => setDuration(e.target.value)} type="number" />
                </div>
                <div className="field-group">
                  <label className="field-label">Module Structure</label>
                  <select className="field-input"><option>3 modules (15 + 18 + 12 mins)</option><option>Single module (45 mins)</option><option>Custom split</option></select>
                </div>
              </div>
            </div>
          </div>

          {/* Section 11-12 */}
          <div className="form-section">
            <div className="form-section-header">
              <div className="section-number">11 – 12</div>
              <div>
                <div className="section-title">Language & Region</div>
              </div>
            </div>
            <div className="form-section-body">
              <div className="fields-row">
                <div className="field-group">
                  <label className="field-label">Primary Language</label>
                  <select className="field-input"><option>English (UK)</option><option>English (US)</option><option>French</option><option>German</option><option>Arabic</option></select>
                </div>
                <div className="field-group">
                  <label className="field-label">Deployment Region</label>
                  <select className="field-input"><option>United Kingdom</option><option>United States</option><option>European Union</option><option>UAE</option></select>
                </div>
              </div>
              <div style={{padding:"10px 14px",background:"rgba(201,168,76,0.08)",borderRadius:8,fontSize:12,color:"#8B6914",border:`1px solid rgba(201,168,76,0.25)`,marginTop:4}}>
                ⚑ <strong>Region Flag:</strong> UK deployment triggers WCAG 2.1 accessibility requirements and ICO compliance language standards. All storyboard dev notes will include accessibility annotations.
              </div>
            </div>
          </div>

        </div>
      </div>
      <div className="actions-bar">
        <button className="btn btn-secondary">↩ Back</button>
        <button className="btn btn-primary" onClick={onNext}>Generate IDD & Content Outline →</button>
        <button className="btn btn-export">Export Parameters PDF</button>
      </div>
    </div>
  );
}

function Stage2({ onNext }) {
  const [activeTab, setActiveTab] = useState("outline");
  const [expandedModules, setExpandedModules] = useState(["01", "02"]);

  const toggleModule = (num) => {
    setExpandedModules(prev => prev.includes(num) ? prev.filter(n => n !== num) : [...prev, num]);
  };

  return (
    <div>
      <div className="page-header">
        <div className="stage-tag">Stage 2</div>
        <h1>Content Outline<br /><em style={{fontStyle:"italic",color:COLORS.sage}}>& IDD</em></h1>
        <p className="subtitle">AI has generated your Instructional Design Document and full content outline. Review, annotate, and approve before storyboarding begins.</p>
      </div>
      <div className="page-body">
        <div className="tabs">
          {["outline","idd","assessment","gaps"].map(t => (
            <div key={t} className={`tab ${activeTab === t ? "active" : ""}`} onClick={() => setActiveTab(t)}>
              {t === "outline" && "📐 Content Outline"}
              {t === "idd" && "📄 IDD"}
              {t === "assessment" && "✅ Assessment Blueprint"}
              {t === "gaps" && "⚠ Gap Report (4)"}
            </div>
          ))}
        </div>

        {activeTab === "outline" && (
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
              <div>
                <div style={{fontSize:13,fontWeight:600}}>UK GDPR Compliance for Retail Banking</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:COLORS.mist,marginTop:3}}>3 Modules · 45 min total · eLearning SCORM 1.2</div>
              </div>
              <span className="ai-pill">AI Generated</span>
            </div>
            <div className="outline-tree">
              {sampleModules.map(mod => (
                <div key={mod.num} className="outline-module">
                  <div className="module-header" onClick={() => toggleModule(mod.num)}>
                    <div className="module-num">M{mod.num}</div>
                    <div className="module-title">{mod.title}</div>
                    <div className="module-meta">
                      <span>🎯 {mod.objectives} objectives</span>
                      <span>⏱ {mod.duration}</span>
                      <span style={{marginLeft:8,fontSize:16}}>{expandedModules.includes(mod.num) ? "▾" : "▸"}</span>
                    </div>
                  </div>
                  {expandedModules.includes(mod.num) && (
                    <div className="module-body">
                      {mod.topics.map((t, i) => (
                        <div key={i} className="topic-item">
                          <div className="topic-title">{t.title}</div>
                          <ul className="topic-points">
                            {t.points.map((p, j) => <li key={j}>{p}</li>)}
                          </ul>
                          {t.gap && <div className="gap-flag">{t.gap}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "idd" && (
          <div style={{background:COLORS.white,border:`1px solid ${COLORS.cream}`,borderRadius:16,padding:32}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:24}}>
              <div>
                <h2 style={{fontFamily:"'DM Serif Display',serif",fontSize:24,marginBottom:6}}>Instructional Design Document</h2>
                <p style={{fontSize:13,color:COLORS.mist}}>UK GDPR Compliance — NatWest Group · v1.0 · AI Generated Draft</p>
              </div>
              <button className="btn btn-export">↓ Export .docx</button>
            </div>
            {[
              { title: "1. Project Overview", content: "Client: NatWest Group plc | Training Function: Compliance & Regulatory | Audience: Frontline retail banking staff | Output: SCORM 1.2 eLearning | Platform: Cornerstone LMS | Duration: 45 minutes across 3 modules" },
              { title: "2. Learning Architecture", content: "Primary methodology: Gagné's Nine Events of Instruction. Each module opens with Gaining Attention (a regulatory breach scenario), followed by Informing Learners of Objectives, then progresses through content delivery using scenario-based interactions, before closing with assessment and feedback phases mapped to spaced retrieval principles." },
              { title: "3. Instructional Treatment", content: "Scenario-Based Learning and Branching Scenarios are the primary treatment. Learners encounter realistic workplace situations (e.g., handling a SAR from an angry customer; discovering a potential breach) and must make decisions that reveal consequences — both compliant and non-compliant pathways are illustrated." },
              { title: "4. Accessibility & Localisation", content: "WCAG 2.1 Level AA required for UK deployment. All interactions must be keyboard-navigable. Alt text on all images and animations. Captions on all audio. UK English spelling and regulatory terminology (ICO, not DPA authority). Reading level target: Grade 9 (suitable for adult learners across education levels)." },
            ].map(section => (
              <div key={section.title} style={{marginBottom:20,paddingBottom:20,borderBottom:`1px solid ${COLORS.cream}`}}>
                <h3 style={{fontSize:15,fontWeight:600,marginBottom:8,color:COLORS.slate}}>{section.title}</h3>
                <p style={{fontSize:13,color:COLORS.slate,lineHeight:1.7}}>{section.content}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === "assessment" && (
          <div style={{background:COLORS.white,border:`1px solid ${COLORS.cream}`,borderRadius:16,overflow:"hidden"}}>
            <div style={{padding:"16px 20px",borderBottom:`1px solid ${COLORS.cream}`,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontSize:14,fontWeight:600}}>Assessment Blueprint</div>
                <div style={{fontSize:11,fontFamily:"'DM Mono',monospace",color:COLORS.mist,marginTop:2}}>5 questions · Mapped to 5 learning objectives · Pass mark: 80% (100% LO4)</div>
              </div>
              <span className="ai-pill">AI Generated</span>
            </div>
            <table className="assessment-table">
              <thead>
                <tr>
                  <th>Objective</th>
                  <th>Question</th>
                  <th>Type</th>
                  <th>Bloom's</th>
                  <th>Pass</th>
                </tr>
              </thead>
              <tbody>
                {assessmentBlueprint.map((row, i) => (
                  <tr key={i}>
                    <td style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:COLORS.sage}}>{row.obj}</td>
                    <td style={{maxWidth:280,color:COLORS.slate}}>{row.q}</td>
                    <td><span className="q-type-badge">{row.qType}</span></td>
                    <td><span className={`obj-bloom ${row.bloom.toLowerCase()}`}>{row.bloom}</span></td>
                    <td style={{fontWeight:600,color:row.pass === "100%" ? COLORS.rust : COLORS.sage}}>{row.pass}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "gaps" && (
          <div style={{display:"flex",flexDirection:"column",gap:12}}>
            {[
              { type: "SME Gap", priority: "High", section: "M01 — Lawful Bases", q: "Can you provide 2–3 bank-specific examples for each of the six lawful bases? Particularly for Legitimate Interests and Vital Interests in a retail context." },
              { type: "Content Gap", priority: "High", section: "M02 — SARs", q: "The source material references the internal SAR process but does not document the step-by-step workflow. A process flowchart or documented procedure is required before storyboarding Screen 2.2." },
              { type: "Legal Review", priority: "Medium", section: "M01 — ICO References", q: "Sections referencing ICO guidance cite 2021 materials. Please confirm these remain current or supply updated guidance links." },
              { type: "Content Gap", priority: "Low", section: "M01 — Definitions", q: "\"Special Category Data\" is referenced twice but never defined. A brief definition and 3 examples are needed." },
            ].map((gap, i) => (
              <div key={i} style={{background:COLORS.white,border:`1px solid ${COLORS.cream}`,borderRadius:12,padding:20,display:"flex",gap:16}}>
                <div style={{flexShrink:0}}>
                  <span style={{padding:"3px 10px",borderRadius:20,fontSize:10,fontFamily:"'DM Mono',monospace",textTransform:"uppercase",letterSpacing:0.5,
                    background: gap.type === "SME Gap" ? "#EBF5FB" : gap.type === "Legal Review" ? "#FDEDEC" : "#FEF9E7",
                    color: gap.type === "SME Gap" ? "#1A5276" : gap.type === "Legal Review" ? "#922B21" : "#784212"
                  }}>{gap.type}</span>
                  <div style={{marginTop:8,fontSize:10,fontFamily:"'DM Mono',monospace",color: gap.priority === "High" ? COLORS.rust : gap.priority === "Medium" ? "#8B6914" : COLORS.mist}}>
                    {gap.priority} Priority
                  </div>
                </div>
                <div style={{flex:1}}>
                  <div style={{fontSize:11,fontFamily:"'DM Mono',monospace",color:COLORS.mist,marginBottom:6}}>{gap.section}</div>
                  <div style={{fontSize:13,color:COLORS.slate,lineHeight:1.6}}>{gap.q}</div>
                </div>
                <div style={{flexShrink:0,display:"flex",flexDirection:"column",gap:6}}>
                  <button className="btn btn-secondary" style={{padding:"4px 12px",fontSize:11}}>Assign SME</button>
                  <button className="btn btn-secondary" style={{padding:"4px 12px",fontSize:11}}>Resolve</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="actions-bar">
        <button className="btn btn-secondary">↩ Back</button>
        <button className="btn btn-primary" onClick={onNext}>Proceed to Storyboard →</button>
        <button className="btn btn-export">↓ Export IDD .docx</button>
      </div>
    </div>
  );
}

function Stage3({ onNext }) {
  const [activeScreen, setActiveScreen] = useState("1.3");
  const [ost, setOst] = useState(screenData["1.3"].ost);
  const [vo, setVo] = useState(screenData["1.3"].vo);
  const [dev, setDev] = useState(screenData["1.3"].dev);

  const active = sampleScreens.find(s => s.id === activeScreen) || sampleScreens[0];

  return (
    <div>
      <div className="page-header">
        <div className="stage-tag">Stage 3</div>
        <h1>Detailed <em style={{fontStyle:"italic",color:COLORS.sage}}>Storyboard</em></h1>
        <p className="subtitle">Screen-by-screen storyboard with On-Screen Text, Voice-Over Script, Developer Notes, and Visual Design guidance — ready for handoff.</p>
      </div>
      <div className="page-body">
        <div className="storyboard-layout">
          <div className="screen-list">
            <div className="screen-list-header">Module 1 · 6 screens</div>
            {sampleScreens.slice(0, 6).map(s => (
              <div key={s.id} className={`screen-list-item ${activeScreen === s.id ? "active" : ""}`} onClick={() => setActiveScreen(s.id)}>
                <div className="screen-num">{s.id}</div>
                <div className="screen-info">
                  <div className="s-title">{s.title}</div>
                  <div className="s-type">{s.type} · {s.bloom !== "–" ? s.bloom : s.time}</div>
                </div>
                <div className={`screen-status ${s.status}`}></div>
              </div>
            ))}
            <div className="screen-list-header" style={{marginTop:16}}>Module 2 · 2 screens</div>
            {sampleScreens.slice(6).map(s => (
              <div key={s.id} className={`screen-list-item ${activeScreen === s.id ? "active" : ""}`} onClick={() => setActiveScreen(s.id)}>
                <div className="screen-num">{s.id}</div>
                <div className="screen-info">
                  <div className="s-title">{s.title}</div>
                  <div className="s-type">{s.type} · {s.bloom !== "–" ? s.bloom : s.time}</div>
                </div>
                <div className={`screen-status ${s.status}`}></div>
              </div>
            ))}
          </div>

          <div className="screen-editor">
            <div className="screen-editor-header">
              <div>
                <h3>{active.title}</h3>
                <div className="screen-meta-tags">
                  <span className="meta-tag type">{active.type}</span>
                  {active.bloom !== "–" && <span className="meta-tag bloom">Bloom's: {active.bloom}</span>}
                  <span className="meta-tag time">⏱ {active.time}</span>
                </div>
              </div>
              <div style={{display:"flex",gap:8}}>
                <select style={{padding:"6px 12px",borderRadius:6,border:`1.5px solid ${COLORS.cream}`,fontSize:12,fontFamily:"'DM Mono',monospace",cursor:"pointer",background:COLORS.paper}}>
                  <option>Draft</option>
                  <option>In Review</option>
                  <option>Approved</option>
                </select>
                <button className="btn btn-secondary" style={{padding:"6px 12px",fontSize:12}}>+ Comment</button>
              </div>
            </div>

            {activeScreen === "1.3" && (
              <>
                <div className="screen-field">
                  <div className="screen-field-label">
                    On-Screen Text (OST)
                    <span className="hint">✦ AI Generated · UK English · WCAG AA</span>
                  </div>
                  <textarea value={ost} onChange={e => setOst(e.target.value)} rows={8} />
                </div>
                <div className="screen-field">
                  <div className="screen-field-label">
                    Voice-Over Script
                    <span className="hint">~{Math.round(vo.split(" ").length / 130 * 60)}s at 130wpm</span>
                  </div>
                  <textarea value={vo} onChange={e => setVo(e.target.value)} rows={6} />
                </div>
                <div className="screen-field dev-notes-field">
                  <div className="screen-field-label">
                    Developer Notes
                    <span className="hint">Technical instructions for authoring tool</span>
                  </div>
                  <textarea value={dev} onChange={e => setDev(e.target.value)} rows={6} />
                </div>
                <div className="screen-field">
                  <div className="screen-field-label">
                    Visual Design Notes
                  </div>
                  <textarea defaultValue={"LAYOUT: Two-column grid — left column text content, right column 6-tile interactive grid\nTILES: Each tile shows basis name front face; flip on click to reveal definition in brand sage green\nCHARACTERS: None on this screen\nIMAGERY: Clean iconographic style — 1 simple icon per lawful basis (e.g., handshake for Contract, scales for Legal Obligation)\nCOLOUR MOOD: Corporate, authoritative — dark backgrounds with sage accent on revealed tiles"} rows={5} />
                </div>
              </>
            )}
            {activeScreen !== "1.3" && (
              <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:40,textAlign:"center"}}>
                <div>
                  <div style={{fontSize:40,marginBottom:16}}>🤖</div>
                  <h3 style={{fontFamily:"'DM Serif Display',serif",fontSize:20,marginBottom:8}}>Generate this screen</h3>
                  <p style={{fontSize:13,color:COLORS.mist,marginBottom:20,maxWidth:280}}>AI will write the OST, VO script, and developer notes based on the content outline and IDD.</p>
                  <button className="btn btn-sage">✦ Generate Screen Content</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="actions-bar">
        <button className="btn btn-secondary">↩ Back</button>
        <button className="btn btn-primary" onClick={onNext}>Proceed to Visual Mockups →</button>
        <button className="btn btn-export">↓ Export Storyboard .docx</button>
      </div>
    </div>
  );
}

function Stage4() {
  const mockups = [
    { id: 1, title: "Course Title Screen", type: "Welcome", color: "#1A2B3C" },
    { id: 2, title: "Content Screen — Lawful Bases", type: "Content", color: "#2C4A3E" },
    { id: 3, title: "Flip Tile Interaction", type: "Interaction", color: "#1A2B3C" },
    { id: 4, title: "SAR Scenario — Branching", type: "Scenario", color: "#3D2818" },
    { id: 5, title: "Knowledge Check", type: "Assessment", color: "#1A2B3C" },
    { id: 6, title: "Feedback Screen — Correct", type: "Feedback", color: "#1A3028" },
  ];

  return (
    <div>
      <div className="page-header">
        <div className="stage-tag">Stage 4</div>
        <h1>Visual <em style={{fontStyle:"italic",color:COLORS.sage}}>Mockups</em></h1>
        <p className="subtitle">High-fidelity concept screens generated from your storyboard and brand guidelines — ready for developer handoff.</p>
      </div>
      <div className="page-body">
        <div className="branding-form">
          <h3>🎨 Brand Configuration <span className="ai-pill">Auto-populated from natwest.com</span></h3>
          <div style={{display:"flex",gap:20,flexWrap:"wrap",marginBottom:16}}>
            {[
              {label:"Primary",color:"#3C1053"},
              {label:"Secondary",color:"#44A5B8"},
              {label:"Accent",color:"#F5A623"},
              {label:"Background",color:"#F7F5F0"},
            ].map(s => (
              <div key={s.label} style={{textAlign:"center"}}>
                <div style={{width:44,height:44,borderRadius:8,background:s.color,border:`2px solid ${COLORS.cream}`,marginBottom:20,cursor:"pointer",position:"relative"}}>
                  <div style={{position:"absolute",bottom:-20,left:"50%",transform:"translateX(-50%)",fontSize:9,fontFamily:"'DM Mono',monospace",color:COLORS.mist,whiteSpace:"nowrap"}}>{s.label}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="fields-row" style={{marginTop:8}}>
            <div className="field-group">
              <label className="field-label">Primary Font</label>
              <select className="field-input"><option>Roslindale (NatWest brand)</option><option>Montserrat</option><option>Helvetica Neue</option></select>
            </div>
            <div className="field-group">
              <label className="field-label">Design Philosophy</label>
              <select className="field-input"><option>Corporate & Professional</option><option>Minimal & Clean</option><option>Bold & Energetic</option></select>
            </div>
          </div>
        </div>

        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <div style={{fontSize:14,fontWeight:600}}>Generated Mockups <span style={{fontSize:12,fontWeight:400,color:COLORS.mist,marginLeft:8}}>6 screens · PNG exports ready</span></div>
          <button className="btn btn-sage">✦ Regenerate All Mockups</button>
        </div>
        <div className="mockup-grid">
          {mockups.map(m => (
            <div key={m.id} className="mockup-card">
              <div className="mockup-preview" style={{background:`linear-gradient(135deg, ${m.color} 0%, ${m.color}CC 100%)`}}>
                <div className="mock-inner">
                  <div className="mock-header-bar"></div>
                  <div className="mock-line long"></div>
                  <div className="mock-line medium"></div>
                  <div className="mock-line short"></div>
                  {m.type === "Interaction" && (
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:4,marginTop:8}}>
                      {[...Array(6)].map((_,i) => <div key={i} style={{height:16,background:"rgba(107,168,148,0.4)",borderRadius:3}}></div>)}
                    </div>
                  )}
                  {m.type === "Assessment" && (
                    <div style={{marginTop:8,display:"flex",flexDirection:"column",gap:4}}>
                      {[...Array(4)].map((_,i) => <div key={i} style={{height:8,background:"rgba(255,255,255,0.1)",borderRadius:2,display:"flex",alignItems:"center",paddingLeft:4}}><div style={{width:5,height:5,borderRadius:"50%",background:"rgba(255,255,255,0.3)"}}></div></div>)}
                    </div>
                  )}
                </div>
              </div>
              <div className="mockup-card-body">
                <div className="mockup-card-title">{m.title}</div>
                <div className="mockup-card-meta">{m.type} · Click to view dev handoff notes</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="actions-bar">
        <button className="btn btn-secondary">↩ Back</button>
        <button className="btn btn-sage">✓ Mark Project Complete</button>
        <button className="btn btn-export">↓ Export All Mockups (PNG + Handoff PDF)</button>
      </div>
    </div>
  );
}

// =========== MAIN APP ===========
export default function App() {
  const [activeStage, setActiveStage] = useState(0);
  const [completedStages, setCompletedStages] = useState([]);
  const [notification, setNotification] = useState(null);

  const showNotification = (msg) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  const goToStage = (idx) => {
    if (idx <= activeStage || completedStages.includes(idx)) setActiveStage(idx);
  };

  const nextStage = () => {
    const messages = ["Content Brief accepted — parameters form is ready.", "Parameters saved — generating IDD and outline.", "IDD approved — storyboard is ready.", "Storyboard approved — generating mockups."];
    showNotification(`✓ ${messages[activeStage] || "Stage complete."}`);
    setCompletedStages(prev => [...new Set([...prev, activeStage])]);
    setActiveStage(prev => Math.min(prev + 1, STAGES.length - 1));
  };

  return (
    <>
      <style>{css}</style>
      <div className="platform-root">
        <div className="topbar">
          <div className="topbar-brand">
            <div className="dot"></div>
            LEARN<span className="accent">FORGE</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"rgba(255,255,255,0.3)",fontStyle:"normal",marginLeft:4}}>ID Automation Platform</span>
          </div>
          <div className="topbar-meta">
            <span>UK GDPR Compliance — NatWest Group</span>
            <span className="badge">Active Project</span>
          </div>
        </div>

        <div className="sidebar">
          <div className="sidebar-section-label">Workflow Stages</div>
          {STAGES.map((stage, idx) => (
            <div
              key={stage.id}
              className={`stage-nav-item ${activeStage === idx ? "active" : ""} ${completedStages.includes(idx) ? "completed" : ""} ${idx > activeStage && !completedStages.includes(idx) ? "locked" : ""}`}
              onClick={() => goToStage(idx)}
            >
              <div className="stage-icon-wrap">{completedStages.includes(idx) ? "✓" : stage.icon}</div>
              <div className="stage-nav-text">
                <span className="stage-label">{stage.label}</span>
                <span className="stage-desc">{stage.desc}</span>
              </div>
              {completedStages.includes(idx) && <span className="check-mark">✓</span>}
            </div>
          ))}

          <div className="sidebar-divider"></div>

          <div style={{padding:"0 24px",flex:1}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,textTransform:"uppercase",letterSpacing:"2px",color:COLORS.mist,marginBottom:12,opacity:0.6}}>Progress</div>
            <div className="progress-steps">
              {STAGES.map((_, i) => (
                <div key={i} className="progress-step">
                  <div className={`prog-dot ${completedStages.includes(i) ? "done" : ""} ${activeStage === i ? "active" : ""}`}></div>
                  {i < STAGES.length - 1 && <div className={`prog-line ${completedStages.includes(i) ? "done" : ""}`}></div>}
                </div>
              ))}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:COLORS.mist,marginTop:12}}>
              {completedStages.length} of {STAGES.length} stages complete
            </div>
          </div>

          <div className="sidebar-project-info">
            <div className="project-chip">
              <span className="proj-label">Current Project</span>
              <div className="proj-name">UK GDPR Compliance</div>
              <div className="proj-stage">{STAGES[activeStage].label} — {STAGES[activeStage].desc}</div>
            </div>
          </div>
        </div>

        <div className="main-content">
          {activeStage === 0 && <PreStage onNext={nextStage} />}
          {activeStage === 1 && <Stage1 onNext={nextStage} />}
          {activeStage === 2 && <Stage2 onNext={nextStage} />}
          {activeStage === 3 && <Stage3 onNext={nextStage} />}
          {activeStage === 4 && <Stage4 />}
        </div>
      </div>

      {notification && (
        <div className="notification">
          <span className="notif-icon">✓</span>
          <span>{notification}</span>
        </div>
      )}
    </>
  );
}
