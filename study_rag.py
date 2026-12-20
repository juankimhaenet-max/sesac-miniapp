"""공개 교재의 문단과 양자화 벡터를 Supabase에 교재별로 보관한다."""
import base64
import hashlib
import math
import re
from pathlib import Path
from langchain_upstage import UpstageEmbeddings
from study_catalogue import BOOKS, book_units
from study_store import StudyError

MODEL = "solar-embedding-1-large"
VERSION = "rag-v1"


def paragraphs(pid):
    rows = []
    for unit in book_units(pid):
        for page in unit["source"]:
            for text in re.split(r"\n\s*\n", page["text"].strip()):
                text = text.strip()
                if text:
                    rows.append(dict(number=len(rows)+1, page=page["page"], text=text, idx=unit["idx"]))
    return rows


def packed(vector):
    factor = 127/max(map(abs, vector))
    return base64.b64encode(bytes(128+round(v*factor) for v in vector)).decode()


def score(query, encoded):
    vec = [n-128 for n in base64.b64decode(encoded)]
    return math.sumprod(query, vec)/math.sqrt(math.sumprod(vec, vec))


def shared(cloud):
    from cloud_store import CloudStore
    return CloudStore(cloud.url.split("/rest/v1/")[0], cloud.headers["apikey"], "instep_public_rag")


def index():
    from web_server import configuration
    from cloud_store import CloudStore
    settings = configuration()
    db = CloudStore(settings["SUPABASE_URL"], settings["SUPABASE_SECRET_KEY"], "instep_public_rag")
    model = UpstageEmbeddings(model=MODEL, api_key=settings["UPSTAGE_API_KEY"], max_retries=1)
    path = Path(__file__).parent/"data"
    path.mkdir(exist_ok=True)
    for pid, book in BOOKS.items():
        rows = paragraphs(pid)
        text = "\n\n".join(row["text"] for row in rows)
        file = path/f"instep_day{book['day']}.txt"
        file.write_bytes(text.encode())
        digest = hashlib.sha256(str(rows).encode()).hexdigest()
        key = "rag."+pid
        if (db.load_workspace(key, VERSION) or {}).get("hash") != digest:
            vectors = model.embed_documents([r["text"] for r in rows])
            for row, vector in zip(rows, vectors, strict=True):
                row["vector"] = packed(vector)
            db.save_workspace(key, VERSION, dict(hash=digest, rows=rows))
        print(file.name, len(rows), flush=True)


if __name__ == "__main__":
    index()

def answer(cloud, pid, idx, scope, question):
    from study_lessons import generate
    from study_store import label, require
    require(pid in BOOKS and scope in ("book", "library", "unit"))
    ids = list(BOOKS) if scope == "library" else [pid]
    rows = shared(cloud).request("GET", "learning_workspaces", {
        "feature": "in.("+",".join("rag."+key for key in ids)+")",
        "signature": "eq."+VERSION, "select": "feature,state"})
    if len(rows) != len(ids):
        raise StudyError("교재 검색 자료를 준비 중이에요. 단원 질문을 이용해 주세요.",503)
    query = UpstageEmbeddings(model=MODEL, max_retries=1).embed_query(question)
    norm = math.sqrt(math.sumprod(query, query))
    query = [n/norm for n in query]
    candidates = []
    for row in rows:
        key = row["feature"][4:]
        for chunk in row["state"]["rows"]:
            if scope == "unit" and chunk["idx"] != idx:
                continue
            similarity = score(query, chunk["vector"])
            candidates.append((similarity, dict(pid=key, title=BOOKS[key]["title"],
                number=chunk["number"], page=chunk["page"], text=chunk["text"])))
    sources = [r for _,r in sorted(candidates, key=lambda item:-item[0])[:5]]
    raw = generate({"source":[dict(text=r['text'],id=i) for i,r in enumerate(sources,1)]},
        '질문에 직접 답하는 문단만 사용해 3문장 이내로 설명하라. '
        '반드시 {"text":"답변","ids":[1]} 형식으로 실제 사용한 자료 id를 최대 2개 반환한다. '
        'id는 쪽이나 문단 번호와 다르다. 답이 없거나 추론이 필요하면 ids를 빈 배열로 반환하라. '
        '본문에 출처 번호를 쓰지 마라.', question=question)
    refs = raw.get("ids")
    if isinstance(refs,list):
        refs = [int(i) if isinstance(i,str) and i in ('1','2','3','4','5') else i for i in refs]
    require(isinstance(refs,list) and all(
        type(i) is int and 1<=i<=len(sources) for i in refs))
    text = label(raw["text"],2500) if refs else (
        "검색한 교재에서 근거를 찾지 못했어요. 원본 PDF의 목차나 해당 기관의 공식 안내를 확인해 주세요.")
    return dict(question=question, text=text, page=None, scope=scope,
                sources=[sources[i-1] for i in list(dict.fromkeys(refs))[:2]])
