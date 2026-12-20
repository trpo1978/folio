"""Bundle all assets locally. No build required for end users."""
from pathlib import Path
import json
import os

os.chdir(Path(__file__).parent)
def read(name):
    return Path(name).read_text(encoding="utf-8")

profile = json.dumps(json.loads(read("defaults.json")),indent=2).replace("<","\\u003c")
tables=json.dumps(json.loads(read('abbreviations.json')),ensure_ascii=False).replace('<',r'\u003c')
core = "'use strict';\nconst profile = "+profile+";\n"+read("engine.js")+"\n"+read("recognition.js")+"\n"+read("letter.js")+"\n"+read("citation.js")+"\n"+"const abbreviations="+tables+";\n"+read("correct.js")
page = read("index.html").replace("__CSS__",read("style.css"))
html=page.replace("__CODE__",core+"\n"+read("progress.js")+"\n"+read("correction-ui.js")+"\n"+read("app.js"))
Path("Folio.html").write_text(html,encoding="utf-8")
# GitHub Pages serves the site from docs/index.html.
Path("../docs").mkdir(exist_ok=True)
Path("../docs/index.html").write_text(html,encoding="utf-8")