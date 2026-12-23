"""Assemble l'application en un seul fichier HTML (aperçu de test sans serveur).
Usage : python3 tools/bundle.py <sortie.html>
La version publiée sur GitHub Pages n'utilise pas ce fichier : elle sert les modules tels quels."""
import re, sys, base64, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
ORDER = ["util", "calc", "brand", "db", "store", "backup", "model", "ui", "views", "app"]

exports = {}
srcs = {}
for m in ORDER:
    s = (ROOT / "js" / f"{m}.js").read_text()
    srcs[m] = s
    names = re.findall(r"^export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)", s, re.M)
    for grp in re.findall(r"^export\s*\{([^}]*)\}", s, re.M):
        names += [x.strip().split(" as ")[-1] for x in grp.split(",") if x.strip()]
    exports[m] = names

out = []
for m in ORDER:
    s = srcs[m]
    pre = []
    for imp in re.finditer(r"^import\s+(.*?)\s+from\s+\"\./(\w+)\.js\";\s*$", s, re.M | re.S):
        spec, mod = imp.group(1), imp.group(2)
        star = re.match(r"\*\s+as\s+(\w+)", spec)
        if star:
            pre.append(f"const {star.group(1)} = {{ {', '.join(exports[mod])} }};")
        else:
            for part in re.search(r"\{(.*)\}", spec, re.S).group(1).split(","):
                part = part.strip()
                if " as " in part:
                    a, b = [x.strip() for x in part.split(" as ")]
                    pre.append(f"const {b} = {a};")
    s = re.sub(r"^import\s+.*?from\s+\"\./\w+\.js\";\s*$", "", s, flags=re.M | re.S)
    s = re.sub(r"^export\s*\{[^}]*\};?\s*$", "", s, flags=re.M)
    s = re.sub(r"^export\s+", "", s, flags=re.M)
    out.append(f"// ===== {m}.js =====\n" + "\n".join(pre) + "\n" + s)

js = "\n".join(out)
css = (ROOT / "css" / "app.css").read_text()
font = base64.b64encode((ROOT / "fonts" / "Lora-Variable.ttf").read_bytes()).decode()
css = css.replace('url("../fonts/Lora-Variable.ttf")', f'url("data:font/ttf;base64,{font}")')
icon = base64.b64encode((ROOT / "icons" / "icon-192.png").read_bytes()).decode()
html = (ROOT / "index.html").read_text()
html = html.replace('<link rel="stylesheet" href="css/app.css">', f"<style>{css}</style>")
html = re.sub(r'<link rel="manifest"[^>]*>\n?', "", html)
html = re.sub(r'<link rel="(icon|apple-touch-icon)"[^>]*>', f'<link rel="icon" href="data:image/png;base64,{icon}">', html, count=1)
html = re.sub(r'<link rel="apple-touch-icon"[^>]*>\n?', "", html)
html = re.sub(r'<!-- Écrans de démarrage[^>]*-->\n?|<link rel="apple-touch-startup-image"[^>]*>\n?', "", html)
html = html.replace('<script type="module" src="js/app.js"></script>', f"<script>window.CG_PREVIEW = true;</script>\n<script type=\"module\">\n{js}\n</script>")
if "--artifact" in sys.argv:
    # Le service d'aperçu ajoute lui-même <!doctype>, <html>, <head> et <body>.
    head = re.search(r"<head>(.*)</head>", html, re.S).group(1)
    head = re.sub(r'<meta (charset|name="viewport")[^>]*>\n?', "", head)
    body = re.search(r"<body>(.*)</body>", html, re.S).group(1)
    html = head.strip() + "\n" + body.strip() + "\n"
pathlib.Path(sys.argv[1]).write_text(html)
print(sys.argv[1], round(len(html) / 1024), "Ko")
