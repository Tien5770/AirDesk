"""Build and smoke-test the Windows portable distribution in a clean checkout."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def run(*args: str) -> None:
    subprocess.run(args, cwd=ROOT, check=True)


def smoke_test(executable: Path) -> None:
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        port = listener.getsockname()[1]
    proc = subprocess.Popen(
        [str(executable), '--host', '127.0.0.1', '--port', str(port), '--skip-adb', '--no-eco'],
        cwd=executable.parent, creationflags=subprocess.CREATE_NO_WINDOW,
    )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    base = f'http://127.0.0.1:{port}'
    try:
        deadline = time.monotonic() + 90
        while time.monotonic() < deadline:
            if proc.poll() is not None:
                raise RuntimeError(f'Packaged executable exited early: {proc.returncode}')
            try:
                with opener.open(base + '/api/snapshot', timeout=2) as response:
                    snapshot = json.load(response)
                if 'media' not in snapshot or 'meta' not in snapshot:
                    raise RuntimeError('Invalid packaged API snapshot')
                break
            except (OSError, TimeoutError):
                time.sleep(0.5)
        else:
            raise RuntimeError('Packaged executable did not start within 90 seconds')
        with opener.open(base + '/?compat=1', timeout=5) as response:
            html = response.read().decode('utf-8')
        match = re.search(r'src="(/assets/[^" ]+\.js)"', html)
        if not match:
            raise RuntimeError('Packaged frontend entry not found')
        with opener.open(base + match[1], timeout=5) as response:
            script = response.read().decode('utf-8')
        if 'ad-tablet-compat' not in script or 'ad-safe-display' not in script:
            raise RuntimeError('Packaged frontend does not include compatibility modes')
        print('Packaged EXE smoke test passed: API, HTML and compatibility assets')
    except Exception:
        log = executable.parent / '_internal/backend/.cache/airdesk_tray.log'
        if log.exists():
            print(log.read_text(encoding='utf-8', errors='replace')[-12000:])
        raise
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()


def main() -> None:
    if sys.platform != 'win32':
        raise SystemExit('Build on Windows with Python 3.12 x64')
    version = (ROOT / 'release-version.txt').read_text().strip()
    match = re.fullmatch(r'v(\d+)\.(\d+)\.(\d+)(?:-ipad\.(\d+))?', version)
    if not match:
        raise SystemExit('Invalid release-version.txt')
    numbers = tuple(int(x or 0) for x in match.groups())
    if not (ROOT / 'frontend/dist/index.html').is_file():
        raise SystemExit('Build the frontend first')
    build = ROOT / 'build'
    build.mkdir(exist_ok=True)
    resource = build / 'version_info.txt'
    resource.write_text(f'''VSVersionInfo(
  ffi=FixedFileInfo(filevers={numbers}, prodvers={numbers}, mask=0x3f, flags=0x0, OS=0x40004, fileType=0x1, subtype=0x0, date=(0, 0)),
  kids=[StringFileInfo([StringTable('040904B0', [
    StringStruct('FileDescription', 'AirDesk Windows Companion'),
    StringStruct('FileVersion', '{version[1:]}'),
    StringStruct('ProductName', 'AirDesk iPad compatibility fork'),
    StringStruct('ProductVersion', '{version[1:]}'),
    StringStruct('OriginalFilename', 'AirDesk.exe')
  ])]), VarFileInfo([VarStruct('Translation', [1033, 1200])])]
)''', encoding='utf-8')
    command = [sys.executable, '-m', 'PyInstaller', '--noconfirm', '--clean',
               '--onedir', '--windowed', '--noupx', '--name', 'AirDesk', '--paths', str(ROOT),
               '--distpath', str(ROOT / 'dist'), '--workpath', str(build / 'pyinstaller'), '--specpath', str(build),
               '--version-file', str(resource),
               '--add-data', f'{ROOT / "frontend/dist"}:frontend/dist',
               '--add-data', f'{ROOT / "android-shell/dist/AirDesk.apk"}:android-shell/dist']
    for module in ('winrt', 'comtypes', 'pycaw', 'pystray'):
        command.extend(['--collect-all', module])
    for module in ('uvicorn.logging', 'uvicorn.loops.auto', 'uvicorn.protocols.http.auto',
                   'uvicorn.protocols.websockets.auto', 'uvicorn.lifespan.on'):
        command.extend(['--hidden-import', module])
    command.append(str(ROOT / 'scripts/tray_airdesk.py'))
    run(*command)
    bundle = ROOT / 'dist/AirDesk'
    smoke_test(bundle / 'AirDesk.exe')
    for name in ('LICENSE', 'start_airdesk_ipad.bat'):
        shutil.copy2(ROOT / name, bundle / name)
    commit = os.environ.get('GITHUB_SHA', 'local build')
    (bundle / 'BUILD.txt').write_text(f'AirDesk {version}\nSource: https://github.com/Tien5770/AirDesk\nCommit: {commit}\n', encoding='utf-8')
    frozen = subprocess.check_output([sys.executable, '-m', 'pip', 'freeze'], text=True)
    (bundle / 'build-dependencies.txt').write_text(frozen, encoding='utf-8')
    (bundle / '使用说明.txt').write_text(f'''AirDesk {version} — iPad 兼容版

无需安装 Python 或 Node.js。完整解压 ZIP，保留 AirDesk.exe 旁的 _internal 文件夹。
iPad 使用：先退出旧版 AirDesk，再双击 start_airdesk_ipad.bat。
电脑与 iPad 接入同一局域网，Safari 打开 http://电脑实际IP:18720/?compat=1。
输入电脑托盘菜单中的配对码。可添加到 iPad 主屏幕。
原版效果：/?compat=0；音乐页无动画恢复入口：/?compat=safe。
系统“减弱动态效果”开启时仍会停用部分动画，不会被兼容模式强行覆盖。

直接双击 AirDesk.exe 默认只允许本机访问，适合电脑预览和 Android USB 模式。
升级请解压到新目录；本包不包含个人日志、缓存或配对码，首次运行会重新生成配对码。
本版本未购买代码签名证书。请从本 Fork 的 Release 下载并核对 SHA256SUMS.txt。

原项目：https://github.com/1105355879zzy/AirDesk
本 Fork：https://github.com/Tien5770/AirDesk
GPL-3.0；完整源码见对应发布标签。兼容效果已收到单台 iPad Pro 10.5 英寸的可用反馈，尚未覆盖所有设备。
''', encoding='utf-8-sig')
    release = ROOT / 'release'
    release.mkdir(exist_ok=True)
    archive = release / f'AirDesk-{version}-win64-standalone.zip'
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as output:
        for path in sorted(bundle.rglob('*')):
            relative = path.relative_to(bundle)
            if path.is_file() and '.cache' not in relative.parts and '__pycache__' not in relative.parts:
                output.write(path, relative.as_posix())
    with zipfile.ZipFile(archive) as packaged:
        names = packaged.namelist()
        assert 'AirDesk.exe' in names and 'start_airdesk_ipad.bat' in names
        assert not any('/.cache/' in name for name in names)
        assert packaged.testzip() is None
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (release / 'SHA256SUMS.txt').write_text(f'{digest}  {archive.name}\n', encoding='ascii')
    print(f'Release ready: {archive.name}\nSHA256: {digest}')


if __name__ == '__main__':
    main()
