#!/usr/bin/env python3
"""Builds NagFit's APK from a decoded openGym APK and this repository's phone web build.

  java -jar apktool.jar d -s -o dec openGym-1.4.7.apk          # the official release, checksum verified
  (cd frontend && VITE_MOBILE=1 npx vite build && node ../scripts/catalogue/stage-media.mjs dist)
  scripts/nagfit/build-voice.sh ... voice                      # the trainer's voice and ears
  python3 scripts/nagfit/repack.py dec frontend/dist voice
  java -jar apktool.jar b dec -o nagfit.apk                    # then zipalign and apksigner

The native code is openGym's, unchanged, plus one plugin of our own (voice/com/nagfit/ear). With the Android SDK at hand, the ordinary Gradle build
works as well: set applicationId to com.nagfit.app and copy the resources this script writes.
"""
import glob, io, json, os, re, shutil, sys
import cairosvg
from PIL import Image

dec, dist, voice = sys.argv[1:4]
OLD, NEW = 'ch.duartesantos.opengym', 'com.nagfit.app'
BG = '#0b3fae'
BELL = '''<circle cx="50" cy="12" r="6" fill="#d97f00"/>
<path d="M50 14C27 14 22 33 21 52C20.5 66 16 71 11 77Q10 82 16 82H84Q90 82 89 77C84 71 79.5 66 79 52C78 33 73 14 50 14Z" fill="#ffb224"/>
<path d="M40 86Q50 98 60 86Z" fill="#d97f00"/><circle cx="39" cy="48" r="5" fill="#231300"/><circle cx="61" cy="48" r="5" fill="#231300"/>
<path d="M30.500 36.500L46 42.500M69.500 36.500L54 42.500M39 68Q50 60 61 68" stroke="#231300" stroke-width="4.8" stroke-linecap="round" fill="none"/>'''
def svg(w, h, size, bg=None, shape=None):
    k = size / 100
    back = '' if not bg else (f'<circle cx="{w/2}" cy="{h/2}" r="{w/2}" fill="{bg}"/>' if shape == 'round' else f'<rect width="{w}" height="{h}" rx="{w*.2 if shape else 0}" fill="{bg}"/>')
    s = f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}">{back}<g transform="translate({w/2-50*k} {h/2-51*k}) scale({k})">{BELL}</g></svg>'
    return cairosvg.svg2png(bytestring=s.encode())
def read(p): return open(os.path.join(dec, p), encoding='utf-8').read()
def write(p, s): open(os.path.join(dec, p), 'w', encoding='utf-8').write(s)

# --- icons and splash: the bell, on each picker colour
for f in glob.glob(f'{dec}/res/mipmap-*dpi/ic_launcher*.png'):
    n = os.path.basename(f)[:-4]
    w, h = Image.open(f).size
    if n.endswith('_background'): continue
    variant = re.sub(r'^ic_launcher_?|_?(round|foreground)$', '', n)
    m = re.search(rf'name="ic_launcher_{variant}_background">(#\w+)<', read('res/values/colors.xml')) if variant else None
    bg = '#' + m[1][-6:] if m else BG
    if n.endswith('_foreground'): data = svg(w, h, w * .80)
    else: data = svg(w, h, w * .66, bg, 'round' if n.endswith('round') else 'sq')
    open(f, 'wb').write(data)
for f in glob.glob(f'{dec}/res/drawable*/splash.png'):
    w, h = Image.open(f).size
    Image.open(io.BytesIO(svg(w, h, min(w, h) * .3, '#050b18'))).convert('RGB').save(f)
for n in ('ic_launcher', 'ic_launcher_round'):
    p = f'res/mipmap-anydpi-v26/{n}.xml'; s = read(p)
    s = re.sub(r'<background>.*?</background>', '<background android:drawable="@color/nagfit_icon_background" />', s, flags=re.S)
    write(p, s)
write('res/values/colors.xml', read('res/values/colors.xml').replace('</resources>', f'    <color name="nagfit_icon_background">{BG}</color>\n</resources>'))
SIL = 'M50,6a6,6 0,0 1,6 6l-0.500,2.500C73.500,17 78,34 79,52C79.500,66 84,71 89,77Q90,82 84,82H16Q10,82 11,77C16,71 20.500,66 21,52C22,34 26.500,17 44.500,14.500L44,12a6,6 0,0 1,6 -6zM40,86H60Q50,98 40,86z'
FACE = 'M30.500,34l15.500,6v5l-15.500,-6zM69.500,34l-15.500,6v5l15.500,-6zM39,51a4.500,4.500 0,1 0,0.010 0zM61,51a4.500,4.500 0,1 0,0.010 0z'
def vec(dp, vp, scale, dx): return f'''<?xml version="1.0" encoding="utf-8"?>
<vector android:height="{dp}dip" android:width="{dp}dip" android:viewportWidth="{vp}" android:viewportHeight="{vp}"
  xmlns:android="http://schemas.android.com/apk/res/android">
    <group android:scaleX="{scale}" android:scaleY="{scale}" android:translateX="{dx}" android:translateY="{dx}">
        <path android:fillColor="#ffffffff" android:fillType="evenOdd" android:pathData="{SIL}{FACE}" />
    </group>
</vector>
'''
write('res/drawable/ic_stat_nag.xml', vec(24.0, 100.0, 0.96, 1))
write('res/drawable/ic_launcher_monochrome.xml', vec(108.0, 100.0, 0.5, 25))

# --- its own app: id, name, no self-update, no claim on opengym.ch's links
m = read('AndroidManifest.xml')
m = m.replace(f'package="{OLD}"', f'package="{NEW}"').replace(f'{OLD}.DYNAMIC_RECEIVER', f'{NEW}.DYNAMIC_RECEIVER')
m = re.sub(rf'android:authorities="{re.escape(OLD)}\.', f'android:authorities="{NEW}.', m)
m = re.sub(r'\s*<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"/>', '', m)
m = re.sub(r'\s*<intent-filter(?: [^>]*)?>(?:(?!</intent-filter>).)*?opengym\.ch(?:(?!</intent-filter>).)*?</intent-filter>', '', m, flags=re.S)
assert 'opengym.ch' not in m and 'REQUEST_INSTALL' not in m
write('AndroidManifest.xml', m)
for p in glob.glob(f'{dec}/res/values*/strings.xml'):
    s = open(p, encoding='utf-8').read()
    s = s.replace(f'>{OLD}<', f'>{NEW}<').replace('openGym', 'NagFit')
    open(p, 'w', encoding='utf-8').write(s)
y = read('apktool.yml')
y = re.sub(r'versionCode: \d+', 'versionCode: 2', y); y = re.sub(r'versionName: .*', 'versionName: 1.1', y)
y = y.replace('doNotCompress:\n', 'doNotCompress:\n- mp4\n- onnx\n')
write('apktool.yml', y)
c = json.loads(read('assets/capacitor.config.json'))
c.update(appId=NEW, appName='NagFit')
c['plugins']['LocalNotifications'] = {'smallIcon': 'ic_stat_nag', 'iconColor': '#FFB224'}
write('assets/capacitor.config.json', json.dumps(c, indent='\t'))

# --- the trainer's voice engine: its code as one more dex, its libraries (64-bit phones), its models
nth = len(glob.glob(f'{dec}/classes*.dex')) + 1
shutil.copy(f'{voice}/classes.dex', f'{dec}/classes{nth}.dex')
for f in glob.glob(f'{voice}/lib/arm64-v8a/*.so'): shutil.copy(f, f'{dec}/lib/arm64-v8a/')
shutil.copytree(f'{voice}/nag', f'{dec}/assets/nag')
pl = json.loads(read('assets/capacitor.plugins.json'))
pl.append({'pkg': 'nagfit-ear', 'classpath': 'com.nagfit.ear.NagEarPlugin'})
write('assets/capacitor.plugins.json', json.dumps(pl, indent='\t'))

# --- the web build. openGym's own higher-resolution media go: a fork may only carry the 180 px ones.
pub = f'{dec}/assets/public'
keep = {f: open(f'{pub}/{f}', 'rb').read() for f in ('cordova.js', 'cordova_plugins.js') if os.path.exists(f'{pub}/{f}')}
shutil.rmtree(pub); shutil.copytree(dist, pub)
for f, b in keep.items(): open(f'{pub}/{f}', 'wb').write(b)
shutil.rmtree(f'{dec}/assets/dexopt', ignore_errors=False) if '--drop-profile' in sys.argv else None
print('ready:', NEW)
