"""
Export Git commit history with full SHA, author ISO timestamp, committer ISO
timestamp, Asia/Yerevan (+04:00) display conversion, author name, and subject.

Note: This script prints the live Git history to stdout (or an untracked path
passed via --out) rather than writing a tracked CSV inside the repository that
would immediately become stale when committed.
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

YEREVAN_TZ = timezone(timedelta(hours=4), name="Asia/Yerevan")


def _resolve_git_binary() -> str:
    found = shutil.which("git")
    if found:
        return found
    winget_git = (
        Path(os.environ.get("LOCALAPPDATA", ""))
        / "Microsoft"
        / "WinGet"
        / "Packages"
        / "Git.MinGit_Microsoft.Winget.Source_8wekyb3d8bbwe"
        / "cmd"
        / "git.exe"
    )
    if winget_git.exists():
        return str(winget_git)
    return "git"


def to_yerevan_iso(iso_str: str) -> str:
    dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
    return dt.astimezone(YEREVAN_TZ).isoformat()


def export_git_history(repo_dir: Path) -> list[dict[str, str]]:
    cmd = [
        _resolve_git_binary(),
        "log",
        "--all",
        "--date=iso-strict",
        "--format=%H|%aI|%cI|%an|%ae|%s",
    ]
    out = subprocess.check_output(cmd, cwd=str(repo_dir), text=True, encoding="utf-8")
    rows: list[dict[str, str]] = []
    for line in out.strip().splitlines():
        if not line.strip():
            continue
        sha, author_iso, committer_iso, author_name, author_email, subject = line.split("|", 5)
        rows.append(
            {
                "sha": sha,
                "author_iso": author_iso,
                "committer_iso": committer_iso,
                "author_asia_yerevan": to_yerevan_iso(author_iso),
                "committer_asia_yerevan": to_yerevan_iso(committer_iso),
                "author_name": author_name,
                "author_email": author_email,
                "subject": subject,
            }
        )
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description="Export Git history with ISO-8601 and Asia/Yerevan timestamps.")
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[2])
    args = parser.parse_args()

    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    rows = export_git_history(args.repo)
    print(
        "full_sha|author_iso_original|committer_iso_original|author_asia_yerevan (+04:00)|committer_asia_yerevan (+04:00)|author_name|subject"
    )
    for r in rows:
        print(
            f"{r['sha']}|{r['author_iso']}|{r['committer_iso']}|"
            f"{r['author_asia_yerevan']}|{r['committer_asia_yerevan']}|"
            f"{r['author_name']}|{r['subject']}"
        )


if __name__ == "__main__":
    main()
