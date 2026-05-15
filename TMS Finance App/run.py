"""Launch the TMS Finance Dashboard from the project root."""
import subprocess
import sys
from pathlib import Path

subprocess.run(
    [sys.executable, "main.py"],
    cwd=Path(__file__).parent / "tms-finance-dashboard",
    check=True,
)
