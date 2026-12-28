// 真实数据：取自 PANDECTA · 肇垠纪事 v1.1
// lekan_regions.json / senha_survey.json / 世界宪法 1.1 / CHR-Y0001-001 / TEC-P1-001
window.ZY_DATA = {
  regions: [
    { name: "科拉德大区", latin: "Kolader", capital: "科拉德城", area: 125078, cap: [0, 0],
      poly: [[122,10],[80,10],[86,2],[98,-14],[86,-30],[98,-46],[88,-70],[-20,-150],[-180,-170],[-320,-120],[-380,20],[-360,150],[-240,180],[-120,160],[60,60],[122,26]] },
    { name: "维洛尔大区", latin: "Welur", capital: "维洛尔城", area: 84076, cap: [74, 142],
      poly: [[122,10],[122,26],[60,60],[-120,160],[-80,260],[120,280],[320,240],[330,80],[280,60],[204,40],[164,28]] },
    { name: "阔尔玛大区", latin: "Koloma", capital: "阔尔玛城", area: 62700, cap: [-232, 226],
      poly: [[-360,150],[-240,180],[-120,160],[-80,260],[-160,360],[-380,380],[-460,260]] },
    { name: "阿舒恩大区", latin: "Arusen", capital: "阿舒恩城", area: 23352, cap: [352, 126],
      poly: [[204,40],[248,26],[310,40],[380,90],[430,150],[450,260],[380,300],[320,240],[330,80],[280,60]] },
    { name: "森哈大区", latin: "Senha", capital: "森哈城", area: 21864, cap: [150, -46],
      poly: [[80,10],[122,10],[164,28],[204,40],[248,26],[296,-12],[268,-64],[236,-108],[186,-94],[160,-98],[108,-90],[88,-70],[98,-46],[86,-30],[98,-14],[86,2]] }
  ],
  totalArea: 317070,
  senha: {
    grossRectArea: 31968, bbox: [216, 148], plainBoundaryKm: 42,
    stones: [
      { no: 12, label: "T12", km: 1, pos: [81.0, 10.0] },
      { no: 13, label: "T13", km: 9, pos: [89.0, 9.6] },
      { no: 14, label: "T14", km: 17, pos: null },
      { no: 15, label: "T15", km: 25, pos: [105.0, 10.8] },
      { no: 16, label: "T16", km: 33, pos: [113.0, 10.0] },
      { no: 17, label: "T17", km: 41, pos: [121.0, 10.0] }
    ],
    R14: [97.0, 10.2], C14: [95.8, 11.5], S14: [98.4, 8.8],
    distR14C14: 1.769, distR14S14: 1.980, distC14S14: 3.748
  },
  months: ["启元月","芽月","下种月","初霖月","涨水月","丰渠月","穗月","雁月","雨足月","收禾月","敛仓月","闭户月"],
  chapters: [
    { no: "序", title: "肇垠纪事" },
    { no: "01", title: "宇宙", en: "ANGKARA" },
    { no: "02", title: "历法", en: "CALENDAR" },
    { no: "03", title: "法度", en: "MEASURE & LAW" },
    { no: "04", title: "疆域", en: "REK-1" },
    { no: "05", title: "城郭", en: "GEO-P1-002" },
    { no: "06", title: "人物", en: "FOL · BIO" },
    { no: "07", title: "史料", en: "CON-I-04" },
    { no: "08", title: "案例", en: "CON-C-02" },
    { no: "09", title: "校验", en: "PANDECTA" }
  ],
  // GEO-P1-002 森哈城志 · 1.1 修定本
  city: {
    name: "森哈城", pos: [150, -46],
    capital: "科拉德城", capitalPos: [0, 0], kmToCapital: 156.89,
    perimeter: 3200, wallH: 9, wallBase: 4, moatD: 2, moatW: 4,
    gates: 6, canals: 2, canalLen: 960, wells: 12, granaries: 4, granaryDan: 240000,
    households: 11000, people: 55000, innerHouseholds: 1100, innerPeople: 5500,
    outerHouseholds: 9900, marketRoad: "马道宽一丈六尺", granaryKg: 2400000, granaryDays: 72,
    saltPort: "白沙浦", saltKm: 60, canalWestKm: 8, peak: "岑顶", peakPos: [212, -84], peakH: 2280,
    capitals: ["科拉德城", "维洛尔城", "阔尔玛城", "阿舒恩城", "森哈城"]
  }
};
