#!/usr/bin/env python3
"""Add a Powder Highway Radio episode: re-encode to a small MP3, encrypt it with the family key, write radio/epN-<hash>.bin.

  python3 tools/radio.py PASSWORD N INPUT_AUDIO [--data path/to/data.js] [--kbps 64]

- Re-encodes to mono MP3 (64 kbps by default: about 14 MB for 30 minutes of talk). MP3 plays on iPhone, Android and desktop.
- Encrypts with the same key as the app's content (PBKDF2-SHA256 from the password and the salt in js/data.enc.js,
  then AES-256-GCM). File layout: 12-byte IV, then ciphertext. The app decrypts it in the browser.
- The file name carries a content hash, so a re-made episode never collides with a copy saved on someone's phone.
- With --data, updates that episode's file/bytes/secs in the (unencrypted, never committed) data.js; then re-run
  tools/crypt.py encrypt so the app picks it up. Prints the old file name if one was replaced (git rm it).
"""
import base64, hashlib, json, os, re, subprocess, sys, tempfile
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from crypt import key as derive  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def enc_blob():
    src = open(os.path.join(ROOT, "js", "data.enc.js"), encoding="utf-8").read()
    return json.loads(re.search(r"window\.PH_ENC\s*=\s*(\{.*\});", src, re.S).group(1))


def main():
    args = sys.argv[1:]
    data_path, kbps = None, 64
    if "--data" in args:
        i = args.index("--data"); data_path = args[i + 1]; del args[i:i + 2]
    if "--kbps" in args:
        i = args.index("--kbps"); kbps = int(args[i + 1]); del args[i:i + 2]
    pw, n, src = args[0], int(args[1]), args[2]

    with tempfile.TemporaryDirectory() as tmp:
        mp3 = os.path.join(tmp, "ep.mp3")
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", src, "-vn", "-map_metadata", "-1",
                        "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "%dk" % kbps, mp3], check=True)
        secs = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3],
                                    check=True, capture_output=True, text=True).stdout.strip())
        audio = open(mp3, "rb").read()

    blob = enc_blob()
    k = derive(pw.lower(), base64.b64decode(blob["salt"]), blob["iter"])
    iv = os.urandom(12)
    out = iv + AESGCM(k).encrypt(iv, audio, None)
    name = "radio/ep%d-%s.bin" % (n, hashlib.sha256(out).hexdigest()[:8])
    os.makedirs(os.path.join(ROOT, "radio"), exist_ok=True)
    open(os.path.join(ROOT, name), "wb").write(out)
    info = {"n": n, "file": name, "bytes": len(out), "secs": round(secs)}

    if data_path:
        js = open(data_path, encoding="utf-8").read()
        lo = js.index("var RADIO = ["); hi = js.index("];", lo)
        pat = re.compile(r"\{ n: %d, .*?file: (null|\"[^\"]*\"), bytes: (null|\d+), secs: (null|\d+)" % n, re.S)
        m = pat.search(js, lo, hi)
        if not m or "{ n: " in js[m.start() + 2:m.start(1)]:
            sys.exit("Episode %d not found in %s" % (n, data_path))
        old = None if m.group(1) == "null" else m.group(1).strip('"')
        new = 'file: "%s", bytes: %d, secs: %d' % (name, info["bytes"], info["secs"])
        a = m.start(1) - len("file: ")
        js = js[:a] + new + js[m.end(3):]
        open(data_path, "w", encoding="utf-8").write(js)
        if old and old != name:
            info["replaced"] = old
    print(json.dumps(info))


if __name__ == "__main__":
    main()
