"""Run every browser suite in tests/browser/ and summarise.

    python tests/browser/run_all.py [--skip-live] [--timeout-minutes 20] [--only test_card.py,test_summary.py]
    python tests/browser/run_all.py --clean     (stop a previous run's leftover suites and browsers)

Each suite runs in its own process (so one crash can't stop the rest) and its output is shown
as it goes. A suite that runs past its time limit (20 minutes by default; --timeout-minutes or
FROGBOT_SUITE_TIMEOUT to change it) is stopped, browser and all, counts as a failure, and the
run moves on. Failures listed in KNOWN_ISSUES (the known BBC issues in the README) are expected:
they're reported separately as "known" and don't fail the run, so the run is only red when
something new breaks. Needs Selenium; see tests/browser/common.py for the kinds of page and the
options.

Every suite is shut down completely when it ends, however it ends (finished, timed out, or the run
stopped with Ctrl+C or terminated): its Python process, its WebDriver (msedgedriver/chromedriver)
and the browsers that driver started. On Windows the suites also run in a job object, so they're
closed even if run_all itself is killed outright. The run won't start while a previous run's suite,
driver or test browser is still running (overlapping runs make browsers fail to start and crash
suites); it lists them, and --clean stops them. Your own Edge or Chrome windows are never touched:
only browsers started by WebDriver (--enable-automation) count.
"""

import atexit
import json
import os
import pathlib
import re
import signal
import subprocess
import sys
import threading
import time

HERE = pathlib.Path(__file__).resolve().parent
SUITES = [
    "test_extraction.py",
    "test_detection.py",
    "test_scoring.py",
    "test_highlights.py",
    "test_hops.py",
    "test_facts_pages.py",
    "test_card.py",
    "test_card_actions.py",
    "test_expanded.py",
    "test_step22.py",
    "test_summary.py",
    "test_ai_summary.py",
    "test_extension.py",
    "test_modes.py",
    "test_trade.py",
    "test_chart_ride.py",
    "test_analyst.py",
]
# Known issues (see "Known issues" in the README): BBC can switch to scrolling the article inside
# a box after the frog appears, so these checks fail on some runs.
KNOWN_ISSUES = [
    re.compile(r"^FAIL \[live\] bbc short window: scrolled smoothly into view"),
    re.compile(r"^FAIL \[live\] bbc: frog starts clear of text and site header"),
]


def option(name, default=None):
    """The value after --name, or --name=value, on the command line."""
    for i, arg in enumerate(sys.argv[1:], 1):
        if arg == f"--{name}" and i + 1 < len(sys.argv):
            return sys.argv[i + 1]
        if arg.startswith(f"--{name}="):
            return arg.split("=", 1)[1]
    return default


def stop(proc):
    """Stop a suite and the browsers it started."""
    if proc.poll() is None or os.name == "nt":
        if os.name == "nt":
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True)
        else:
            proc.kill()


def leftovers():
    """Browser-test processes still running: suites, WebDrivers, and browsers WebDriver started.

    [(pid, name, what)]; never this run's own processes, and never a browser you opened yourself.
    """
    if os.name == "nt":
        script = "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json -Compress"
        out = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], capture_output=True, text=True,
                             encoding="utf-8", errors="replace").stdout.strip()
        # strict=False: a process's command line may hold raw control characters.
        rows = json.loads(out, strict=False) if out else []
        rows = [rows] if isinstance(rows, dict) else rows
        procs = [(r["ProcessId"], r["ParentProcessId"], (r["Name"] or "").lower(), r.get("CommandLine") or "") for r in rows]
    else:
        out = subprocess.run(["ps", "-eo", "pid=,ppid=,comm=,args="], capture_output=True, text=True).stdout
        procs = []
        for line in out.splitlines():
            parts = line.split(None, 3)
            if len(parts) == 4:
                procs.append((int(parts[0]), int(parts[1]), os.path.basename(parts[2]).lower(), parts[3]))
    # This process and everything that started it (uv run, a venv's python.exe launcher...).
    parent = {pid: ppid for pid, ppid, _, _ in procs}
    me, pid = set(), os.getpid()
    while pid and pid not in me:
        me.add(pid)
        pid = parent.get(pid)
    found = []
    suite_names = [s.lower() for s in SUITES]
    for pid, _, name, cmd in procs:
        if pid in me:
            continue
        low = cmd.lower().replace("/", "\\")
        if name.startswith(("msedgedriver", "chromedriver")):
            found.append((pid, name, "WebDriver"))
        elif name.startswith(("msedge", "chrome")) and "--enable-automation" in low and "--type=" not in low:
            found.append((pid, name, "test browser"))
        elif name.startswith("python") and (str(HERE).lower() in low or any(s in low for s in suite_names + ["run_all.py"])):
            found.append((pid, name, "browser suite" if "run_all.py" not in low else "another run_all"))
    return found


def kill(pids):
    for pid in pids:
        if os.name == "nt":
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(pid)], capture_output=True)
        else:
            try:
                os.kill(pid, signal.SIGKILL)
            except OSError:
                pass


def job():
    """A Windows job object that closes every process in it when run_all exits, even if killed."""
    if os.name != "nt":
        return None
    try:
        import win32api
        import win32con
        import win32job
    except ImportError:
        return None
    handle = win32job.CreateJobObject(None, "")
    info = win32job.QueryInformationJobObject(handle, win32job.JobObjectExtendedLimitInformation)
    info["BasicLimitInformation"]["LimitFlags"] |= win32job.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    win32job.SetInformationJobObject(handle, win32job.JobObjectExtendedLimitInformation, info)
    return handle, win32api, win32con, win32job


def main():
    if "--clean" in sys.argv:
        found = leftovers()
        kill([pid for pid, _, _ in found])
        print(f"Stopped {len(found)} leftover process{'es' if len(found) != 1 else ''}." if found else "Nothing to stop.")
        return
    found = leftovers()
    if found:
        print("Not starting: a previous browser-test run is still running:")
        for pid, name, what in found:
            print(f"  {what}: {name} (PID {pid})")
        print("Wait for it to finish, or stop it with:  python tests/browser/run_all.py --clean")
        sys.exit(2)

    limit = float(option("timeout-minutes", os.environ.get("FROGBOT_SUITE_TIMEOUT", "20"))) * 60
    only = option("only")
    suites = [s.strip() for s in only.split(",")] if only else SUITES
    args = [a for a in sys.argv[1:] if a in ("--skip-live",)]
    summary = []
    known_seen = []
    jobs = job()
    current = {}

    def shut_down():
        """Stop the running suite, then anything of a suite's that outlived it."""
        proc = current.pop("proc", None)
        if proc is not None:
            stop(proc)
        kill([pid for pid, _, _ in leftovers()])

    def stopped(signum, frame):
        sys.exit(128 + signum)  # through finally and atexit, so the suite is shut down

    atexit.register(shut_down)
    for name in ("SIGTERM", "SIGBREAK", "SIGINT"):
        if hasattr(signal, name):
            signal.signal(getattr(signal, name), stopped)

    for suite in suites:
        print(f"\n===== {suite} =====", flush=True)
        started = time.time()
        proc = subprocess.Popen(
            [sys.executable, str(HERE / suite), *args],
            cwd=HERE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace",
            creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0,
        )
        current["proc"] = proc
        if jobs:
            handle, win32api, win32con, win32job = jobs
            try:
                ph = win32api.OpenProcess(win32con.PROCESS_SET_QUOTA | win32con.PROCESS_TERMINATE, False, proc.pid)
                win32job.AssignProcessToJobObject(handle, ph)
            except Exception:
                pass  # the clean-up after the suite still applies
        timed_out = threading.Event()

        timer = threading.Timer(limit, lambda: (timed_out.set(), stop(proc)))
        timer.daemon = True
        timer.start()
        counts, known = None, 0
        for line in proc.stdout:
            if line.startswith("FAIL ") and any(k.search(line) for k in KNOWN_ISSUES):
                known += 1
                known_seen.append(line.strip())
                print("KNOWN " + line[5:], end="", flush=True)
                continue
            # Selenium and the browser can be chatty; keep the suite's own lines.
            if line.startswith(("PASS ", "FAIL ", "SKIP ", "     ", "Traceback", "  File", "    ")) or re.match(r"^\d+ passed", line) or "Error" in line or "Exception" in line:
                print(line, end="", flush=True)
            m = re.match(r"^(\d+) passed, (\d+) failed, (\d+) skipped", line)
            if m:
                counts = tuple(int(x) for x in m.groups())
        proc.wait()
        timer.cancel()
        shut_down()  # its drivers and browsers too, if anything outlived it
        if timed_out.is_set():
            print(f"FAIL {suite}: stopped after the {limit / 60:g}-minute time limit", flush=True)
        summary.append((suite, counts, known, proc.returncode, time.time() - started, timed_out.is_set()))

    print("\n===== Summary =====")
    failed = False
    for suite, counts, known, code, seconds, timed_out in summary:
        if timed_out:
            failed = True
            done = f", {counts[0]} passed before that" if counts else ""
            print(f"{suite:<24} timed out after {limit / 60:g} minutes{done}")
            continue
        if counts is None:
            failed = True
            print(f"{suite:<24} did not finish (exit {code})")
            continue
        passed, fails, skipped = counts
        new_fails = fails - known
        # A suite that crashed still prints its counts on the way out, with no failures among
        # them; its exit code says so. (A suite with only known failures also exits 1.)
        if code != 0 and fails == 0:
            failed = True
            print(f"{suite:<24} stopped early (exit {code}) after {passed} passed  ({seconds:.0f}s)")
            continue
        failed = failed or new_fails > 0
        extra = f"  {known} known" if known else ""
        print(f"{suite:<24} {passed:>3} passed  {new_fails:>3} failed  {skipped:>3} skipped{extra}  ({seconds:.0f}s)")
    if known_seen:
        print("\nKnown issues seen (expected, see the README):")
        for line in known_seen:
            print("  " + line)
    print("\nResult: " + ("FAILED (something new broke)" if failed else "OK" + (" (with known issues only)" if known_seen else "")))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
