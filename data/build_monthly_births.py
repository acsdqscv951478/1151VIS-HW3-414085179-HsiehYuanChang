"""
從內政部戶政司「各村（里）人口統計月報表（含同婚）」API (ODRP060)
抓取 2021-01 至 2025-12（民國 11001–11412）各縣市每月新生兒出生數。

來源：https://data.gov.tw/dataset/131138
API：https://www.ris.gov.tw/rs-opendata/api/v1/datastore/ODRP060/{yyymm}?page={p}
輸出：data/births_monthly.json
"""
import concurrent.futures
import json
import pathlib
import urllib.request

OUT = pathlib.Path(__file__).parent / "births_monthly.json"

COUNTY_CODES = {
    "63000": "台北市", "65000": "新北市", "68000": "桃園市", "66000": "台中市",
    "67000": "台南市", "64000": "高雄市", "10017": "基隆市", "10018": "新竹市",
    "10004": "新竹縣", "10005": "苗栗縣", "10007": "彰化縣", "10008": "南投縣",
    "10009": "雲林縣", "10010": "嘉義縣", "10020": "嘉義市", "10013": "屏東縣",
    "10002": "宜蘭縣", "10015": "花蓮縣", "10014": "台東縣", "10016": "澎湖縣",
    "09020": "金門縣", "09007": "連江縣",
}


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_month(roc_year: int, month: int) -> tuple[str, dict]:
    yyymm = f"{roc_year}{month:02d}"
    ym_key = f"{roc_year + 1911}-{month:02d}"
    totals = {name: 0 for name in COUNTY_CODES.values()}

    first = fetch_json(f"https://www.ris.gov.tw/rs-opendata/api/v1/datastore/ODRP060/{yyymm}?page=1")
    total_pages = int(first.get("totalPage") or 1)

    def accumulate(rows):
        for row in rows or []:
            code = str(row.get("district_code", ""))[:5]
            name = COUNTY_CODES.get(code)
            if name:
                totals[name] += int(row.get("birth_total") or 0)

    accumulate(first.get("responseData"))
    for page in range(2, total_pages + 1):
        data = fetch_json(f"https://www.ris.gov.tw/rs-opendata/api/v1/datastore/ODRP060/{yyymm}?page={page}")
        accumulate(data.get("responseData"))

    totals["全國"] = sum(totals.values())
    return ym_key, totals


def main() -> None:
    tasks = [(y, m) for y in range(110, 115) for m in range(1, 13)]
    result = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        futures = {ex.submit(fetch_month, y, m): (y, m) for y, m in tasks}
        for fut in concurrent.futures.as_completed(futures):
            ym, totals = fut.result()
            result[ym] = totals

    ordered = {k: result[k] for k in sorted(result.keys())}
    OUT.write_text(json.dumps(ordered, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved {len(ordered)} months to {OUT}")
    for y in ["2021", "2022", "2023", "2024", "2025"]:
        s = sum(v["全國"] for k, v in ordered.items() if k.startswith(y))
        print(f"  {y} 全國合計: {s:,}")


if __name__ == "__main__":
    main()
