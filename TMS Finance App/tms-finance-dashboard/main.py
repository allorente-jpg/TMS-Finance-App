"""
main.py — Application entry point.

Desktop only: python3 main.py
    Launches pywebview window with the JS API bridge.
"""
import sys
from pathlib import Path

# Resolve base directory (works both from source and PyInstaller frozen bundle)
BASE_DIR = Path(sys._MEIPASS) if getattr(sys, "frozen", False) else Path(__file__).parent

# Ensure utils/api packages are importable when running from a different cwd
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))


def run_desktop() -> None:
    """pywebview window with JS API bridge."""
    from utils.config_manager import init_config
    from api.data_api import API
    import webview

    init_config(BASE_DIR / "config")
    api = API()
    webview.create_window(
        title="TMS Financial Analytics",
        url=str(BASE_DIR / "ui" / "index.html"),
        js_api=api,
        width=1440,
        height=900,
        min_size=(1100, 700),
        resizable=True,
    )
    webview.start(debug=False)


if __name__ == "__main__":
    run_desktop()
