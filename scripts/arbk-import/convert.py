"""Convert the ARBK NACE 6910 export into directory rows: lawyers, notaries and companies.

Usage: python3 scripts/arbk-import/convert.py [input.xlsx]
Writes scripts/arbk-import/output/arbk.json and report.json.
Individual lawyers already listed from the OAK register are skipped (no duplicates).
"""
import json, re, sys, unicodedata
from datetime import datetime, timezone
from pathlib import Path
import openpyxl

HERE = Path(__file__).resolve().parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / 'input' / 'ARBK_6910_Aktivitete_Juridike.xlsx'
OAK = HERE.parent / 'lawyer-import' / 'output' / 'lawyers.json'
OUT = HERE / 'output'

CITY_ALIASES = {'Drenas': 'Gllogoc', 'Skenderaj': 'Skënderaj', 'Mitrovicë Veriore': 'Mitrovicë e Veriut'}
REGION = {
  'Prishtinë': ['Prishtinë', 'Podujevë', 'Gllogoc', 'Lipjan', 'Fushë Kosovë', 'Obiliq', 'Novobërdë', 'Graçanicë'],
  'Mitrovicë': ['Mitrovicë', 'Vushtrri', 'Skënderaj', 'Leposaviq', 'Zubin Potok', 'Zveçan', 'Mitrovicë e Veriut'],
  'Pejë': ['Pejë', 'Istog', 'Klinë', 'Deçan', 'Junik'],
  'Gjakovë': ['Gjakovë', 'Rahovec', 'Malishevë'],
  'Prizren': ['Prizren', 'Suharekë', 'Dragash', 'Mamushë'],
  'Ferizaj': ['Ferizaj', 'Kaçanik', 'Shtime', 'Shtërpcë', 'Hani i Elezit'],
  'Gjilan': ['Gjilan', 'Kamenicë', 'Viti', 'Ranillug', 'Partesh', 'Kllokot'],
}
REGION_OF = {m: r for r, ms in REGION.items() for m in ms}

def key(text):
  t = unicodedata.normalize('NFD', text or '')
  t = ''.join(c for c in t if not unicodedata.combining(c)).lower()
  return re.sub(r'[^\w]+|_', ' ', t).strip()

def tokens(text):
  # Loose matching: ARBK and OAK spell the same names with ç/q, dž/xh and similar variations.
  t = key(text).replace('dz', 'xh').replace('q', 'c').replace('gjegj', 'gjergj')
  return {w for w in t.split() if len(w) > 1}

LAWYER_WORDS = {'avokat', 'avokate', 'avokatur', 'avokature', 'avokatura', 'avokatia', 'advokat', 'lawyer'}
NOISE = LAWYER_WORDS | {'b', 'i', 'bi', 'noter', 'notar', 'shpk', 'sh', 'p', 'k', 'veprimtaria', 'juridike'}

def person_names(cell):
  names = []
  for part in (cell or '').split(';'):
    name = re.sub(r'\s*[\(\-].*$', '', part).strip()
    if name and name not in names:
      names.append(name)
  return names

def clean_phone(p):
  p = re.sub(r'[^\d+]', '', p or '')
  if p.startswith('00'): p = '+' + p[2:]
  return [p] if re.fullmatch(r'\+[1-9]\d{7,14}', p) else []

def clean_email(e):
  e = (e or '').strip().lower()
  return [e] if re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', e) and len(e) <= 254 else []

def clean_address(a):
  parts = [p.strip() for p in (a or '').split(',') if p.strip() and p.strip() not in ('-', 'Kosovo')]
  out = []
  for p in parts:
    if p not in out: out.append(p)
  return ', '.join(out) or None

oak = json.loads(OAK.read_text())
oak_tokensets = {frozenset(tokens(x['fullName'])) for x in oak}

def in_oak(name):
  return frozenset(tokens(name)) in oak_tokensets

wb = openpyxl.load_workbook(SRC, read_only=True)
rows = list(wb.active.iter_rows(values_only=True))
head, rows = rows[0], rows[1:]
idx = {h: i for i, h in enumerate(head)}
collected = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')

out, skipped, seen = [], [], {}
for r in rows:
  g = lambda h: r[idx[h]]
  name, short, nui = (g('Name') or '').strip(), g('Legal (short)'), str(g('NUI')).strip()
  city = CITY_ALIASES.get(g('City'), g('City'))
  if city not in REGION_OF:
    raise SystemExit(f'Unknown city {g("City")!r} for NUI {nui}')
  people = person_names(g('Owners')) or person_names(g('Authorized persons'))
  authorized = person_names(g('Authorized persons'))
  name_tokens = tokens(name) - NOISE
  person = next((p for p in sorted(people + authorized, key=lambda p: -len(tokens(p) & tokens(name)))
                 if tokens(p) and tokens(p) <= tokens(name)), None)
  if not person and short == 'B.I.' and tokens(name) & LAWYER_WORDS and len(people) == 1:
    # 'Avokat X' or a bare 'AVOKAT' trade name of a sole proprietor: the owner is the lawyer.
    if not name_tokens or len(name_tokens & tokens(people[0])) >= 1:
      person = people[0]
  is_notary = bool(re.search(r'\bnot[ae]r', name, re.I))
  personal_bi = short == 'B.I.' and person and (name_tokens - tokens(person)) <= {w for w in name_tokens if len(w) <= 2}
  has_lawyer_word = bool(tokens(name) & LAWYER_WORDS)

  if is_notary:
    profession, full = 'notary', person or re.sub(r'(?i)\bnot[ae]r\b|sh\.?p\.?k\.?|b\.?i\.?', '', name).strip()
  elif personal_bi and (has_lawyer_word or in_oak(person)):
    profession, full = 'lawyer', person
  else:
    profession, full = 'law_firm', name

  if profession == 'lawyer' and in_oak(full):
    skipped.append({'nui': nui, 'name': name, 'person': full, 'reason': 'already listed from OAK'})
    continue
  dedupe = (profession, key(full) if profession != 'law_firm' else nui)
  if dedupe in seen:
    skipped.append({'nui': nui, 'name': name, 'reason': f'duplicate of NUI {seen[dedupe]}'})
    continue
  seen[dedupe] = nui
  out.append({
    'profession': profession,
    'fullName': full,
    'legalName': name,
    'legalForm': short,
    'nui': nui,
    'region': REGION_OF[city],
    'municipality': city,
    'sourceCity': g('City'),
    'officeAddress': clean_address(g('Address')),
    'professionalPhones': clean_phone(g('Phone')),
    'professionalEmails': clean_email(g('Email')),
    'registrationStatus': g('Status'),
    'registeredAt': g('Registered'),
    'sourceUrl': g('URL'),
    'collectedAt': collected,
  })

OUT.mkdir(exist_ok=True)
(OUT / 'arbk.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
from collections import Counter
report = {'source': str(SRC.name), 'rows': len(rows), 'import': dict(Counter(x['profession'] for x in out)),
          'skipped': len(skipped), 'skippedRows': skipped}
(OUT / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1))
print(json.dumps({k: v for k, v in report.items() if k != 'skippedRows'}, ensure_ascii=False))
