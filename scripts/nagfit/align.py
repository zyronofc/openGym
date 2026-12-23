#!/usr/bin/env python3
"""zipalign with 16 KB pages for the native libraries (Android 15+ phones), 4 bytes for the rest."""
import struct, sys, zipfile
src, dst = sys.argv[1:3]
with zipfile.ZipFile(src) as zi, zipfile.ZipFile(dst, 'w') as zo:
    for i in zi.infolist():
        data = zi.read(i)
        o = zipfile.ZipInfo(i.filename, (2020, 1, 1, 0, 0, 0)); o.compress_type = i.compress_type; o.external_attr = 0o644 << 16
        if i.compress_type == 0:
            n = 16384 if i.filename.endswith('.so') else 4
            start = zo.fp.tell() + 30 + len(i.filename.encode()) + 6      # 6: the field's own header and value
            o.extra = struct.pack('<HHH', 0xd935, 2 + (-start) % n, n) + b'\0' * ((-start) % n)
        zo.writestr(o, data, compresslevel=9)
