#!/usr/bin/env bash
set -euo pipefail

command -v ffmpeg >/dev/null
command -v ffprobe >/dev/null
ffmpeg -hide_banner -filters 2>&1 | grep -qE '[[:space:]]subtitles[[:space:]]'
ffmpeg -hide_banner -filters 2>&1 | grep -qE '[[:space:]]drawtext[[:space:]]'
ffmpeg -hide_banner -filters 2>&1 | grep -qE '[[:space:]]sidechaincompress[[:space:]]'
fc-match -f '%{family}\n' "Noto Sans Myanmar" | grep -qi "Noto Sans Myanmar"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/subtitles.srt" <<'SRT'
1
00:00:00,200 --> 00:00:01,800
မြန်မာစာတန်း စမ်းသပ်မှု
SRT
printf '%s' 'RecapForge စမ်းသပ်မှု' > "$tmp/watermark.txt"

ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i "testsrc2=size=320x180:rate=30:duration=2" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=2" \
  -f lavfi -i "sine=frequency=660:sample_rate=48000:duration=2" \
  -f lavfi -i "sine=frequency=220:sample_rate=48000:duration=2" \
  -filter_complex "[1:a:0]volume=0.25[original];[2:a:0]volume=1.0[voice];[voice]asplit=2[voice_sc][voice_mix];[3:a:0]volume=0.15[music];[music][voice_sc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=500[ducked];[original][voice_mix][ducked]amix=inputs=3:duration=longest:dropout_transition=2[aout]" \
  -vf "scale=320:180:force_original_aspect_ratio=increase,crop=320:180,subtitles='$tmp/subtitles.srt':force_style='Fontname=Noto Sans Myanmar,FontSize=18',drawtext=textfile='$tmp/watermark.txt':font='Noto Sans Myanmar':fontcolor=white@0.7:fontsize=14:x=w-tw-8:y=h-th-8" \
  -map 0:v:0 -map '[aout]' -t 2 -c:v libx264 -preset ultrafast -c:a aac "$tmp/smoke.mp4"

ffprobe -v error -show_entries stream=codec_type -of csv=p=0 "$tmp/smoke.mp4" | grep -q video
ffprobe -v error -show_entries stream=codec_type -of csv=p=0 "$tmp/smoke.mp4" | grep -q audio
test -s "$tmp/smoke.mp4"
echo "FFmpeg export smoke test passed."
