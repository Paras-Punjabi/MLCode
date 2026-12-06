import os
from watchdog.events import FileSystemEventHandler
from watchdog.observers import Observer
from object_store import MinioObjectStore


def should_ignore_path(path: str) -> bool:
    if not path:
        return True
    if ".ipynb_checkpoints" in path:
        return True
    name = os.path.basename(path)
    return name.startswith(".~") or name.startswith(".#") or name.endswith(".tmp")


class FilesHandler(FileSystemEventHandler):
    def __init__(
        self,
        endpoint: str,
        access_key: str,
        secret_key: str,
        user_id: str,
        problem_id: str,
        bucket_name: str,
        watch_dir: str,
    ):
        super().__init__()
        self.obj_store_client = MinioObjectStore(
            endpoint,
            access_key,
            secret_key,
            False,
            user_id,
            problem_id,
            bucket_name,
            watch_dir,
        )

    def on_modified(self, event):
        try:
            if event.is_directory or should_ignore_path(event.src_path):
                return
            if os.path.isfile(event.src_path):
                self.obj_store_client.upload_object(event.src_path)
        except Exception as e:
            print(f"[WATCHDOG] Error: {e}")

    def on_created(self, event):
        try:
            if event.is_directory or should_ignore_path(event.src_path):
                return
            if os.path.isfile(event.src_path):
                self.obj_store_client.upload_object(event.src_path)
        except Exception as e:
            print(f"[WATCHDOG] Error: {e}")

    def on_deleted(self, event):
        try:
            if event.is_directory or should_ignore_path(event.src_path):
                return
            self.obj_store_client.delete_object(event.src_path)
        except Exception as e:
            print(f"[WATCHDOG] Error: {e}")

    def on_moved(self, event):
        try:
            if event.is_directory:
                return

            if not should_ignore_path(event.dest_path) and os.path.isfile(
                event.dest_path
            ):
                self.obj_store_client.upload_object(event.dest_path)

            if not should_ignore_path(event.src_path):
                self.obj_store_client.delete_object(event.src_path)

            if not should_ignore_path(event.dest_path):
                print(
                    f"[WATCHDOG] File Renamed from {event.src_path} to {event.dest_path}"
                )
        except Exception as e:
            print(f"[WATCHDOG] Error: {e}")


class WatchFiles:
    def __init__(
        self,
        endpoint: str,
        access_key: str,
        secret_key: str,
        user_id: str,
        problem_id: str,
        bucket_name: str,
        watch_dir: str,
    ):
        self.handler = FilesHandler(
            endpoint,
            access_key,
            secret_key,
            user_id,
            problem_id,
            bucket_name,
            watch_dir,
        )
        self.observer = Observer()
        self.watch_dir = watch_dir

    def start(self):
        self.observer.schedule(self.handler, self.watch_dir, recursive=True)
        self.observer.start()
        print("[WATCHDOG] WatchDog Started..")
        try:
            self.observer.join()
        except Exception:
            self.stop()

    def stop(self):
        if self.observer.is_alive():
            self.observer.stop()
            self.observer.join(timeout=5)
