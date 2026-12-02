const YEARS = ["2021", "2023", "2025"];
const BASE = "2021";

const POLICIES = {
  "2021": {
    birthTitle: "0–6 歲國家一起養加碼（8 月）",
    birthDesc: "育兒津貼調高至 3,500 元／月（2 胎 4,000、3 胎 4,500），托育補助同步加碼。",
    petTitle: "僅強制家犬登記、市話抽樣",
    petDesc: "家貓尚未強制晶片登記；當年農業部家犬貓電訪仍以市話抽樣為主。",
  },
  "2023": {
    birthTitle: "育兒津貼與托育補助取消排富（1 月）",
    birthDesc: "全面不排富（第 1 胎 5,000～第 3 胎 7,000 元／月），少子化預算首破千億。",
    petTitle: "農業部成立動物保護司（8 月）",
    petDesc: "首度設立專責動保司強化寵物管理；家犬貓調查自該年起納入行動電話樣本。",
  },
  "2025": {
    birthTitle: "高額托育補助全面運作",
    birthDesc: "公共化托育每月 7,000 元起、準公共 13,000 元起，但全台新生兒仍跌破 11 萬。",
    petTitle: "家貓強制晶片登記上路（1 月）",
    petDesc: "家貓納入應登記寵物（2025 緩衝期、2026 起開罰），登記率升至 66.48%。",
  },
};

// 三個頂點在圓盤上的角度（弧度）：新生兒(上)、家貓(右下)、家犬(左下)
const ANG = {
  birth: -Math.PI / 2,
  cat: Math.PI / 6,
  dog: (5 * Math.PI) / 6,
};

const fmt = (n) => n.toLocaleString("zh-Hant");
const wan = (n) => `${(n / 10000).toFixed(1)} 萬`;
const signed = (n) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;

// 由圓周角度取得乾淨的純色（黃=新生兒、橘紅=家貓、藍=家犬，黃與藍之間自然過渡成綠）
const ringColor = d3.scaleLinear()
  .domain([-180, -120, -90, -30, 30, 90, 150, 180])
  .range([
    "#2f88c9", // -180 藍
    "#2ea87e", // -120 黃+藍=綠
    "#f2ce30", // -90 新生兒：亮黃
    "#f2932e", // -30 黃+橘紅=暖橘
    "#e64a19", // +30 家貓：橘紅
    "#8e54a8", // +90 橘紅+藍=紫
    "#2678c4", // +150 家犬：鈷藍
    "#2f88c9", // +180 藍
  ])
  .interpolate(d3.interpolateRgb);

let birthWeight = 10;
const colorBoost = 6.0;
let selectedCounty = null;

// 由 2D 單位圓座標 (x, y) 算出平滑且乾淨的色輪混色
function xyToRgb(x, y, boost = colorBoost) {
  const r = Math.hypot(x, y);
  const sat = Math.min(1, r * boost);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  const pure = d3.rgb(ringColor(deg));
  const neutral = { r: 238, g: 233, b: 224 };
  const R = Math.round(neutral.r * (1 - sat) + pure.r * sat);
  const G = Math.round(neutral.g * (1 - sat) + pure.g * sat);
  const B = Math.round(neutral.b * (1 - sat) + pure.b * sat);
  return `rgb(${R}, ${G}, ${B})`;
}

// 計算某縣市某年的三者加權比例與圓盤座標
function countyPoint(stats, births, name, year) {
  const b = births[year][name] * birthWeight;
  const [dog, cat] = stats.counties[name][year];
  const total = b + dog + cat;
  const wb = b / total;
  const wc = cat / total;
  const wd = dog / total;
  const x = wb * Math.cos(ANG.birth) + wc * Math.cos(ANG.cat) + wd * Math.cos(ANG.dog);
  const y = wb * Math.sin(ANG.birth) + wc * Math.sin(ANG.cat) + wd * Math.sin(ANG.dog);
  return { x, y, wb, wc, wd, color: xyToRgb(x, y) };
}

function drawWheelCanvas() {
  const canvas = document.getElementById("wheel-canvas");
  const ctx = canvas.getContext("2d");
  const size = canvas.width;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 22;

  ctx.clearRect(0, 0, size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px - cx) / radius;
      const dy = (py - cy) / radius;
      const dist = Math.hypot(dx, dy);
      if (dist <= 1) {
        const rgb = xyToRgb(dx, dy).match(/\d+/g).map(Number);
        const idx = (py * size + px) * 4;
        data[idx] = rgb[0];
        data[idx + 1] = rgb[1];
        data[idx + 2] = rgb[2];
        data[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function drawWheelOverlay(stats, births) {
  const svg = d3.select("#wheel-overlay");
  svg.selectAll("*").remove();
  const cx = 110, cy = 110, radius = 88;

  // 外框與三條軸線
  svg.append("circle").attr("cx", cx).attr("cy", cy).attr("r", radius).attr("class", "wheel-ring");
  [ANG.birth, ANG.cat, ANG.dog].forEach((a) => {
    svg.append("line")
      .attr("x1", cx).attr("y1", cy)
      .attr("x2", cx + Math.cos(a) * radius)
      .attr("y2", cy + Math.sin(a) * radius)
      .attr("class", "wheel-axis");
  });

  // 三角頂點標籤
  const labels = [
    { text: "新生兒", x: cx, y: 14, anchor: "middle" },
    { text: "家犬", x: 18, y: 184, anchor: "start" },
    { text: "家貓", x: 202, y: 184, anchor: "end" },
  ];
  labels.forEach((l) => {
    svg.append("text")
      .attr("x", l.x).attr("y", l.y)
      .attr("text-anchor", l.anchor)
      .attr("class", "wheel-label")
      .text(l.text);
  });

  // 如果有選取縣市，畫出 2021 -> 2023 -> 2025 移動軌跡；否則畫全國軌跡
  const pts = YEARS.map((year) => {
    if (selectedCounty) {
      const p = countyPoint(stats, births, selectedCounty, year);
      return { year, x: cx + p.x * radius, y: cy + p.y * radius };
    }
    const b = sumValues(births[year]) * birthWeight;
    const { dog, cat } = stats.national[year];
    const total = b + dog + cat;
    const wb = b / total, wc = cat / total, wd = dog / total;
    const x = wb * Math.cos(ANG.birth) + wc * Math.cos(ANG.cat) + wd * Math.cos(ANG.dog);
    const y = wb * Math.sin(ANG.birth) + wc * Math.sin(ANG.cat) + wd * Math.sin(ANG.dog);
    return { year, x: cx + x * radius, y: cy + y * radius };
  });

  svg.append("path")
    .attr("d", `M${pts.map((p) => `${p.x},${p.y}`).join("L")}`)
    .attr("class", "wheel-track");

  pts.forEach((p, i) => {
    svg.append("circle")
      .attr("cx", p.x).attr("cy", p.y)
      .attr("r", i === 2 ? 5.5 : 4)
      .attr("class", i === 2 ? "wheel-dot end" : "wheel-dot");
    svg.append("text")
      .attr("x", p.x + 7).attr("y", p.y + 3)
      .attr("class", "wheel-year")
      .text(p.year.slice(2));
  });
}

function catCountyCount(stats, year) {
  return Object.values(stats.counties).filter((row) => row[year][1] > row[year][0]).length;
}

function sumValues(obj) {
  return Object.values(obj).reduce((a, b) => a + b, 0);
}

function nationalPets(stats, year) {
  const row = stats.national[year];
  return row.dog + row.cat;
}

function pctChange(v, base) {
  return ((v - base) / base) * 100;
}

async function main() {
  const [topo, stats, births, birthsMonthly] = await Promise.all([
    d3.json("data/counties-mercator-10t.json"),
    d3.json("data/stats.json"),
    d3.json("data/births_by_county.json"),
    d3.json("data/births_monthly.json"),
  ]);

  const counties = topojson.feature(topo, topo.objects.counties);
  const frames = topojson.feature(topo, topo.objects.compBorders);
  const outline = topojson.mesh(topo, topo.objects.counties, (a, b) => a !== b);

  const width = 340;
  const height = 460;
  const projection = d3.geoIdentity().fitExtent(
    [[6, 6], [width - 6, height - 28]],
    counties
  );
  const path = d3.geoPath(projection);

  const labelNames = new Set([
    "新北市", "台北市", "桃園市", "台中市", "台南市", "高雄市",
    "屏東縣", "彰化縣", "南投縣", "雲林縣", "嘉義縣", "花蓮縣", "台東縣", "宜蘭縣", "苗栗縣",
  ]);

  renderSummary(stats, births);

  const root = d3.select("#maps");
  root.selectAll("article")
    .data(YEARS)
    .join("article")
    .attr("class", "panel")
    .each(function (year) {
      const panel = d3.select(this);
      const catCount = catCountyCount(stats, year);

      const head = panel.append("div").attr("class", "year-head");
      head.append("h2").text(year);
      const badge = head.append("span").attr("class", "policy-badge").text("政策背景 ⓘ");
      const pol = POLICIES[year];
      const pop = badge.append("div").attr("class", "policy-popover");
      pop.append("div").attr("class", "policy-block birth").html(
        `<strong>新生兒政策｜${pol.birthTitle}</strong><p>${pol.birthDesc}</p>`
      );
      pop.append("div").attr("class", "policy-block pet").html(
        `<strong>貓狗政策｜${pol.petTitle}</strong><p>${pol.petDesc}</p>`
      );

      panel.append("p").attr("class", "sub").text(
        `貓較多 ${catCount}／22 縣市 · 全國新生兒 ${fmt(sumValues(births[year]))} 人`
      );

      const svg = panel.append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("role", "img")
        .attr("aria-label", `${year} 年各縣市圓形調色盤地圖`);

      svg.append("g")
        .selectAll("path")
        .data(frames.features)
        .join("path")
        .attr("class", "frame")
        .attr("d", path);

      svg.append("g")
        .selectAll("path")
        .data(counties.features)
        .join("path")
        .attr("class", "county")
        .attr("data-name", (d) => d.properties.COUNTYNAME)
        .attr("data-year", year)
        .attr("d", path)
        .on("click", (event, d) => {
          selectedCounty = d.properties.COUNTYNAME;
          showDetail(stats, births, selectedCounty);
          markActive(selectedCounty);
          drawWheelOverlay(stats, births);
          drawLineChart(stats, birthsMonthly);
        })
        .append("title");

      svg.append("path")
        .attr("d", path(outline))
        .attr("fill", "none")
        .attr("stroke", "#fffaf3")
        .attr("stroke-width", 0.7);

      svg.append("g")
        .selectAll("text")
        .data(counties.features.filter((d) => labelNames.has(d.properties.COUNTYNAME)))
        .join("text")
        .attr("class", "label")
        .attr("text-anchor", "middle")
        .attr("dy", "0.35em")
        .attr("transform", (d) => `translate(${path.centroid(d)})`)
        .text((d) => d.properties.COUNTYNAME.replace(/[市縣]/, ""));
    });

  function updateColors() {
    drawWheelCanvas();
    drawWheelOverlay(stats, births);
    drawLineChart(stats, birthsMonthly);

    d3.selectAll(".county").each(function () {
      const el = d3.select(this);
      const name = el.attr("data-name");
      const year = el.attr("data-year");
      const p = countyPoint(stats, births, name, year);
      el.attr("fill", p.color);
      el.select("title").text(
        `${name} ${year}：新生兒(×${birthWeight}) ${(p.wb * 100).toFixed(0)}%｜家犬 ${(p.wd * 100).toFixed(0)}%｜家貓 ${(p.wc * 100).toFixed(0)}%`
      );
    });

    if (selectedCounty) {
      showDetail(stats, births, selectedCounty);
    }
  }

  // 滑桿即時重繪
  d3.select("#birth-weight").on("input", function () {
    birthWeight = +this.value;
    d3.select("#w-val").text(`×${birthWeight}`);
    updateColors();
  });

  updateColors();
  showNational(stats, births);
}

function drawLineChart(stats, birthsMonthly) {
  const container = d3.select("#line-chart");
  container.selectAll("*").remove();

  const scopeName = selectedCounty || "全國";
  const parseYm = (ym) => {
    const [y, m] = ym.split("-").map(Number);
    return new Date(y, m - 1, 1);
  };

  const monthKeys = Object.keys(birthsMonthly).sort();
  const birthValues = monthKeys.map((ym) => {
    const raw = birthsMonthly[ym][scopeName] || 0;
    return {
      date: parseYm(ym),
      ym,
      raw,
      value: raw * 12 * birthWeight,
    };
  });

  const petSeries = [
    {
      key: "dog",
      label: "家犬（兩年調查）",
      color: "#2678c4",
      values: YEARS.map((year) => ({
        date: new Date(+year, 6, 1),
        year,
        value: selectedCounty ? stats.counties[selectedCounty][year][0] : stats.national[year].dog,
      })),
    },
    {
      key: "cat",
      label: "家貓（兩年調查）",
      color: "#e64a19",
      values: YEARS.map((year) => ({
        date: new Date(+year, 6, 1),
        year,
        value: selectedCounty ? stats.counties[selectedCounty][year][1] : stats.national[year].cat,
      })),
    },
  ];

  const header = container.append("div").attr("class", "line-chart-header");
  header.append("h3").text(`${scopeName}：新生兒（逐月年化 ×${birthWeight}）vs 家犬、家貓數量趨勢（2021–2025）`);

  container.append("p")
    .attr("class", "wheel-hint")
    .style("margin-bottom", "8px")
    .text("新生兒為內政部 2021–2025 逐月出生登記數（年化 × 目前權重）；家犬、家貓為農業部每兩年調查一次，故僅有 2021、2023、2025 三期數據。");

  const body = container.append("div").attr("class", "line-chart-body");

  const width = 680;
  const height = 290;
  const margin = { top: 24, right: 20, bottom: 36, left: 64 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = body.append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr("aria-label", `${scopeName}新生兒逐月與家犬家貓折線圖`);

  const legend = body.append("div").attr("class", "line-legend");
  [
    { label: `新生兒（逐月年化 ×${birthWeight}）`, color: "#d9a404" },
    ...petSeries.map((s) => ({ label: s.label, color: s.color })),
  ].forEach((s) => {
    const item = legend.append("div").attr("class", "line-legend-item");
    item.append("i").style("background", s.color);
    item.append("span").text(s.label);
  });

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleTime()
    .domain([new Date(2021, 0, 1), new Date(2025, 11, 1)])
    .range([0, innerW]);

  const maxBirth = d3.max(birthValues, (d) => d.value) || 0;
  const maxPet = d3.max(petSeries, (s) => d3.max(s.values, (d) => d.value)) || 0;
  const maxVal = Math.max(maxBirth, maxPet, 1);
  const y = d3.scaleLinear().domain([0, maxVal * 1.15]).nice().range([innerH, 0]);

  const formatTick = (d) => (maxVal >= 100000 ? `${(d / 10000).toFixed(0)}萬` : fmt(d));
  const formatLabel = (d) => (maxVal >= 100000 ? wan(d) : fmt(Math.round(d)));

  g.append("g")
    .attr("class", "line-grid")
    .call(d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat(""));

  g.append("g")
    .attr("class", "line-axis")
    .attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).ticks(d3.timeYear.every(1)).tickFormat(d3.timeFormat("%Y")));

  g.append("g")
    .attr("class", "line-axis")
    .call(d3.axisLeft(y).ticks(5).tickFormat(formatTick));

  const line = d3.line()
    .x((d) => x(d.date))
    .y((d) => y(d.value));

  // 新生兒逐月折線（60 個月）
  g.append("path")
    .datum(birthValues)
    .attr("fill", "none")
    .attr("stroke", "#d9a404")
    .attr("stroke-width", 2)
    .attr("opacity", 0.9)
    .attr("d", line);

  g.selectAll(".dot-birth")
    .data(birthValues)
    .join("circle")
    .attr("cx", (d) => x(d.date))
    .attr("cy", (d) => y(d.value))
    .attr("r", 2.3)
    .attr("fill", "#d9a404")
    .append("title")
    .text((d) => `${d.ym} 新生兒：${fmt(d.raw)} 人／月（年化 ×${birthWeight} = ${fmt(d.value)}）`);

  // 家犬、家貓（2021、2023、2025 三期）
  petSeries.forEach((s) => {
    g.append("path")
      .datum(s.values)
      .attr("fill", "none")
      .attr("stroke", s.color)
      .attr("stroke-width", 2.8)
      .attr("d", line);

    g.selectAll(`.dot-${s.key}`)
      .data(s.values)
      .join("circle")
      .attr("cx", (d) => x(d.date))
      .attr("cy", (d) => y(d.value))
      .attr("r", 5)
      .attr("fill", s.color)
      .attr("stroke", "#fffaf3")
      .attr("stroke-width", 1.8)
      .append("title")
      .text((d) => `${d.year} ${s.label}：${fmt(d.value)} 隻`);

    g.selectAll(`.val-${s.key}`)
      .data(s.values)
      .join("text")
      .attr("x", (d) => x(d.date))
      .attr("y", (d) => y(d.value) - 10)
      .attr("text-anchor", "middle")
      .attr("class", "line-val")
      .style("fill", s.color)
      .text((d) => formatLabel(d.value));
  });
}

function renderSummary(stats, births) {
  const b21 = sumValues(births[BASE]);
  const b25 = sumValues(births["2025"]);
  const p21 = nationalPets(stats, BASE);
  const p25 = nationalPets(stats, "2025");

  d3.select("#summary").html(`
    <div class="card">
      <span class="card-label">新生兒（登記數）</span>
      <strong>${fmt(b21)} → ${fmt(b25)}</strong>
      <span class="card-delta down">${signed(pctChange(b25, b21))}</span>
      <span class="card-note">2021 → 2025 年，21／22 縣市減少</span>
    </div>
    <div class="card">
      <span class="card-label">家犬＋家貓（電話推估）</span>
      <strong>${wan(p21)} → ${wan(p25)}</strong>
      <span class="card-delta up">${signed(pctChange(p25, p21))}</span>
      <span class="card-note">2021 → 2025 年，19／22 縣市增加</span>
    </div>
    <div class="card">
      <span class="card-label">貓較多的縣市（貓島進度）</span>
      <strong>0 → 16／22 縣市</strong>
      <span class="card-delta up">2025 全國貓多 28.0 萬隻</span>
      <span class="card-note">六都僅剩高雄仍為家犬較多</span>
    </div>
  `);
}

function showNational(stats, births) {
  const rows = YEARS.map((year) => {
    const b = sumValues(births[year]);
    const row = stats.national[year];
    const share = ((row.cat / (row.dog + row.cat)) * 100).toFixed(1);
    return `<tr>
      <td>${year}</td>
      <td class="num">${fmt(b)}</td>
      <td class="num">${wan(row.dog)}</td>
      <td class="num">${wan(row.cat)}</td>
      <td class="num">${share}%</td>
      <td class="num">${catCountyCount(stats, year)}／22</td>
    </tr>`;
  }).join("");

  d3.select("#detail").html(`
    <h3>點任一縣市，看它在圓形調色盤上的移動軌跡</h3>
    <p>目前圓形色盤上畫的是「全國」從 21 → 23 → 25 的移動方向。點任一縣市可切換成該縣市。</p>
    <table>
      <thead><tr><th>年份</th><th class="num">新生兒（登記）</th><th class="num">家犬（推估）</th><th class="num">家貓（推估）</th><th class="num">家貓佔比</th><th class="num">貓較多縣市</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `);
}

function showDetail(stats, births, name) {
  const rows = YEARS.map((year) => {
    const b = births[year][name];
    const [dog, cat] = stats.counties[name][year];
    const p = countyPoint(stats, births, name, year);
    return `<tr>
      <td>${year}</td>
      <td class="num">${fmt(b)}</td>
      <td class="num">${fmt(dog)}</td>
      <td class="num">${fmt(cat)}</td>
      <td class="num">${(p.wb * 100).toFixed(0)}% ／ ${(p.wd * 100).toFixed(0)}% ／ ${(p.wc * 100).toFixed(0)}%</td>
    </tr>`;
  }).join("");

  d3.select("#detail").html(`
    <h3>${name}（已在上方圓形色盤標出 21 → 23 → 25 軌跡）</h3>
    <p>最右欄為目前權重（新生兒 ×${birthWeight}）下的混色比例：新生兒 ／ 家犬 ／ 家貓。</p>
    <table>
      <thead><tr><th>年份</th><th class="num">新生兒</th><th class="num">家犬</th><th class="num">家貓</th><th class="num">混色比例（生／犬／貓）</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `);
}

function markActive(name) {
  d3.selectAll(".county").classed("active", function () {
    return d3.select(this).attr("data-name") === name;
  });
}

main();
