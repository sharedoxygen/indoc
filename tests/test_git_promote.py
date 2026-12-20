"""Exercise promotion against disposable local Git repositories."""

import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path


class PromotionTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.repo = Path(temp.name) / "source"
        self.repo.mkdir()
        self.publish = self.repo.parent / "publish checkout"
        self.script = self.repo / "git-promote.sh"
        shutil.copyfile(
            Path(__file__).resolve().parents[1] / "scripts/git-promote.sh", self.script
        )
        # An inherited Git directory or index must never point tests at the caller.
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        self.env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_EDITOR="true")
        self.git("init", "-b", "in-progress")
        self.git("config", "user.name", "Promotion Tests")
        self.git("config", "user.email", "promotion@example.invalid")
        self.git("init", "--bare", "-b", "main", "../origin.git")
        self.git("remote", "add", "origin", "../origin.git")
        (self.repo / "version").write_text("baseline")
        self.git("add", ".")
        self.git("commit", "-m", "baseline")
        self.base = self.git("rev-parse", "HEAD")
        for branch in ("development", "publish", "main"):
            self.git("branch", branch)
        self.git("push", "--quiet", "--all", "origin")
        self.git("worktree", "add", "--quiet", str(self.publish), "publish")
        (self.repo / "version").write_text("updated")
        self.git("commit", "-am", "change version")

    def git(self, *args):
        return subprocess.check_output(
            ["git", "--no-pager", *args], cwd=self.repo, env=self.env, text=True
        ).strip()

    def promote(self):
        return subprocess.run(
            ["bash", str(self.script)],
            cwd=self.repo,
            env=self.env,
            capture_output=True,
            text=True,
            timeout=30,
        )

    def test_fast_forward_refreshes_publish_files_and_index(self):
        result = self.promote()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.publish / "version").read_text(), "updated")
        self.assertEqual(self.git("-C", str(self.publish), "status", "--porcelain"), "")
        tip = self.git("rev-parse", "HEAD")
        for branch in ("development", "publish", "main", "in-progress"):
            self.assertEqual(self.git("rev-parse", branch), tip)
            self.assertEqual(self.git("rev-parse", f"origin/{branch}"), tip)

    def test_dirty_publish_blocks_promotion_before_moving_refs(self):
        (self.publish / "version").write_text("local edit")
        self.git("-C", str(self.publish), "add", "version")
        result = self.promote()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("publish worktree has local changes", result.stderr)
        self.assertEqual(
            self.git("-C", str(self.publish), "show", ":version"), "local edit"
        )
        for branch in ("development", "publish", "main"):
            self.assertEqual(self.git("rev-parse", branch), self.base)
            self.assertEqual(self.git("rev-parse", f"origin/{branch}"), self.base)

    def test_diverged_publish_keeps_its_local_commit(self):
        (self.publish / "version").write_text("publish-only change")
        self.git("-C", str(self.publish), "commit", "-am", "publish-only change")
        local_tip = self.git("rev-parse", "publish")
        result = self.promote()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("publish worktree cannot fast-forward", result.stderr)
        self.assertEqual(self.git("rev-parse", "publish"), local_tip)
        self.assertEqual(self.git("rev-parse", "origin/publish"), self.base)
