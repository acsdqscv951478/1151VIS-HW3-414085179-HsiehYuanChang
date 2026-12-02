const YEARS = ["2021", "2023", "2025"];
const CLOSE = 500;

const fmt = (n) => n.toLocaleString("zh-Hant");
const wan = (n) => `${(n / 10000).toFixed(1)} 萬`;

function leader(dog, cat) {
  const gap = cat - dog;
  return {
    gap,
    catMore: gap > 0,
    close: Math.abs(gap) < CLOSE,
    text: `${gap >= 0 ? "貓" : "狗"}多 ${wan(Math.abs(gap))}`,
  };
}

function fillFor(dog, cat, year) {
  const info = leader(dog, cat);
  if (info.close) return info.catMore ? `url(#close-cat-${year})` : `url(#close-dog-${year})`;
  return info.catMore ? "#e07a3d" : "#3d6f8f";
}

function catCountyCount(stats, year) {
  return Object.values(stats.counties).filter((row) => row[year][1] > row[year][0]).length;
}

async function main() {
  const [topo, stats] = await Promise.all([
    d3.json("data/counties-mercator-10t.json"),
    d3.json("data/stats.json"),
  ]);

  const counties = topojson.feature(topo, topo.objects.counties);
  const frames = topojson.feature(topo, topo.objects.compBorders);
  const outline = topojson.mesh(topo, topo.objects.counties, (a, b) => a !== b);

  const root = d3.select("#maps");
  const width = 340;
  const height = 460;
  const projection = d3.geoIdentity().fitExtent(
    [[6, 6], [width - 6, height - 28]],
    counties
  );
  const path = d3.geoPath(projection);

  const ratioExtent = d3.extent(
    Object.values(stats.registrations.counties),
    (d) => d.pets / d.births
  );
  const radius = d3.scaleSqrt().domain(ratioExtent).range([5, 11]);

  const labelNames = new Set([
    "新北市", "台北市", "桃園市", "台中市", "台南市", "高雄市",
    "屏東縣", "彰化縣", "南投縣", "雲林縣", "嘉義縣", "花蓮縣", "台東縣", "宜蘭縣", "苗栗縣",
  ]);

  root.selectAll("article")
    .data(YEARS)
    .join("article")
    .attr("class", "panel")
    .each(function (year) {
      const panel = d3.select(this);
      const national = stats.national[year];
      const info = leader(national.dog, national.cat);
      panel.append("h2").text(year);
      panel.append("p").attr("class", "sub").text(
        `貓較多 ${catCountyCount(stats, year)}／22 縣市 · 全國${info.catMore ? "貓" : "狗"}多 ${wan(Math.abs(info.gap))}`
      );

      const svg = panel.append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("role", "img")
        .attr("aria-label", `${year} 年各縣市家貓與家犬誰比較多`);

      const defs = svg.append("defs");
      defs.append("pattern")
        .attr("id", `close-cat-${year}`)
        .attr("patternUnits", "userSpaceOnUse")
        .attr("width", 6)
        .attr("height", 6)
        .call((p) => {
          p.append("rect").attr("width", 6).attr("height", 6).attr("fill", "#f3c4a2");
          p.append("path").attr("d", "M0 6 L6 0").attr("stroke", "#c65d2e").attr("stroke-width", 1);
        });
      defs.append("pattern")
        .attr("id", `close-dog-${year}`)
        .attr("patternUnits", "userSpaceOnUse")
        .attr("width", 6)
        .attr("height", 6)
        .call((p) => {
          p.append("rect").attr("width", 6).attr("height", 6).attr("fill", "#d5e1e8");
          p.append("path").attr("d", "M0 6 L6 0").attr("stroke", "#3d6f8f").attr("stroke-width", 1);
        });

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
        .attr("d", path)
        .attr("fill", (d) => {
          const row = stats.counties[d.properties.COUNTYNAME][year];
          return fillFor(row[0], row[1], year);
        })
        .on("click", (event, d) => {
          showDetail(stats, d.properties.COUNTYNAME);
          markActive(d.properties.COUNTYNAME);
        })
        .append("title")
        .text((d) => {
          const row = stats.counties[d.properties.COUNTYNAME][year];
          return `${d.properties.COUNTYNAME} ${year}：家犬 ${fmt(row[0])}、家貓 ${fmt(row[1])}`;
        });

      svg.append("path").attr("d", path(outline)).attr("fill", "none").attr("stroke", "#fffaf3").attr("stroke-width", 0.7);

      if (year === "2025") {
        svg.append("g")
          .selectAll("circle")
          .data(counties.features.filter((d) => stats.registrations.counties[d.properties.COUNTYNAME]))
          .join("circle")
          .attr("class", "birth-dot")
          .attr("cx", (d) => path.centroid(d)[0])
          .attr("cy", (d) => path.centroid(d)[1])
          .attr("r", (d) => {
            const reg = stats.registrations.counties[d.properties.COUNTYNAME];
            return radius(reg.pets / reg.births);
          });
      }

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

  showNational(stats);
}

function markActive(name) {
  d3.selectAll(".county").classed("active", function () {
    return d3.select(this).attr("data-name") === name;
  });
}

function showNational(stats) {
  const rows = YEARS.map((year) => {
    const row = stats.national[year];
    const info = leader(row.dog, row.cat);
    return `<tr><td>${year}</td><td class="num">${wan(row.dog)}</td><td class="num">${wan(row.cat)}</td><td>${info.catMore ? "貓較多" : "狗較多"} ${wan(Math.abs(info.gap))}</td><td class="num">${catCountyCount(stats, year)}</td></tr>`;
  }).join("");
  const reg = stats.registrations;
  d3.select("#detail").html(`
    <h3>先看全國，再點地圖上的縣市</h3>
    <p>${reg.period}，全台新生兒 ${fmt(reg.national.births)} 人，貓狗新登記 ${fmt(reg.national.pets)} 隻，約 ${(reg.national.pets / reg.national.births).toFixed(1)} 倍。圓點只畫在六都，愈大代表這個倍率愈高。</p>
    <table>
      <thead><tr><th>調查年</th><th class="num">家犬</th><th class="num">家貓</th><th>誰比較多</th><th class="num">貓較多縣市</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `);
}

function showDetail(stats, name) {
  const rows = YEARS.map((year) => {
    const [dog, cat] = stats.counties[name][year];
    const info = leader(dog, cat);
    const note = info.close ? "，差距不到 500 隻" : "";
    return `<tr><td>${year}</td><td class="num">${fmt(dog)}</td><td class="num">${fmt(cat)}</td><td>${info.text}${note}</td></tr>`;
  }).join("");

  const reg = stats.registrations.counties[name];
  const extra = reg
    ? `<p>${stats.registrations.period}：新生兒 ${fmt(reg.births)} 人，貓狗新登記 ${fmt(reg.pets)} 隻，每 1 名新生兒對應 ${(reg.pets / reg.births).toFixed(2)} 隻。</p>`
    : `<p>這個縣市沒有放進六都的新生兒對照，圓點只標台北、新北、桃園、台中、台南、高雄。</p>`;

  d3.select("#detail").html(`
    <h3>${name}</h3>
    ${extra}
    <table>
      <thead><tr><th>調查年</th><th class="num">家犬（隻）</th><th class="num">家貓（隻）</th><th>差距</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `);
}

main();
