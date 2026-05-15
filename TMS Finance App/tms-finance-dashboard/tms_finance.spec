# -*- mode: python ; coding: utf-8 -*-
"""
PyInstaller spec for TMS Financial Analytics — macOS .app bundle.

Build command (from project root):
    pyinstaller tms_finance.spec

Output: dist/TMS Finance.app
"""

import sys
from pathlib import Path

block_cipher = None

# ─── Data files to bundle ────────────────────────────────────────────────────
datas = [
    # HTML/CSS/JS frontend
    ('ui', 'ui'),
    # Default JSON config files
    ('config', 'config'),
]

# ─── Hidden imports pywebview + pandas + plotly need ─────────────────────────
hiddenimports = [
    # pywebview (macOS WebKit backend)
    'webview',
    'webview.platforms.cocoa',
    # pandas
    'pandas',
    'pandas._libs.tslibs.np_datetime',
    'pandas._libs.tslibs.nattype',
    'pandas._libs.tslibs.timedeltas',
    'pandas._libs.skiplist',
    # kaleido (if used for image export)
    'kaleido',
    # stdlib
    'pkg_resources.extern',
]

a = Analysis(
    ['main.py'],
    pathex=['.'],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=['tkinter', 'matplotlib', 'scipy', 'notebook', 'IPython'],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='TMS Finance',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=False,      # No terminal window on macOS
    disable_windowed_traceback=False,
    argv_emulation=True,
    codesign_identity=None,
    entitlements_file=None,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.zipfiles,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name='TMS Finance',
)

# ─── macOS .app bundle ───────────────────────────────────────────────────────
app = BUNDLE(
    coll,
    name='TMS Finance.app',
    icon=None,          # Set to 'assets/icon.icns' when available
    bundle_identifier='com.tms.finance',
    info_plist={
        'CFBundleShortVersionString': '1.0.0',
        'CFBundleVersion':            '1',
        'NSHighResolutionCapable':    True,
        'LSUIElement':                False,
    },
)
