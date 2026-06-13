#!/usr/bin/env node
// noslop - lint prose (bug bounty reports, writeups, posts) for the tells that
// make a human reader assume a language model wrote it. Zero deps.
//
// Exit 0 if clean, 1 if any tells found (so it can gate CI), 2 on usage error.
// Heuristics, not magic. It flags; you judge.

import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('-'));
const QUIET = args.includes('--quiet') || args.includes('-q');

if (files.length === 0) {
  console.error('usage: noslop <file.md> [more.md ...] [--quiet]');
  console.error('lints prose for tells that read as AI-generated. exit 1 if any are found.');
  process.exit(2);
}

const lineOf = (text, idx) => text.slice(0, idx).split('\n').length;

// Each check takes (text, lines) and returns findings:
//   { line, label, detail, fix }
const CHECKS = [
  function emDash(text) {
    const out = [];
    const re = /—/g; // em-dash
    let m;
    while ((m = re.exec(text))) {
      out.push({
        line: lineOf(text, m.index),
        label: 'em-dash',
        detail: 'the long dash is the loudest LLM tell',
        fix: 'use - , . : or ;',
      });
    }
    return out;
  },

  function preemptiveDefense(_text, lines) {
    const out = [];
    const re = /^[#>*\s"'\-]*\**\s*(why this (is|isn'?t) ?not|why this is (a )?(valid|in[- ]scope|not a duplicate)|testing scope( and harm avoidance)?|harm avoidance)\b/i;
    lines.forEach((ln, i) => {
      if (re.test(ln)) {
        out.push({
          line: i + 1,
          label: 'preemptive defense',
          detail: 'arguing against an accusation nobody made yet',
          fix: 'delete it; if it matters, one sentence inside Impact',
        });
      }
    });
    return out;
  },

  function selfRestraintWall(text) {
    const out = [];
    const paras = [];
    let start = 1;
    let buf = [];
    text.split('\n').forEach((ln, i) => {
      if (ln.trim() === '') {
        if (buf.length) paras.push({ start, body: buf.join('\n') });
        buf = [];
        start = i + 2;
      } else {
        if (buf.length === 0) start = i + 1;
        buf.push(ln);
      }
    });
    if (buf.length) paras.push({ start, body: buf.join('\n') });

    for (const p of paras) {
      const n = (p.body.match(/\b(i )?(did|do|have|had) ?n'?o?t\b/gi) || []).length;
      if (n >= 3) {
        out.push({
          line: p.start,
          label: 'self-restraint wall',
          detail: `${n} "did not ..." disclaimers in one block`,
          fix: 'collapse to one line: "Did not invoke write methods or crack the hash."',
        });
      }
    }
    return out;
  },

  function defensiveSeverity(_text, lines) {
    const out = [];
    const pats = [
      /\b(critical|high|medium|low)\b[^.\n]{0,50}\b(by (the )?calculator)\b/i,
      /\brated\b[^.\n]{0,40}\bhere\b[^.\n]{0,20}\bbecause\b/i,
      /\b(but|though)\b[^.\n]{0,30}\b(rating|rated|i('?m| am) (rating|calling) (it|this))\b[^.\n]{0,30}\b(medium|low|lower)\b/i,
    ];
    lines.forEach((ln, i) => {
      if (pats.some((re) => re.test(ln))) {
        out.push({
          line: i + 1,
          label: 'severity hedging',
          detail: 'arguing yourself down from your own rating',
          fix: 'pick one number and stand behind it; let the triager downgrade',
        });
      }
    });
    return out;
  },

  function academicVocab(_text, lines) {
    const phrases = [
      'this demonstrates',
      'negative control',
      'negative-control',
      'non-trivial',
      'aforementioned',
      'herein',
      'thereof',
      'it can be observed',
      'as can be seen',
      'serves to demonstrate',
      'authorization primitive',
      'dispatch primitive',
    ];
    const out = [];
    lines.forEach((ln, i) => {
      for (const ph of phrases) {
        if (new RegExp(`\\b${ph.replace(/[-]/g, '\\$&')}\\b`, 'i').test(ln)) {
          out.push({
            line: i + 1,
            label: 'academic tone',
            detail: `"${ph}" - nobody talks like this at a keyboard`,
            fix: 'say what happened: "the same handler returns 200 here and 403 there"',
          });
          break;
        }
      }
    });
    return out;
  },

  function cveGarnish(text) {
    // 3+ CVEs bunched close together (even across a line wrap or inside one
    // parenthetical) reads as decoration. One relevant CVE earns its spot.
    const out = [];
    const ms = [...text.matchAll(/CVE-\d{4}-\d{3,7}/gi)];
    let i = 0;
    while (i + 2 < ms.length) {
      if (ms[i + 2].index - ms[i].index <= 140) {
        out.push({
          line: lineOf(text, ms[i].index),
          label: 'CVE garnish',
          detail: '3+ CVEs bunched together for weight',
          fix: 'keep the one relevant CVE, drop the decoration',
        });
        let j = i + 2;
        while (j + 1 < ms.length && ms[j + 1].index - ms[i].index <= 140) j++;
        i = j + 1;
      } else {
        i++;
      }
    }
    return out;
  },

  function frontmatterCosplay(text) {
    const out = [];
    const matches = [...text.matchAll(/\*\*[A-Z][\w /]{1,24}:\*\*/g)];
    if (matches.length >= 5) {
      out.push({
        line: lineOf(text, matches[0].index),
        label: 'frontmatter cosplay',
        detail: `${matches.length} bold metadata fields before a word about the bug`,
        fix: 'four header lines max, then get to the point',
      });
    }
    return out;
  },

  function parallelBullets(_text, lines) {
    const out = [];
    const isBullet = (ln) => /^\s*([-*]|\d+\.)\s+/.test(ln);
    const tmpl = /\b(allow(ing|s)?|enabl(e|ing|es)|which lets|so an attacker|permitting|granting)\b/i;
    let runStart = -1;
    let run = 0;
    let hits = 0;
    const flush = () => {
      if (run >= 3 && hits >= 3) {
        out.push({
          line: runStart,
          label: 'parallel bullets',
          detail: `${hits} bullets in a row built from the same "X, allowing Y" template`,
          fix: 'vary length and structure; turn some into prose',
        });
      }
      run = 0;
      hits = 0;
      runStart = -1;
    };
    lines.forEach((ln, i) => {
      if (isBullet(ln)) {
        if (run === 0) runStart = i + 1;
        run++;
        if (tmpl.test(ln)) hits++;
      } else if (ln.trim() === '') {
        // blank line keeps a list together; do nothing
      } else {
        flush();
      }
    });
    flush();
    return out;
  },
];

const CAP = 6; // max findings shown per (file, label) before summarizing

let total = 0;

for (const file of files) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    console.error(`noslop: cannot read ${file}: ${e.message}`);
    process.exitCode = 2;
    continue;
  }
  const lines = text.split('\n');

  let findings = [];
  for (const check of CHECKS) findings = findings.concat(check(text, lines));
  findings.sort((a, b) => a.line - b.line);

  total += findings.length;

  if (findings.length === 0) {
    if (!QUIET) console.log(`${file}\n  clean. reads like a person wrote it.\n`);
    continue;
  }

  console.log(file);
  const byLabel = new Map();
  for (const f of findings) {
    if (!byLabel.has(f.label)) byLabel.set(f.label, []);
    byLabel.get(f.label).push(f);
  }
  for (const f of findings) {
    const seen = byLabel.get(f.label);
    const idx = seen.indexOf(f);
    if (idx >= CAP) continue;
    const loc = `L${f.line}`.padEnd(6);
    console.log(`  ${loc} ${f.label.padEnd(20)} ${f.detail}`);
    if (!QUIET) console.log(`  ${' '.repeat(6)} ${' '.repeat(20)} -> ${f.fix}`);
  }
  for (const [label, arr] of byLabel) {
    if (arr.length > CAP) console.log(`  ...    ${label.padEnd(20)} +${arr.length - CAP} more`);
  }
  console.log(`  ${findings.length} tell(s).\n`);
}

if (total > 0) {
  console.log(`${total} tell(s) total. Run the read-aloud test, then send.`);
  process.exit(1);
}
console.log('clean.');
process.exit(0);
