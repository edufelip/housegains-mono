"""Own a new, temporary AVD on a Linux development host.

Ashnazg's CI supervisor is Actions-only. Reuse its boot checks and teardown
without claiming to be an Actions runner or borrowing an existing emulator.
"""
import os
import subprocess
import tempfile
from pathlib import Path
from uuid import uuid4

from scripts.ci_emulator import (EmulatorSupervisor, avd_config_path,
                                 check_port_available, set_avd_resources)


class LocalAVD(EmulatorSupervisor):
    def start(self):
        if self.port != 5580 or os.environ.get("GITHUB_ACTIONS"):
            raise RuntimeError("Local runs require the dedicated emulator port")
        check_port_available(self.adb, self.port)
        self.avd_home = Path(tempfile.mkdtemp(prefix="hg-ashnazg-"))
        self.avd_name = "housegains_" + uuid4().hex
        env = dict(os.environ, ANDROID_AVD_HOME=str(self.avd_home))
        subprocess.run([self.avdmanager, "create", "avd", "-n", self.avd_name,
                        "-k", "system-images;android-35;google_apis;x86_64",
                        "--device", "pixel_6"], input="no\n", text=True, env=env,
                       check=True, timeout=60)
        set_avd_resources(avd_config_path(self.avd_home, self.avd_name))
        self._start_emulator(env)
        self._wait_for_boot()
        self._wait_for_application_window()
