import os
from abc import ABC, abstractmethod
from pathlib import Path
import minio
from minio.error import S3Error


class ObjectStore(ABC):
    @abstractmethod
    def upload_object(self, file_path: str):
        ...

    @abstractmethod
    def delete_object(self, file_path: str):
        ...

    @abstractmethod
    def get_objects(self, prefix: str):
        ...

    @abstractmethod
    def download_object(self, object_name: str, file_path: str):
        ...

    @abstractmethod
    def is_object_present(self, object_name: str) -> bool:
        ...


class MinioObjectStore(minio.Minio, ObjectStore):
    def __init__(
        self,
        endpoint: str,
        access_key: str,
        secret_key: str,
        secure: bool,
        user_id: str,
        problem_id: str,
        bucket_name: str,
        watch_dir: str,
    ):
        super().__init__(
            endpoint=endpoint,
            access_key=access_key,
            secret_key=secret_key,
            secure=secure,
        )
        print("[MINIO] MINIO Connected!!")

        self.user_id = user_id
        self.problem_id = problem_id
        self.bucket_name = bucket_name
        self.watch_dir = Path(watch_dir).resolve()
        self.object_prefix = f"{self.user_id}/{self.problem_id}/"

        if not self.bucket_exists(self.bucket_name):
            self.make_bucket(self.bucket_name)
            print(f"[MINIO] MINIO Bucket Created: {self.bucket_name}")

    def create_object_name(self, file_path: str) -> str:
        rel_path = Path(file_path).resolve().relative_to(self.watch_dir).as_posix()
        return f"{self.object_prefix}{rel_path}"

    def upload_object(self, file_path: str):
        if ".ipynb_checkpoints" in file_path:
            return
        object_name = self.create_object_name(file_path)
        self.fput_object(self.bucket_name, object_name, file_path)
        print(f"[MINIO] File Uploaded to Minio : {object_name}")

    def delete_object(self, file_path: str):
        if ".ipynb_checkpoints" in file_path:
            return
        object_name = self.create_object_name(file_path)
        try:
            self.remove_object(self.bucket_name, object_name)
            print(f"[MINIO] File Deleted from Minio : {object_name}")
        except S3Error as err:
            if err.code != "NoSuchKey":
                raise

    def get_objects(self, prefix: str):
        return super().list_objects(
            bucket_name=self.bucket_name, prefix=prefix, recursive=True
        )

    def download_object(self, object_name: str, file_path: str):
        parent_dir = os.path.dirname(file_path)
        if parent_dir:
            os.makedirs(parent_dir, exist_ok=True)
        return super().fget_object(
            bucket_name=self.bucket_name, object_name=object_name, file_path=file_path
        )

    def is_object_present(self, object_name: str) -> bool:
        try:
            super().stat_object(
                bucket_name=self.bucket_name, object_name=object_name
            )
            return True
        except S3Error:
            return False
