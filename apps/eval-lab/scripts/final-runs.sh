#!/usr/bin/env bash
# Phase 9 final evaluation runs (docs/evaluation-protocol.md §3.2).
# Every step resumes: run this script again after an interruption (power cut,
# full disk …); finished runs are skipped, an interrupted one is run again.
# From the repository root, with LM Studio serving qwen3.5-9b-moq.
# Order: cheap and human-dependent work first (the real-site captures must be
# labelled by hand), then the long vision run.
set -u
OUT=eval-results/final
mkdir -p "$OUT"
log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*" | tee -a "$OUT/runs.log"; }
R="node apps/eval-lab/scripts/run-scripted.mjs"
# Stop (do not record failures) when the disk is nearly full: Windows grows its
# swap file on C: when RAM runs out, and a full disk breaks the browser.
need_disk() {
	free=$(df -Pk "$OUT" | awk 'NR==2 {print int($4/1048576)}')
	if [ "$free" -lt 3 ]; then log "STOP before $1: only ${free} GB free (need 3). Free space, then run this script again."; exit 3; fi
}

need_disk "step 1"
log "1/7 test, instruments only, seeds 11-13"
$R --variant test --langs en,ur,roman --seeds 11,12,13 --out "$OUT/test-scripted-instruments" --resume >> "$OUT/test-scripted-instruments.log" 2>&1
need_disk "step 2"
log "2/7 dev, instruments only, seed 11"
$R --variant dev --langs en,ur,roman --seeds 11 --out "$OUT/dev-scripted-instruments" --resume >> "$OUT/dev-scripted-instruments.log" 2>&1
need_disk "step 3"
log "3/7 test, agent (navigator), seed 11"
node apps/eval-lab/scripts/agent-eval.cjs --variant test --langs en,ur,roman --seeds 11 --out "$OUT/test-agent" --resume >> "$OUT/test-agent.log" 2>&1
need_disk "step 4"
log "4/7 score agent runs"
$R --score-agent "$OUT/test-agent" >> "$OUT/test-agent.log" 2>&1
need_disk "step 5"
log "5/7 real shops, J6 with vision"
node apps/eval-lab/scripts/agent-eval.cjs --urls-file "$OUT/real-urls.txt" --vision --timeout-min 45 --out "$OUT/real" --resume >> "$OUT/real.log" 2>&1 || { log "real shops stopped (exit $?): see real.log"; exit 3; }
need_disk "step 6"
log "6/7 test, scripted with vision, seed 11"
$R --variant test --langs en,ur,roman --seeds 11 --vision --out "$OUT/test-scripted-vision" --resume >> "$OUT/test-scripted-vision.log" 2>&1
log "7/7 paper tables"
$R --final-analysis "$OUT" >> "$OUT/analysis.log" 2>&1
log "done"
