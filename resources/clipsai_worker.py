#!/usr/bin/env python3
"""
Cliforge <-> ClipsAI Python Bridge
Runs the official open-source ClipsAI library (Transcriber, ClipFinder, and active-speaker resize)
locally when Python + clipsai + whisperx are installed on the machine.
"""
import argparse
import json
import sys


def cmd_detect(args: argparse.Namespace) -> None:
    try:
        from clipsai import ClipFinder, Transcriber
    except ImportError as exc:
        print(json.dumps({"ok": False, "error": f"clipsai not installed: {exc}"}))
        sys.exit(2)

    transcriber = Transcriber()
    transcription = transcriber.transcribe(audio_file_path=args.video)

    clipfinder = ClipFinder(
        min_clip_duration=args.min_sec,
        max_clip_duration=args.max_sec,
    )
    clips = clipfinder.find_clips(transcription=transcription)

    sentences = []
    try:
        for s in transcription.sentences:
            sentences.append({
                "start": float(s.start_time),
                "end": float(s.end_time),
                "text": str(s.text).strip(),
            })
    except Exception:
        pass

    results = []
    for idx, c in enumerate(clips[: args.max_clips]):
        start_s = float(c.start_time)
        end_s = float(c.end_time)
        clip_cues = [s for s in sentences if s["end"] > start_s and s["start"] < end_s]
        excerpt = " ".join(s["text"] for s in clip_cues).strip()
        results.append({
            "index": idx,
            "startSec": start_s,
            "endSec": end_s,
            "transcriptExcerpt": excerpt,
            "cues": clip_cues,
        })

    print(json.dumps({"ok": True, "engine": "clipsai_python", "clips": results, "cues": sentences}))


def cmd_resize(args: argparse.Namespace) -> None:
    try:
        import clipsai
    except ImportError as exc:
        print(json.dumps({"ok": False, "error": f"clipsai not installed: {exc}"}))
        sys.exit(2)

    crops = clipsai.resize(
        video_file_path=args.video,
        pyannote_auth_token=args.hf_token,
        aspect_ratio=(9, 16),
    )
    editor = clipsai.MediaEditor()
    media_file = clipsai.AudioVideoFile(args.video)
    editor.resize_video(
        original_video_file=media_file,
        resized_video_file_path=args.output,
        width=crops.crop_width,
        height=crops.crop_height,
        segments=crops.to_dict()["segments"],
    )
    print(json.dumps({"ok": True, "outputPath": args.output}))


def main() -> None:
    parser = argparse.ArgumentParser(description="Cliforge ClipsAI Worker")
    sub = parser.add_subparsers(dest="command", required=True)

    p_det = sub.add_parser("detect")
    p_det.add_argument("--video", required=True)
    p_det.add_argument("--min-sec", type=int, default=20)
    p_det.add_argument("--max-sec", type=int, default=60)
    p_det.add_argument("--max-clips", type=int, default=6)

    p_res = sub.add_parser("resize")
    p_res.add_argument("--video", required=True)
    p_res.add_argument("--output", required=True)
    p_res.add_argument("--hf-token", required=True)

    args = parser.parse_args()
    if args.command == "detect":
        cmd_detect(args)
    elif args.command == "resize":
        cmd_resize(args)


if __name__ == "__main__":
    main()
