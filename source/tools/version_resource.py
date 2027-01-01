"""Add the version details (name, version) to the Windows resource object of the launcher.

Without them Windows leaves the program out of the "Open with" menu, although it is registered.
Usage: python version_resource.py TEMPLATE.syso OUT.syso VERSION
"""
import json, pathlib, re, struct, sys

NAME = 'רושם'
HEBREW, UNICODE = 0x040D, 1200
RT_VERSION = 16
HEADER, SECTION = '<HHIIIHH', '<8sIIIIIIHHI'


def pad(data):
    return data + b'\0' * (-len(data) % 4)


def node(key, value=b'', children=(), text=False):
    """One block of a VERSIONINFO tree. The length of a text value is counted in characters."""
    data = pad(b'\0' * 6 + (key + '\0').encode('utf-16le')) + value
    for child in children:
        data = pad(data) + child
    return struct.pack('<HHH', len(data), len(value) // 2 if text else len(value), text) + data[6:]


def version_info(version):
    numbers = ([int(n) for n in re.match(r'\d+(?:\.\d+)*', version)[0].split('.')] + [0] * 4)[:4]
    high, low = numbers[0] << 16 | numbers[1], numbers[2] << 16 | numbers[3]
    fixed = struct.pack('<13I', 0xFEEF04BD, 0x10000, high, low, high, low, 0x3F, 0, 0x40004, 1, 0, 0, 0)
    strings = {'FileDescription': NAME, 'ProductName': NAME, 'FileVersion': version,
               'ProductVersion': version, 'InternalName': 'Ktavya', 'OriginalFilename': 'Ktavya.exe'}
    table = node(f'{HEBREW:04X}{UNICODE:04X}', text=True, children=[
        node(k, (v + '\0').encode('utf-16le'), text=True) for k, v in strings.items()])
    return node('VS_VERSION_INFO', fixed, [
        node('StringFileInfo', children=[table], text=True),
        node('VarFileInfo', children=[node('Translation', struct.pack('<HH', HEBREW, UNICODE))], text=True)])


def read_object(raw):
    """The resources of a COFF object with one .rsrc section: {(type, id, language): bytes}."""
    machine, sections, *_ = struct.unpack_from(HEADER, raw)
    name, _, _, size, start, *_ = struct.unpack_from(SECTION, raw, 20)
    assert machine == 0x8664 and sections == 1 and name.rstrip(b'\0') == b'.rsrc'
    data, found = raw[start:start + size], {}

    def walk(at, ids=()):
        named, count = struct.unpack_from('<HH', data, at + 12)
        assert named == 0
        for i in range(count):
            key, to = struct.unpack_from('<II', data, at + 16 + i * 8)
            if to & 0x80000000:
                walk(to & 0x7FFFFFFF, ids + (key,))
            else:
                offset, length = struct.unpack_from('<II', data, to)
                found[ids + (key,)] = data[offset:offset + length]
    walk(0)
    return found


def write_object(resources):
    tree = {}
    for (kind, rid, lang), payload in sorted(resources.items()):
        tree.setdefault(kind, {}).setdefault(rid, {})[lang] = payload
    tables = [tree, *tree.values(), *(ids for kind in tree.values() for ids in kind.values())]
    at, place = 0, {}
    for table in tables:
        place[id(table)] = at
        at += 16 + 8 * len(table)
    entries, payloads, fields, body = bytearray(), bytearray(), [], bytearray()
    first = at + 16 * len(resources)
    first += -first % 8
    for table in tables:
        body += struct.pack('<IIHHHH', 0, 0, 0, 0, 0, len(table))
        for key, value in table.items():
            if isinstance(value, dict):
                body += struct.pack('<II', key, place[id(value)] | 0x80000000)
                continue
            fields.append(at + len(entries))
            body += struct.pack('<II', key, fields[-1])
            entries += struct.pack('<IIII', first + len(payloads), len(value), 0, 0)
            payloads += value + b'\0' * (-len(value) % 8)
    body += entries
    body += b'\0' * (first - len(body)) + payloads
    relocations = b''.join(struct.pack('<IIH', f, 0, 3) for f in fields)  # IMAGE_REL_AMD64_ADDR32NB
    end = 60 + len(body)
    symbol = struct.pack('<8sIHHBB', b'.rsrc', 0, 1, 0, 3, 0)
    return (struct.pack(HEADER, 0x8664, 1, 0, end + len(relocations), 1, 0, 0)
            + struct.pack(SECTION, b'.rsrc', 0, 0, len(body), 60, end, 0, len(fields), 0, 0x40000040)
            + body + relocations + symbol + struct.pack('<I', 4))


def add_version(template, out, version):
    resources = {k: v for k, v in read_object(template.read_bytes()).items() if k[0] != RT_VERSION}
    resources[RT_VERSION, 1, HEBREW] = version_info(version)
    out.write_bytes(write_object(resources))


def details(raw):
    """The text fields of a built object or program, as they are stored in it."""
    found = {}
    for key in ('FileDescription', 'ProductName', 'FileVersion', 'ProductVersion'):
        mark = (key + '\0').encode('utf-16le')
        at = raw.find(mark)
        if at >= 0:
            # Padding comes before the value, which ends with a zero character.
            text = raw[at + len(mark):at + len(mark) + 200].decode('utf-16le', 'replace')
            found[key] = text.lstrip('\0').split('\0')[0]
    return found


if __name__ == '__main__':
    template, out = map(pathlib.Path, sys.argv[1:3])
    add_version(template, out, sys.argv[3])
    before, after = read_object(template.read_bytes()), read_object(out.read_bytes())
    print(json.dumps({'details': details(out.read_bytes()), 'kept': all(after.get(k) == v for k, v in before.items()),
                      'added': len(after) - len(before)}))
