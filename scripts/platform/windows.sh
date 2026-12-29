#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
export COPYFILE_DISABLE=1
bash scripts/platform/node-runtime.sh win-x64
root="$PWD/tmp/release"
runtime="$root/node-v24.24.0-win-x64"
out="$(mktemp -d "$root/windows.XXXXXXXX")"
mkdir -p output/packages
package="$out/Fandadao-1.1.1-Windows-x64.exe"
cp -R "$root/runtime/" "$out/"
cp "$runtime/node.exe" "$out/node.exe"
cp "$runtime/LICENSE" "$out/LICENSE-node.txt"
node scripts/platform/ico.mjs "$out/dine.ico"
node scripts/platform/wizard.mjs "$out/welcome.bmp"
python3 - "$out" <<'PY'
from pathlib import Path
import sys
root=Path(sys.argv[1])
# Remove only obsolete chunks shipped by an earlier installer. Never glob a user's directory.
with (root/'retired.nsh').open('w') as stream:
    for chunk in ('index-CE696dUZ.js', 'planner-CmOpDRiS.js'):  # 1.1.0
        if not (root/'www'/'assets'/chunk).exists():
            print('Delete "$INSTDIR\\www\\assets\\'+chunk+'"',file=stream)
with (root/'cleanup.nsh').open('w') as stream:
    for appdir in [root/'www',root/'data']:
        paths=[appdir,*appdir.rglob('*')]
        for path in sorted(paths,key=lambda p:-len(p.parts)):
            rel=str(path.relative_to(root)).replace('/','\\')
            assert not any(v in rel for v in '"$\n')
            print(('Delete' if path.is_file() else 'RMDir')+' "$INSTDIR\\'+rel+'"',file=stream)
PY
makensis -V2 -INPUTCHARSET UTF8 -DOUT="$out" platform/windows/launcher.nsi
makensis -V2 -INPUTCHARSET UTF8 -DOUT="$out" -DPACKAGE="$package" platform/windows/setup.nsi
7zz t "$package" >"$out/verify.log"
7zz x -y "$package" -o"$out/installed" >>"$out/verify.log"
python3 - "$out" <<'PY'
from pathlib import Path
from hashlib import sha256
import sys,struct
p=Path(sys.argv[1])
files=[p/x for x in ('node.exe','Fandadao.exe','start.cjs','desktop.cjs','LICENSE-node.txt','DATA.md','NOTICES.txt')]
files+=[x for folder in ['www','data'] for x in (p/folder).rglob('*') if x.is_file()]
for src in files:
    dest=p/'installed'/src.relative_to(p)
    assert dest.is_file() and sha256(src.read_bytes()).digest()==sha256(dest.read_bytes()).digest(),dest
data=(p/'installed/node.exe').read_bytes()
assert data[:2]==b'MZ' and struct.unpack_from('<H',data,struct.unpack_from('<I',data,60)[0]+4)[0]==0x8664
print('Verified',len(files),'files and Windows x64 runtime')
PY
file "$package" "$out/installed/Fandadao.exe" "$out/installed/node.exe"
shasum -a 256 "$package"
mv "$package" "$PWD/output/packages/"
printf '%s\n' "$out" > "$root/latest-win"
