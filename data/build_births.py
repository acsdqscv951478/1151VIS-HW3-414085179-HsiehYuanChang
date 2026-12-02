"""
從內政部戶政司「嬰兒出生數按嬰兒性別及出生胎別分(按登記)」CSV
加總出各縣市、各年度的出生數（按登記日期）。

來源：https://data.gov.tw/dataset/152789
下載的 CSV 請放在 data/raw/ 下，檔名為 110.csv、112.csv、114.csv。
輸出：data/births_by_county.json
"""
import csv
import json
import pathlib

RAW = pathlib.Path(__file__).parent / "raw"
OUT = pathlib.Path(__file__).parent / "births_by_county.json"

# 名稱與 data/stats.json、地圖檔的寫法一致（台、不是臺）
COUNTY_CODES = {
    "63000": "台北市", "65000": "新北市", "68000": "桃園市", "66000": "台中市",
    "67000": "台南市", "64000": "高雄市", "10017": "基隆市", "10018": "新竹市",
    "10004": "新竹縣", "10005": "苗栗縣", "10007": "彰化縣", "10008": "南投縣",
    "10009": "雲林縣", "10010": "嘉義縣", "10020": "嘉義市", "10013": "屏東縣",
    "10002": "宜蘭縣", "10015": "花蓮縣", "10014": "台東縣", "10016": "澎湖縣",
    "09020": "金門縣", "09007": "連江縣",
}

YEAR_FILES = {"2021": "110.csv", "2023": "112.csv", "2025": "114.csv"}


def load(year: str) -> dict:
    totals = {name: 0 for name in COUNTY_CODES.values()}
    path = RAW / YEAR_FILES[year]
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            # 欄位名稱後面可能有空白，統一清掉
            row = {k.strip(): (v or "").strip() for k, v in row.items() if k}
            if row.get("按照別") != "按登記日期分":
                continue
            code = row["行政區域代碼"][:5]
            name = COUNTY_CODES.get(code)
            if name is None:
                continue
            totals[name] += int(row["嬰兒出生數"] or 0)
    return totals


def main() -> None:
    result = {year: load(year) for year in YEAR_FILES}
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    for year, totals in result.items():
        print(year, sum(totals.values()), totals)


if __name__ == "__main__":
    main()
