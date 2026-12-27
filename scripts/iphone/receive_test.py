"""Exercise the real handoff offline with synthetic Actions metadata and zip files."""
import hashlib
import io
import json
import os
from pathlib import Path
import plistlib
import shutil
import socket
import subprocess
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ios/App/ci_scripts"))
from receive import receive


def packed(files):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name, data in files.items():
            archive.writestr(name, data)
    return buffer.getvalue()


class Handoff(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root / "Info.plist").write_bytes(plistlib.dumps({"CFBundleVersion": "101"}))
        self.run_data = dict(path=".github/workflows/iphone-release.yml", head_sha="abc", head_branch="main",
                             event="push", status="in_progress", run_number=42, run_attempt=2)
        self.web = {"config.xml": "", "public/index.html": "content", "capacitor.config.json": "{}"}
        self.info = dict(sha="abc", release="42.2", artifact="2")
        self.source = {"id": 99}

    def transfer(self):
        web = packed(self.web)
        self.info.setdefault("digest", hashlib.sha256(web).hexdigest())
        responses = {
            "artifacts?name=command-demo": {"artifacts": [dict(name="command-demo", expired=False,
                                                               workflow_run={"id": 99}, id=1)]},
            "runs/99": self.run_data, "artifacts/2": dict(name="iphone-web", workflow_run=self.source),
            "artifacts/1/zip": packed({"command-release.json": json.dumps(self.info)}),
            "artifacts/2/zip": web,
        }
        receive(self.root, dict(CI_BUILD_ID="DEMO", CI_COMMIT="abc", CI_BRANCH="main"),
                lambda path: responses[path] if path.endswith("/zip") else json.dumps(responses[path]))

    def test_release(self):
        self.transfer()
        self.assertEqual((self.root / "public/index.html").read_text(), "content")
        self.assertEqual(plistlib.loads((self.root / "Info.plist").read_bytes()),
                         {"CFBundleVersion": "101", "CommandRelease": "42.2"})

    def test_archive_must_contain_exactly_the_resources_that_were_handed_off(self):
        self.transfer()
        repo = self.root / "repo"
        synced = repo / "ios/App/App"
        archive = self.root / "archive"
        app = archive / "Products/Applications/App.app"
        for filename in self.web:
            copy = synced / filename
            copy.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(self.root / filename, copy)
        shutil.copytree(synced, app)

        # Only the macOS tools are stand-ins. Run the real post-archive comparison on Linux.
        for path, script in (
            (repo / "scripts/iphone/check-app.sh", 'test -d "$1/public"'),
            (repo / "plutil", 'case "$2" in aps-environment) echo production ;; CommandRelease) echo 42.2 ;; *) exit 1 ;; esac'),
        ):
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("#!/bin/sh\n" + script + "\n")
            path.chmod(0o755)

        def verify():
            check = Path(__file__).resolve().parents[2] / "ios/App/ci_scripts/ci_post_xcodebuild.sh"
            return subprocess.run(["bash", check], cwd=repo, capture_output=True, timeout=5, env={
                "PATH": str(repo) + os.pathsep + os.environ["PATH"],
                "CI_PRIMARY_REPOSITORY_PATH": str(repo), "CI_ARCHIVE_PATH": str(archive),
                "CI_XCODEBUILD_EXIT_CODE": "0", "COMMAND_MODE": "release", "CI_XCODEBUILD_ACTION": "archive",
            }).returncode

        self.assertEqual(verify(), 0)
        for filename in (*self.web, "public/old.js"):
            with self.subTest(filename=filename):
                (app / filename).write_text("stale")
                self.assertNotEqual(verify(), 0)
                shutil.rmtree(app)
                shutil.copytree(synced, app)

    def test_rejections(self):
        for target, key, value in (
            (self.run_data, "head_sha", "def"), (self.run_data, "event", "pull_request"),
            (self.run_data, "status", "cancelled"), (self.run_data, "path", ".github/workflows/iphone.yml"),
            (self.run_data, "run_attempt", 3), (self.source, "id", 98),
            (self.info, "digest", "corrupt"), (self.web, "public/../Info.plist", "bad")
        ):
            with self.subTest(key=key):
                old = target.get(key)
                target[key] = value
                if key != "digest":
                    self.info.pop("digest", None)
                with self.assertRaises(ValueError):
                    self.transfer()
                self.assertFalse((self.root / "public").exists())
                if old is None:
                    del target[key]
                else:
                    target[key] = old


class Setup(unittest.TestCase):
    def test_a_browser_that_stays_open_does_not_hold_up_setup(self):
        # No real browser, GitHub client, network, signing tools or saved setup answers.
        with tempfile.TemporaryDirectory() as temp, socket.socket(socket.AF_UNIX) as opened:
            folder = Path(temp)
            opened.bind(str(folder / "browser"))
            opened.listen()
            opened.settimeout(5)
            for name in ("dirname", "mkdir", "chmod", "nohup", "python3"):
                (folder / name).symlink_to(shutil.which(name))
            for name, command in {
                "gh": "echo true",
                "openssl": "exit 1",
                "curl": "exit 1",
                "base64": "exit 1",
                "xdg-open": """exec python3 -I -c '
import socket
with socket.socket(socket.AF_UNIX) as s:
    s.settimeout(10)
    s.connect("browser")
    s.recv(1)
'""",
            }.items():
                tool = folder / name
                tool.write_text("#!/bin/sh\n" + command + "\n")
                tool.chmod(0o755)

            # Stop at the first membership question while the opener still waits for us to close the socket.
            result = subprocess.run([shutil.which("bash"), Path(__file__).with_name("setup.sh").resolve()],
                                    input="\n\n\nn\n", capture_output=True, text=True, timeout=5,
                                    cwd=folder, env={"HOME": temp, "PATH": temp})
            self.assertIn("Stopped here.", result.stdout)
            self.assertEqual(result.returncode, 1)
            # Positive control: a missing or skipped opener must not count as a successful launch.
            connection, _ = opened.accept()
            connection.close()


if __name__ == "__main__":
    unittest.main()
