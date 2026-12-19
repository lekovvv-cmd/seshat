"""Negative controls for release archive verification."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from check import audit_inventory, compare_release, validate_manifest


class ReleaseChecks(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.folder = Path(work.name)
        self.exe = self.folder / "seshat"
        self.exe.write_bytes(b"fixture")
        self.digest = hashlib.sha256(self.exe.read_bytes()).hexdigest()

    def test_compare_release(self):
        first, second = [self.folder / host / "v1" for host in ("a", "b")]
        names = ["SHA256SUMS", "seshat-v1-linux-amd64.tar.gz", "seshat-v1-windows-amd64.tar.gz"]
        for folder in (first, second):
            folder.mkdir(parents=True)
            for name in names:
                (folder / name).write_bytes(b"abc")
        compare_release(first, second)
        with self.assertRaises(ValueError):
            compare_release(first, first)
        for name in names:
            with self.subTest(name=name):
                (second / name).write_bytes(b"abd")
                with self.assertRaisesRegex(ValueError, "Rebuild differs"):
                    compare_release(first, second)
                (second / name).write_bytes(b"abc")
        (second / names[1]).unlink()
        with self.assertRaises(FileNotFoundError):
            compare_release(first, second)

    def test_exact_manifest(self):
        manifest = self.folder / "SHA256SUMS"
        entry = self.digest + "  seshat\n"
        manifest.write_text(entry)
        validate_manifest(self.folder, {"seshat"})
        for text in ["", entry * 2, entry + "extra\n", entry.replace("seshat", "other")]:
            with self.subTest(text=text):
                manifest.write_text(text)
                with self.assertRaises(ValueError):
                    validate_manifest(self.folder, {"seshat"})
        manifest.write_text(entry)
        self.exe.write_bytes(b"changed")
        with self.assertRaises(ValueError):
            validate_manifest(self.folder, {"seshat"})

    @patch("check.subprocess.check_output")
    def test_inventory(self, read_info):
        read_info.return_value = ("seshat: go1.25.0\n\tdep\texample.org/sample\tv1.0.0\n"
                                  "\tbuild\tGOOS=linux\n\tbuild\tGOARCH=amd64\n\tbuild\tCGO_ENABLED=0\n")
        meta = {"name": self.folder.name, "version": "v1", "hashes": [{"alg": "SHA-256", "content": self.digest}],
                "properties": [{"name": "git.commit", "value": "abc"}]}
        sbom = {"bomFormat": "CycloneDX", "specVersion": "1.5", "metadata": {"component": meta},
                "components": [{"type": "library", "name": "example.org/sample", "version": "v1.0.0"},
                               {"type": "library", "name": "Go standard library", "version": "go1.25.0"}]}

        def verify(target="linux", tag="v1", commit="abc"):
            (self.folder / "sbom.json").write_text(json.dumps(sbom))
            audit_inventory(self.folder, self.exe, target, tag, commit)

        verify()
        for change in ({"target": "windows"}, {"tag": "v2"}, {"commit": "wrong"}):
            with self.assertRaises(ValueError):
                verify(**change)
        sbom["components"].pop()
        with self.assertRaisesRegex(ValueError, "build information"):
            verify()
        self.exe.write_bytes(b"other")
        with self.assertRaisesRegex(ValueError, "identity"):
            verify()
