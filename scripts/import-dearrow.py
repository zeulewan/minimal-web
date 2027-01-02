"""Build the optional offline title index from two local DeArrow CSV exports."""
import csv
import hashlib
import json
from pathlib import Path
import re
import sys
import unicodedata

ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
ROOT = Path(__file__).resolve().parents[1]
ID = re.compile(r"[A-Za-z0-9_-]{11}")
UNSAFE = re.compile(r"(?:https?://|www\.|[<>]|[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069])", re.I)


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        yield from csv.DictReader(f)


def select(titles, ratings):
    # Any winning original blocks replacement. Keep no user, agent or submission metadata.
    scores = {}
    for row in ratings:
        if any(row[field] != "0" for field in ("shadowHidden", "removed", "verification")):
            continue
        votes = int(row["votes"])
        if votes >= 1 and int(row["downvotes"]) == 0:
            scores[row["UUID"]] = (int(row["locked"]) == 1, votes)
    best = {}
    for row in titles:
        rank = scores.get(row["UUID"])
        video = row["videoID"]
        if not rank or row["casualMode"] != "0" or row["service"] != "YouTube" or not ID.fullmatch(video):
            continue
        title = unicodedata.normalize("NFC", row["title"].strip())
        if not title or UNSAFE.search(title) or len(title) > 125:
            continue
        original = row["original"] != "0"
        candidate = (rank, original, title)
        if video not in best or best[video] < candidate:
            best[video] = candidate
    return {video: title for video, (_, original, title) in best.items() if not original}


def build(directory, dest):
    path = directory / "titles.csv"
    votes = directory / "titleVotes.csv"
    choices = select(read(path), read(votes))
    if not choices:
        raise ValueError("No eligible community titles. Check export schema.")
    groups = [{} for _ in ALPHABET]
    for key, value in sorted(choices.items()):
        groups[ALPHABET.index(key[0])][key] = value
    dest.mkdir(exist_ok=True, parents=True)
    for i, group in enumerate(groups):
        (dest / f"{i:02}.json").write_text(json.dumps(group, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")
    for f in (path, votes):
        with f.open("rb") as source:
            print(f.name, hashlib.sha256(source.read()).hexdigest())
    print(len(choices), "videos in", len(groups), "offline buckets")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Pass the directory containing titles.csv and titleVotes.csv")
    build(Path(sys.argv[1]), ROOT / "data/dearrow")
