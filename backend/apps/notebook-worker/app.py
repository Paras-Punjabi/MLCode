from __future__ import annotations

import csv
import json
import os
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path
from minio.error import S3Error
from object_store import MinioObjectStore
from watch_files import WatchFiles

sys.stdout.reconfigure(line_buffering=True)
os.environ["PYTHONUNBUFFERED"] = "1"

MINIO_ENDPOINT = os.getenv("MINIO_ENDPOINT")
MINIO_ACCESS_KEY = os.getenv("MINIO_ACCESS_KEY")
MINIO_SECRET_KEY = os.getenv("MINIO_SECRET_KEY")
SESSION_ID = os.getenv("SESSION_ID")
USER_ID = os.getenv("USER_ID")
PROBLEM_ID = os.getenv("PROBLEM_ID")
PROBLEM_TITLE = os.getenv("PROBLEM_TITLE", "").strip()
PROBLEM_NUMBER = os.getenv("PROBLEM_NUMBER", "").strip()
PROBLEM_LEVEL = os.getenv("PROBLEM_LEVEL", "").strip()
PROBLEM_TAGS = os.getenv("PROBLEM_TAGS", "").strip()
PROBLEM_DESC = os.getenv("PROBLEM_DESC", "").strip()

NOTEBOOK_BUCKET_NAME = "notebooks"
DATASET_BUCKET_NAME = "datasets"
ANSWER_BUCKET_NAME = "answers"
WATCH_DIR = "/app/code"
DATASET_DIR = "/app/dataset"
SUBMISSION_PATH = "/app/code/submission.csv"


def require_env(name: str, value: str | None) -> str:
    if not value or not value.strip():
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value.strip()


def resolve_safe_target(base_dir: str, relative_path: str) -> str:
    base = Path(base_dir).resolve()
    target = (base / relative_path.lstrip("/")).resolve()
    target.relative_to(base)
    return str(target)


def slug_to_title(slug: str) -> str:
    return " ".join(part.capitalize() for part in slug.split("-") if part)


def format_file_size(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def inspect_dataset_files(dataset_dir: str) -> list[dict]:
    base = Path(dataset_dir)
    if not base.exists():
        return []

    files_info: list[dict] = []
    for file_path in sorted(base.rglob("*")):
        if not file_path.is_file():
            continue
        rel_name = file_path.relative_to(base).as_posix()
        size_bytes = file_path.stat().st_size
        entry: dict = {
            "name": rel_name,
            "path": str(file_path),
            "size": format_file_size(size_bytes),
            "rows": None,
            "columns": [],
        }

        if file_path.suffix.lower() == ".csv":
            try:
                with file_path.open("r", encoding="utf-8", errors="replace", newline="") as f:
                    reader = csv.reader(f)
                    header = next(reader, [])
                    row_count = sum(1 for _ in reader)
                entry["columns"] = header
                entry["rows"] = row_count
            except Exception as err:
                print(f"[ROOT] Warning inspecting CSV {file_path}: {err}")

        files_info.append(entry)

    return files_info


def fetch_json_from_minio(
    client: MinioObjectStore, bucket: str, object_name: str
) -> dict | None:
    response = None
    try:
        response = client.get_object(bucket, object_name)
        raw = response.read().decode("utf-8")
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else None
    except S3Error:
        return None
    except Exception as err:
        print(f"[ROOT] Could not read {bucket}/{object_name}: {err}")
        return None
    finally:
        if response is not None:
            response.close()
            response.release_conn()


def to_source_lines(text: str) -> list[str]:
    if not text:
        return []
    return text.splitlines(keepends=True)


def build_readme_content(
    problem_id: str,
    dataset_dir: str,
    watch_dir: str,
) -> str:
    title = PROBLEM_TITLE or slug_to_title(problem_id)
    heading = f"# {title}"

    lines: list[str] = [heading, ""]

    meta_parts: list[str] = []
    if PROBLEM_LEVEL:
        meta_parts.append(f"**Difficulty:** `{PROBLEM_LEVEL}`")
    meta_parts.append(f"**Problem Slug:** `{problem_id}`")
    if PROBLEM_TAGS:
        tags = ", ".join(f"`{t.strip()}`" for t in PROBLEM_TAGS.split(",") if t.strip())
        if tags:
            meta_parts.append(f"**Topics:** {tags}")
    lines.append(" | ".join(meta_parts))
    lines.append("")

    if PROBLEM_DESC:
        lines.extend(["## Problem Statement", "", PROBLEM_DESC, ""])

    lines.extend(
        [
            "## Workspace & File Paths",
            "",
            f"- **Working Directory (synced to cloud):** `{watch_dir}`",
            f"- **Notebook File:** `{watch_dir}/main.ipynb`",
            f"- **Dataset Directory:** `{dataset_dir}`",
            f"- **Required Submission Output:** `{SUBMISSION_PATH}`",
            "",
            "## Submission Instructions",
            "",
            f"1. Load your training and test data from `{dataset_dir}`.",
            f"2. Generate predictions on the test dataset and save the CSV file to **`{SUBMISSION_PATH}`** (exact filename `submission.csv` inside `{watch_dir}`).",
            "3. Return to the problem page on MLCode and click **Submit** to evaluate your predictions.",
            "",
        ]
    )

    return "\n".join(lines).rstrip() + "\n"


def build_starter_notebook(
    problem_id: str,
    dataset_dir: str,
    dataset_files: list[dict],
    variables_spec: dict | None,
) -> dict:
    title = PROBLEM_TITLE or slug_to_title(problem_id)
    heading = f"# {title}"

    intro_lines: list[str] = [heading, ""]
    if PROBLEM_LEVEL or PROBLEM_TAGS:
        meta = []
        if PROBLEM_LEVEL:
            meta.append(f"**Difficulty:** `{PROBLEM_LEVEL}`")
        if PROBLEM_TAGS:
            meta.append(f"**Topics:** `{PROBLEM_TAGS}`")
        intro_lines.extend([" | ".join(meta), ""])

    if PROBLEM_DESC:
        intro_lines.extend([PROBLEM_DESC, ""])

    intro_lines.extend(
        [
            "---",
            f"- **Dataset Directory:** `{dataset_dir}`",
            f"- **Save Predictions To:** `{SUBMISSION_PATH}`",
            "- See **`README.md`** in this folder for workspace paths and submission instructions.",
        ]
    )

    file_names = {item["name"] for item in dataset_files}
    code_lines = [
        "from pathlib import Path",
        "import pandas as pd",
        "",
        f'DATASET_DIR = Path("{dataset_dir}")',
        f'SUBMISSION_PATH = Path("{SUBMISSION_PATH}")',
        "",
        'print("Dataset files:", [p.name for p in sorted(DATASET_DIR.iterdir()) if p.is_file()])',
    ]

    if "train.csv" in file_names:
        code_lines.extend(
            [
                "",
                'train_df = pd.read_csv(DATASET_DIR / "train.csv")',
                'print("train shape:", train_df.shape)',
                "train_df.head()",
            ]
        )
    if "test.csv" in file_names:
        code_lines.extend(
            [
                "",
                'test_df = pd.read_csv(DATASET_DIR / "test.csv")',
                'print("test shape:", test_df.shape)',
            ]
        )

    x_cols = variables_spec.get("X", []) if isinstance(variables_spec, dict) else []
    y_cols = variables_spec.get("Y", []) if isinstance(variables_spec, dict) else []
    expected_cols = [*x_cols, *y_cols]

    submit_code_lines = [
        "# Write your model & predictions below, then save submission.csv:",
        "# submission.to_csv(SUBMISSION_PATH, index=False)",
    ]
    if expected_cols:
        submit_code_lines.insert(
            1,
            f"# Expected submission columns: {expected_cols}",
        )

    return {
        "cells": [
            {
                "cell_type": "markdown",
                "metadata": {},
                "source": to_source_lines("\n".join(intro_lines)),
            },
            {
                "cell_type": "code",
                "execution_count": None,
                "metadata": {},
                "outputs": [],
                "source": to_source_lines("\n".join(code_lines)),
            },
            {
                "cell_type": "code",
                "execution_count": None,
                "metadata": {},
                "outputs": [],
                "source": to_source_lines("\n".join(submit_code_lines)),
            },
        ],
        "metadata": {
            "title": title,
            "mlcode": {
                "problemSlug": problem_id,
                "problemTitle": title,
                "problemNumber": PROBLEM_NUMBER or None,
                "problemLevel": PROBLEM_LEVEL or None,
            },
            "kernelspec": {
                "name": "python3",
                "display_name": "Python 3",
                "language": "python",
            }
        },
        "nbformat": 4,
        "nbformat_minor": 5,
    }


class NotebookContainer:
    def __init__(
        self,
        endpoint: str,
        access_key: str,
        secret_key: str,
        session_id: str | None,
        user_id: str,
        problem_id: str,
        notebook_bucket_name: str,
        dataset_bucket_name: str,
        watch_dir: str,
        dataset_dir: str,
    ):
        self.endpoint = endpoint
        self.access_key = access_key
        self.secret_key = secret_key
        self.user_id = user_id
        self.problem_id = problem_id
        self.session_id = session_id
        self.notebook_bucket_name = notebook_bucket_name
        self.dataset_bucket_name = dataset_bucket_name
        self.watch_dir = watch_dir
        self.dataset_dir = dataset_dir

        self.notebook_obj_store_client = MinioObjectStore(
            endpoint,
            access_key,
            secret_key,
            False,
            user_id,
            problem_id,
            notebook_bucket_name,
            watch_dir,
        )
        self.dataset_obj_store_client = MinioObjectStore(
            endpoint,
            access_key,
            secret_key,
            False,
            user_id,
            problem_id,
            dataset_bucket_name,
            watch_dir,
        )

    def pull_objects_from_store(self):
        prefix = f"{self.user_id}/{self.problem_id}/"
        objects = self.notebook_obj_store_client.get_objects(prefix=prefix)

        for item in objects:
            if not item.object_name.startswith(prefix):
                continue
            rel_path = item.object_name[len(prefix) :]
            if not rel_path or rel_path.endswith("/"):
                continue
            file_name = resolve_safe_target(self.watch_dir, rel_path)
            self.notebook_obj_store_client.download_object(
                object_name=item.object_name, file_path=file_name
            )

        print("[ROOT] Notebook and other files PULLED from Object Store")

    def create_notebook(
        self,
        dataset_files: list[dict],
        variables_spec: dict | None,
    ):
        content = build_starter_notebook(
            self.problem_id,
            self.dataset_dir,
            dataset_files,
            variables_spec,
        )
        print("[ROOT] Notebook Does not Exists")

        os.makedirs(self.watch_dir, exist_ok=True)
        notebook_path = os.path.join(self.watch_dir, "main.ipynb")
        with open(notebook_path, "w", encoding="utf-8") as file:
            json.dump(content, file, indent=2)

        self.notebook_obj_store_client.upload_object(notebook_path)
        print("[ROOT] Notebook Created in Object Store")

    def write_problem_readme(self):
        os.makedirs(self.watch_dir, exist_ok=True)
        readme_path = os.path.join(self.watch_dir, "README.md")
        readme_content = build_readme_content(
            self.problem_id,
            self.dataset_dir,
            self.watch_dir,
        )
        with open(readme_path, "w", encoding="utf-8") as file:
            file.write(readme_content)

        self.notebook_obj_store_client.upload_object(readme_path)
        print("[ROOT] Problem README.md Created in Workspace & Object Store")

    def run_jupyter(self):
        notebook_path = os.path.join(self.watch_dir, "main.ipynb")

        while not os.path.exists(notebook_path):
            time.sleep(0.5)

        command = [
            "jupyter",
            "notebook",
            "--ServerApp.token=",
            "--ip=0.0.0.0",
            "--no-browser",
            "--allow-root",
            f"--ServerApp.root_dir={self.watch_dir}",
        ]

        if self.session_id:
            command.append(f"--ServerApp.base_url=/notebook/{self.session_id}")

        command.append(notebook_path)
        subprocess.run(command, check=True)

    def pull_dataset_from_object_store(self):
        dataset_object_path = f"{self.problem_id}/"
        dataset_files = self.dataset_obj_store_client.get_objects(
            dataset_object_path
        )

        for item in dataset_files:
            if not item.object_name.startswith(dataset_object_path):
                continue
            rel_path = item.object_name[len(dataset_object_path) :]
            if not rel_path or rel_path.endswith("/"):
                continue
            os_path = resolve_safe_target(self.dataset_dir, rel_path)
            self.dataset_obj_store_client.download_object(item.object_name, os_path)
            print(os_path, item.object_name)

        print("[ROOT] Dataset pulled from Object Store")

    def run(self):
        self.pull_dataset_from_object_store()
        dataset_files = inspect_dataset_files(self.dataset_dir)

        # Read only grading column names metadata for starter notebook hints (never answer.csv)
        variables_spec = fetch_json_from_minio(
            self.dataset_obj_store_client,
            ANSWER_BUCKET_NAME,
            f"{self.problem_id}/variables.json",
        )

        is_present = self.notebook_obj_store_client.is_object_present(
            object_name=f"{self.user_id}/{self.problem_id}/main.ipynb"
        )

        if is_present:
            print("[ROOT] Notebook Exists in Object Store")
            self.pull_objects_from_store()
        else:
            self.create_notebook(dataset_files, variables_spec)

        readme_path = os.path.join(self.watch_dir, "README.md")
        if not os.path.exists(readme_path) or os.path.getsize(readme_path) == 0:
            self.write_problem_readme()
        else:
            print("[ROOT] Problem README.md already present in Workspace")

        watch_files = WatchFiles(
            self.endpoint,
            self.access_key,
            self.secret_key,
            self.user_id,
            self.problem_id,
            self.notebook_bucket_name,
            self.watch_dir,
        )

        def handle_signal(_signum, _frame):
            watch_files.stop()
            sys.exit(0)

        signal.signal(signal.SIGTERM, handle_signal)
        signal.signal(signal.SIGINT, handle_signal)

        t1 = threading.Thread(
            target=watch_files.start, name="WatchDog", daemon=True
        )
        t2 = threading.Thread(target=self.run_jupyter, name="Jupyter Notebook")

        t1.start()
        t2.start()

        t2.join()
        watch_files.stop()


if __name__ == "__main__":
    endpoint = require_env("MINIO_ENDPOINT", MINIO_ENDPOINT)
    access_key = require_env("MINIO_ACCESS_KEY", MINIO_ACCESS_KEY)
    secret_key = require_env("MINIO_SECRET_KEY", MINIO_SECRET_KEY)
    user_id = require_env("USER_ID", USER_ID)
    problem_id = require_env("PROBLEM_ID", PROBLEM_ID)

    notebook = NotebookContainer(
        endpoint,
        access_key,
        secret_key,
        SESSION_ID,
        user_id,
        problem_id,
        NOTEBOOK_BUCKET_NAME,
        DATASET_BUCKET_NAME,
        WATCH_DIR,
        DATASET_DIR,
    )
    notebook.run()
