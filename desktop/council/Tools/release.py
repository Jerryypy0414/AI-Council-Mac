"""Local release audit and packaging. Never copy home directories or client binaries."""
import sys,subprocess,zipfile,plistlib,tempfile
from pathlib import Path
app=Path(sys.argv[1]); archive=Path(sys.argv[2])
if not __debug__:
    raise RuntimeError('Release checks require Python assertions to be enabled')
root=app/'Contents'
binary=root/'MacOS'/'AI Council'
names={'Info.plist','MacOS/AI Council','_CodeSignature/CodeResources','Resources/Council.icns',
       'Resources/deepseek.yml','Resources/ConnectQwen.command','Resources/LICENSE','Resources/Notices.txt',
       'Resources/Site/index.html','Resources/Site/council.js','Resources/Site/council.css'}
rooms=('oak','sakura','riviera','alpine','nocturne','orbit')
names.update('Resources/Site/rooms/'+room+'.jpg' for room in rooms)
names.update('Resources/Site/vistas/'+room+'.png' for room in rooms)
names.update('Resources/Site/vistas/sakura-'+season+'.jpg' for season in ('spring','summer','autumn','winter'))
actual=set()
for f in root.rglob('*'):
    assert not f.is_symlink(), 'Unexpected link in app'
    if not f.is_file():continue
    name=str(f.relative_to(root))
    actual.add(name)
    data=f.read_bytes()
    assert all(token not in data for token in [str(Path.home()).encode(),b'/.codex/auth.json',b'/.claude/settings.json.bak',b'local-council-check',b'contract-b',b'BEGIN PRIVATE KEY']), 'Development or private data in '+name
assert actual==names,'Unexpected bundle contents '+str(actual^names)
assert plistlib.loads((root/'Info.plist').read_bytes())['CFBundleIdentifier']=='local.aicouncil.mac'
assert set(subprocess.check_output(['lipo','-archs',str(binary)],text=True).split())=={'arm64'}
subprocess.run(['ditto','-c','-k','--norsrc','--noextattr','--noqtn','--keepParent',str(app),str(archive)],check=True)
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    assert all(f.startswith('AI Council.app/') and '..' not in f.split('/') for f in z.namelist())
    assert {f for f in z.namelist() if not f.endswith('/')}=={'AI Council.app/Contents/'+n for n in names}
with tempfile.TemporaryDirectory(dir=str(archive.parent)) as folder:
    subprocess.run(['ditto','-xk',str(archive),folder],check=True)
    check=Path(folder)/'AI Council.app'
    subprocess.run(['codesign','--verify','--strict','--deep',str(check)],check=True)
    subprocess.run([str(check/'Contents'/'MacOS'/'AI Council'),'--check-installation'],check=True)
    for n in names:assert (check/'Contents'/n).read_bytes()==(root/n).read_bytes()
print('Verified Apple silicon binary, clean resource list, archive integrity and extracted code signature')
