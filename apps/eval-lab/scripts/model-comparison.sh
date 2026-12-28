#!/usr/bin/env bash
# Compare detection models on the development lab through the real extension.
# Every model gets its own process and a fresh browser profile. Finished runs
# are skipped, so run it again after an interruption.
#   DPH_BASE_URL=https://host/v1 DPH_API_KEY_FILE=/path/outside/repo/key \
#     bash apps/eval-lab/scripts/model-comparison.sh <admin-preview-dist> <out-dir>
# Build the extension copy with DPH_UI_PREVIEW_ROLE=admin (never release it).
set -u
EXT=$1
OUT=$2
VISION_MODELS="${VISION_MODELS:-deepseek-ai/DeepSeek-V4.1-Flash-1214 google/gemma-4-31B-it meta-models/Muse-Glimmer-30B zai-org/GLM-5.3-Flash XiaomiMiMo/MiMo-V2.6-Flash-RL Qwen/Qwen3.8-27B-FP8 Qwen/Qwen3.6-35B-A3B-FP8 Qwen/Qwen3.6-27B-FP8}"
# Text-only models are off by default: the extension always sends images, so they fail.
TEXT_MODELS="${TEXT_MODELS:-}"
mkdir -p "$OUT"
# All calls go through a local relay that paces them (DPH_RPM) and holds the key.
node apps/eval-lab/scripts/api-pacer.mjs "$DPH_BASE_URL" "$DPH_API_KEY_FILE" "$OUT/calls.jsonl" 4711 "${DPH_RPM:-9}" &
PACER=$!
trap 'kill $PACER' EXIT
sleep 2
export DPH_BASE_URL=http://127.0.0.1:4711/v1
unset DPH_API_KEY_FILE
run() { # model mode repeat vision
	dir="$OUT/$(echo "$1" | tr '/' '_')--$2--r$3"
	[ -s "$dir/$2-score.md" ] && return
	free=$(df -Pk "$OUT" | awk 'NR==2 {print int($4/1048576)}')
	if [ "$free" -lt 2 ]; then echo "STOP: only ${free} GB free (need 2)"; exit 3; fi
	echo "=== $1 $2 r$3"
	DPH_MODEL=$1 DPH_VISION=$4 timeout 2700 node apps/eval-lab/scripts/single-page-ablation.ts "$EXT" "$dir" "$2" > "$dir.log" 2>&1 || echo "FAILED (exit $?): $dir.log"
	tail -1 "$dir.log"
}
pass() { # mode repeat
	for m in $VISION_MODELS; do run "$m" "$1" "$2" true; done
}
pass marks 1
for m in $TEXT_MODELS; do run "$m" marks 1 false; done
pass screenshot 1
pass marks 2
for m in $TEXT_MODELS; do run "$m" marks 2 false; done
echo "ALL DONE"
