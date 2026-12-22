"""Totals of what tools returned to Claude in this repo's sessions. Prints totals only.

python3 .scratch/agent-efficiency/measure-tool-output.py FIRST_DAY LAST_DAY   (days as 2026-12-20, both included)

Counts main sessions (not subagents) by the local day they started. Skips sessions with no tool result.
"""

import datetime
import json
import pathlib
import statistics
import sys

first, last = (datetime.date.fromisoformat(day) for day in sys.argv[1:3])
LARGE = 10_000


def text_length(content):
    if isinstance(content, str):
        return len(content)
    return sum(len(part.get("text", "")) for part in content or [])


totals, large_chars, large_calls, repeat_reads, saved_reads, previews = [], 0, 0, 0, 0, 0
seen = set()  # a resumed session copies earlier calls into a new file
for path in (pathlib.Path.home() / ".claude/projects").glob("*Personal-Command-Center*/*.jsonl"):
    started, total, calls, files_read = None, 0, 0, set()
    session = {"large_chars": 0, "large_calls": 0, "repeat": 0, "saved": 0, "previews": 0}
    for line in path.open(errors="replace"):
        try:
            record = json.loads(line)
        except ValueError:
            continue
        if started is None and record.get("timestamp"):
            stamp = datetime.datetime.fromisoformat(record["timestamp"].replace("Z", "+00:00"))
            started = stamp.astimezone().date()
            if not first <= started <= last:
                break
        content = (record.get("message") or {}).get("content")
        for part in content if isinstance(content, list) else []:
            key = (part.get("type"), part.get("id") or part.get("tool_use_id"))
            if key[0] not in ("tool_use", "tool_result") or key in seen:
                continue
            seen.add(key)
            if key[0] == "tool_use":
                file = part["input"].get("file_path") if part["name"] == "Read" else None
                if file:
                    session["repeat"] += file in files_read
                    files_read.add(file)
                session["saved"] += "/tool-results/" in json.dumps(part["input"])
                continue
            size = text_length(part.get("content"))
            calls += 1
            total += size
            if size > LARGE:
                session["large_chars"] += size
                session["large_calls"] += 1
            session["previews"] += "<persisted-output>" in json.dumps(part.get("content"))[:60]
    if not calls:
        continue
    totals.append(total)
    large_chars += session["large_chars"]
    large_calls += session["large_calls"]
    repeat_reads += session["repeat"]
    saved_reads += session["saved"]
    previews += session["previews"]

if not totals:
    sys.exit("No sessions in those days.")
count = len(totals)
print(f"Sessions: {count}")
print(f"Tool output per session: mean {sum(totals) // count:,}, median {int(statistics.median(totals)):,} characters")
print(f"From results over {LARGE:,} characters: {100 * large_chars / max(sum(totals), 1):.0f}% ({large_calls} calls)")
print(f"Repeat reads of a file in the same session: {repeat_reads} ({repeat_reads / count:.1f} per session)")
print(f"Results cut to a preview: {previews}. Calls that went back to a saved full output: {saved_reads}")
