from __future__ import annotations

import json
import os
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path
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
NOTEBOOK_BUCKET_NAME = "notebooks"
DATASET_BUCKET_NAME = "datasets"
WATCH_DIR = "/app/code"
DATASET_DIR = "/app/dataset"


def require_env(name: str, value: str | None) -> str:
    if not value or not value.strip():
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value.strip()


def resolve_safe_target(base_dir: str, relative_path: str) -> str:
    base = Path(base_dir).resolve()
    target = (base / relative_path.lstrip("/")).resolve()
    target.relative_to(base)
    return str(target)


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

    def create_notebook(self):
        content = {
            "cells": [],
            "metadata": {
                "kernelspec": {
                    "name": "python3",
                    "display_name": "Python 3",
                    "language": "python",
                }
            },
            "nbformat": 4,
            "nbformat_minor": 5,
        }
        print("[ROOT] Notebook Does not Exists")

        os.makedirs(self.watch_dir, exist_ok=True)
        notebook_path = os.path.join(self.watch_dir, "main.ipynb")
        with open(notebook_path, "w") as file:
            file.write(json.dumps(content))

        self.notebook_obj_store_client.upload_object(notebook_path)
        print("[ROOT] Notebook Created in Object Store")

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
        is_present = self.notebook_obj_store_client.is_object_present(
            object_name=f"{self.user_id}/{self.problem_id}/main.ipynb"
        )

        if is_present:
            print("[ROOT] Notebook Exists in Object Store")
            self.pull_objects_from_store()
        else:
            self.create_notebook()

        self.pull_dataset_from_object_store()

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
