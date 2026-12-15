// Builds AnnaSetu_Pitch_Deck.pptx (speaker notes = the pitch script)
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const fa = require("react-icons/fa");

const C = {
  dark: "0B3D2E", leaf: "2E9E5B", mint: "DDF0E4", amber: "F2A93B", red: "D9534F",
  ink: "1B2B24", mute: "5F7268", bg: "F5F9F6", white: "FFFFFF",
};
const HEAD = "Cambria", BODY = "Calibri";

async function icon(Comp, color, px = 256) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: "#" + color, size: String(px) }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_16x9"; // 10 x 5.625
  pres.title = "AnnaSetu - Pragyan 2K26 Pitch";
  const W = 10, H = 5.625;

  const title = (s, t, color = C.dark) =>
    s.addText(t, { x: 0.6, y: 0.4, w: 8.8, h: 0.8, fontFace: HEAD, fontSize: 34, bold: true, color, margin: 0, isTextBox: true });
  const footer = (s, t) =>
    s.addText(t, { x: 0.6, y: 5.15, w: 8.8, h: 0.3, fontFace: BODY, fontSize: 10, italic: true, color: C.mute, margin: 0, isTextBox: true });
  const circleIcon = async (s, Comp, x, y, d, bg, fg) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: bg }, line: { color: bg } });
    const p = d * 0.5;
    s.addImage({ data: await icon(Comp, fg), x: x + (d - p) / 2, y: y + (d - p) / 2, w: p, h: p });
  };

  // ---------- 1. Title ----------
  let s = pres.addSlide();
  s.background = { color: C.dark };
  await circleIcon(s, fa.FaLeaf, 0.6, 0.6, 0.7, C.leaf, C.white);
  s.addText("PRAGYAN 2K26  ·  SDG 2030 Hackathon", { x: 1.5, y: 0.6, w: 7, h: 0.7, fontFace: BODY, fontSize: 14, color: "A9D8BC", valign: "middle", margin: 0, isTextBox: true });
  s.addText("AnnaSetu", { x: 0.6, y: 1.7, w: 8.8, h: 1.1, fontFace: HEAD, fontSize: 64, bold: true, color: C.white, margin: 0, isTextBox: true });
  s.addText("A bridge between the kitchen, the plate and the people who need food.", { x: 0.6, y: 2.85, w: 8.2, h: 0.9, fontFace: HEAD, fontSize: 24, italic: true, color: "CFEAD9", margin: 0, isTextBox: true });
  s.addText("AI + IoT smart food waste management for campuses", { x: 0.6, y: 4.2, w: 6, h: 0.35, fontFace: BODY, fontSize: 16, color: C.amber, bold: true, margin: 0, isTextBox: true });
  s.addText("SDG 2  Zero Hunger   ·   SDG 12  Responsible Consumption   ·   SDG 13  Climate Action", { x: 0.6, y: 4.65, w: 8.8, h: 0.3, fontFace: BODY, fontSize: 12, color: "A9D8BC", margin: 0, isTextBox: true });
  s.addNotes(
`[0:00 - 0:20] HOOK
"Good [morning/afternoon], judges. Every day, while we sit in this hall, a campus mess somewhere in India is throwing away a quarter of the food it cooked. And a few kilometres away, someone is going to bed hungry.
We are Team [NAME], and this is AnnaSetu. Anna means food. Setu means bridge. We built the bridge between the kitchen, the plate, and the people who need food."`);

  // ---------- 2. Problem ----------
  s = pres.addSlide();
  s.background = { color: C.bg };
  title(s, "Campuses cook by guesswork");
  const stats = [
    ["25-30%", "of cooked food is wasted", C.red],
    ["₹60", "lost on every kg thrown away", C.amber],
    ["2.5 kg", "CO₂e released per kg landfilled", C.leaf],
  ];
  stats.forEach((st, i) => {
    const x = 0.6 + i * 3.0;
    s.addShape(pres.shapes.RECTANGLE, { x, y: 1.5, w: 2.8, h: 1.9, fill: { color: C.white }, line: { color: "E1ECE5", width: 1 }, shadow: { type: "outer", color: "000000", opacity: 0.12, blur: 8, offset: 2, angle: 90 } });
    s.addText(st[0], { x, y: 1.7, w: 2.8, h: 0.9, fontFace: HEAD, fontSize: 42, bold: true, color: st[2], align: "center", margin: 0, isTextBox: true });
    s.addText(st[1], { x: x + 0.2, y: 2.65, w: 2.4, h: 0.6, fontFace: BODY, fontSize: 14, color: C.ink, align: "center", margin: 0, isTextBox: true });
  });
  s.addText([
    { text: "Cooking to a fixed rule of thumb: nobody can predict who will actually eat.", options: { bullet: true, breakLine: true } },
    { text: "Waste is never measured, so it is never managed.", options: { bullet: true, breakLine: true } },
    { text: "Surplus that could feed people rots in landfill and emits methane.", options: { bullet: true } },
  ], { x: 0.6, y: 3.7, w: 8.8, h: 1.3, fontFace: BODY, fontSize: 16, color: C.ink, paraSpaceAfter: 6, margin: 0, isTextBox: true });
  s.addNotes(
`[0:20 - 1:00] PROBLEM
"Universities, hostels and canteens all cook to a fixed rule of thumb: 'enrolled students times 80 percent'. But nobody knows who will actually turn up. A test day, a rainy day, a holiday, a special menu, and that number is wrong.
The result: roughly 25 to 30 percent of cooked food is wasted. At about 60 rupees per kilo, that is real money. And food rotting in landfill releases methane, which is far worse for the climate than CO2.
The core issue is that waste is invisible. Nobody weighs it, so nobody manages it."
(Sources to be ready with if asked: cost and emission factors are in our README: 60 rupees per cooked kg, 2.5 kg CO2e and 0.06 kg methane per kg landfilled.)`);

  // ---------- 3. Solution ----------
  s = pres.addSlide();
  s.background = { color: C.white };
  title(s, "One platform, five modules");
  const mods = [
    [fa.FaChartLine, "AI demand forecast", "Plates and kg per meal"],
    [fa.FaUtensils, "Prep recommender", "kg per dish, shortage alerts"],
    [fa.FaWeightHanging, "Smart weighing bins", "ESP32 + load cells, live"],
    [fa.FaHandsHelping, "NGO matching", "Surplus to nearest NGO"],
    [fa.FaMobileAlt, "Student app", "Eat / Skip, earn eco points"],
  ];
  for (let i = 0; i < mods.length; i++) {
    const x = 0.6 + i * 1.78;
    s.addShape(pres.shapes.RECTANGLE, { x, y: 1.6, w: 1.6, h: 2.6, fill: { color: C.bg }, line: { color: C.mint, width: 1 } });
    await circleIcon(s, mods[i][0], x + 0.4, 1.8, 0.8, C.dark, C.white);
    s.addText(mods[i][1], { x: x + 0.08, y: 2.8, w: 1.44, h: 0.6, fontFace: BODY, fontSize: 14, bold: true, color: C.dark, align: "center", margin: 0, isTextBox: true });
    s.addText(mods[i][2], { x: x + 0.1, y: 3.4, w: 1.4, h: 0.7, fontFace: BODY, fontSize: 11, color: C.mute, align: "center", margin: 0, isTextBox: true });
  }
  s.addText("Predict  →  Prepare  →  Measure  →  Redistribute  →  Learn", { x: 0.6, y: 4.5, w: 8.8, h: 0.4, fontFace: HEAD, fontSize: 18, italic: true, color: C.leaf, align: "center", margin: 0, isTextBox: true });
  s.addNotes(
`[1:00 - 1:45] SOLUTION OVERVIEW
"AnnaSetu closes the whole loop, in five modules.
One: an AI model forecasts how many plates and how many kilos each meal needs.
Two: a prep recommender turns that into kilos per dish, so the cook knows exactly how much rice, dal and chapati.
Three: smart weighing bins measure waste in real time.
Four: any surplus is matched to the best nearby NGO in one tap.
Five: a student app, where students tap Eat or Skip, which feeds the forecast.
Predict, prepare, measure, redistribute, learn. And every meal's outcome becomes training data for the next one."`);

  // ---------- 4. AI forecast ----------
  s = pres.addSlide();
  s.background = { color: C.bg };
  title(s, "Forecasting that beats the rule of thumb");
  s.addText([
    { text: "Inputs", options: { bold: true, color: C.dark, breakLine: true } },
    { text: "ID-card attendance and app RSVPs", options: { bullet: true, breakLine: true } },
    { text: "180 days of meal history, last-7-day lags", options: { bullet: true, breakLine: true } },
    { text: "Weekday, holiday, exam, menu, weather", options: { bullet: true, breakLine: true } },
    { text: "Model", options: { bold: true, color: C.dark, breakLine: true, paraSpaceBefore: 10 } },
    { text: "Gradient-boosted regressors (scikit-learn)", options: { bullet: true, breakLine: true } },
    { text: "Safety buffer (8%) learned from validation error", options: { bullet: true, breakLine: true } },
    { text: "Retrainable via API as new meals are logged", options: { bullet: true } },
  ], { x: 0.6, y: 1.4, w: 4.4, h: 3.5, fontFace: BODY, fontSize: 14, color: C.ink, paraSpaceAfter: 4, margin: 0, isTextBox: true });
  s.addChart(pres.charts.BAR, [{ name: "Forecast error (MAPE %)", labels: ["Rule of thumb", "AnnaSetu AI"], values: [27.8, 5.6] }], {
    x: 5.3, y: 1.3, w: 4.2, h: 3.5, barDir: "col", chartColors: [C.red, C.leaf], varyColors: true,
    showTitle: true, title: "Forecast error (MAPE, lower is better)", titleFontSize: 13, titleColor: C.ink, titleFontFace: BODY,
    showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: '0.0"%"', dataLabelFontSize: 14, dataLabelFontBold: true, dataLabelColor: C.ink,
    catAxisLabelColor: C.ink, catAxisLabelFontSize: 12, valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" },
    showLegend: false, valAxisMinVal: 0, valAxisMaxVal: 32,
  });
  footer(s, "Held-out validation set (last 20% of days, 324 meals). About 5x more accurate than the baseline.");
  s.addNotes(
`[1:45 - 2:45] AI FORECASTING
"Here is the brain. The model takes ID-card attendance and app RSVPs, 180 days of history, plus weekday, holidays, exams, menu and weather. We use gradient-boosted models, predicting both the plates and the kilos each meal needs.
On held-out data, our forecast error is 5.6 percent. The rule of thumb is off by 27.8 percent. That is about five times more accurate.
We also learn a safety buffer, currently 8 percent, from the validation error. So the kitchen almost never runs short, but still cooks far less than before. And on busy days the old rule actually under-cooks, and we flag that shortage risk early.
Honest note: the biggest driver is expected attendance, which is why the RSVP app matters."
(If asked: top feature importance is expected_attendance at about 83 percent.)`);

  // ---------- 5. IoT ----------
  s = pres.addSlide();
  s.background = { color: C.white };
  title(s, "Waste, finally measured");
  const flow = [
    [fa.FaMicrochip, "ESP32 + HX711", "Load cells on plate, kitchen and spoiled bins"],
    [fa.FaCloud, "FastAPI cloud", "Readings stored in SQLite, model retrained"],
    [fa.FaTv, "Live dashboard", "Fill levels, trends, pickup alerts"],
  ];
  for (let i = 0; i < flow.length; i++) {
    const x = 0.6 + i * 3.05;
    await circleIcon(s, flow[i][0], x + 0.85, 1.5, 0.9, C.leaf, C.white);
    s.addText(flow[i][1], { x, y: 2.55, w: 2.6, h: 0.4, fontFace: HEAD, fontSize: 18, bold: true, color: C.dark, align: "center", margin: 0, isTextBox: true });
    s.addText(flow[i][2], { x: x + 0.1, y: 2.95, w: 2.4, h: 0.8, fontFace: BODY, fontSize: 13, color: C.mute, align: "center", margin: 0, isTextBox: true });
    if (i < 2) s.addText("→", { x: x + 2.55, y: 1.6, w: 0.5, h: 0.7, fontFace: BODY, fontSize: 30, color: C.amber, bold: true, align: "center", margin: 0, isTextBox: true });
  }
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 4.0, w: 8.8, h: 0.8, fill: { color: C.mint }, line: { color: C.mint }, rectRadius: 0.1 });
  s.addText([
    { text: "~₹3,500 per bin", options: { bold: true, color: C.dark } },
    { text: "   ·   3 bins per mess   ·   alert at 85% fill   ·   firmware included in repo", options: { color: C.ink } },
  ], { x: 0.8, y: 4.0, w: 8.4, h: 0.8, fontFace: BODY, fontSize: 14, valign: "middle", margin: 0, isTextBox: true });
  s.addNotes(
`[2:45 - 3:25] IoT BINS
"You can't manage what you don't measure. Our smart bins use an ESP32 microcontroller and HX711 load cells, on three bins per mess: plate waste, kitchen leftovers and spoiled food. Readings stream to the cloud and the dashboard shows live fill levels, with a pickup alert at 85 percent.
Each bin costs about 3,500 rupees, and the firmware is already written and in our repo. For the demo, a simulator drives the same API, so what you see live is exactly what real hardware would send."`);

  // ---------- 6. NGO matching ----------
  s = pres.addSlide();
  s.background = { color: C.bg };
  title(s, "Surplus food finds a home in minutes");
  const steps = [
    ["1", "Staff log surplus", "Item, kg, safe-for-hours"],
    ["2", "NGOs ranked", "Distance, ETA, capacity, opening hours, food type, expiry"],
    ["3", "One-tap dispatch", "Track dispatched → delivered"],
  ];
  steps.forEach((st, i) => {
    const y = 1.5 + i * 1.05;
    s.addShape(pres.shapes.OVAL, { x: 0.6, y, w: 0.65, h: 0.65, fill: { color: C.dark }, line: { color: C.dark } });
    s.addText(st[0], { x: 0.6, y, w: 0.65, h: 0.65, fontFace: HEAD, fontSize: 22, bold: true, color: C.white, align: "center", valign: "middle", margin: 0, isTextBox: true });
    s.addText(st[1], { x: 1.5, y: y - 0.02, w: 4.0, h: 0.35, fontFace: BODY, fontSize: 18, bold: true, color: C.dark, margin: 0, isTextBox: true });
    s.addText(st[2], { x: 1.5, y: y + 0.32, w: 4.0, h: 0.5, fontFace: BODY, fontSize: 13, color: C.mute, margin: 0, isTextBox: true });
  });
  s.addShape(pres.shapes.RECTANGLE, { x: 6.0, y: 1.5, w: 3.4, h: 2.5, fill: { color: C.white }, line: { color: "E1ECE5", width: 1 }, shadow: { type: "outer", color: "000000", opacity: 0.12, blur: 8, offset: 2, angle: 90 } });
  s.addText("Example: 20 kg of cooked dal", { x: 6.2, y: 1.65, w: 3.0, h: 0.35, fontFace: BODY, fontSize: 13, bold: true, color: C.dark, margin: 0, isTextBox: true });
  s.addText([
    { text: "44 meals", options: { fontSize: 36, bold: true, color: C.leaf, fontFace: HEAD, breakLine: true } },
    { text: "for people who would otherwise go without, instead of 50 kg CO₂e in landfill", options: { fontSize: 13, color: C.ink, fontFace: BODY } },
  ], { x: 6.2, y: 2.15, w: 3.0, h: 2.2, valign: "top", margin: 0, isTextBox: true });
  s.addNotes(
`[3:25 - 4:00] SURPLUS TO NGO
"Even with perfect forecasting, some surplus remains. Today it goes in the bin. With AnnaSetu, staff log it in ten seconds. Our engine ranks nearby NGOs by distance, ETA, remaining daily capacity, opening hours, whether they accept cooked food, and, critically, whether they can reach it before the food expires. One tap dispatches it.
For example, 20 kilos of cooked dal is about 44 meals. That's 44 people fed instead of 50 kilos of CO2-equivalent in a landfill."
(Check: 20 kg / 0.45 kg per meal = 44 meals; 20 kg x 2.5 = 50 kg CO2e.)`);

  // ---------- 7. Dashboard / mobile ----------
  s = pres.addSlide();
  s.background = { color: C.white };
  title(s, "Built for everyone in the loop");
  const roles = [
    [fa.FaUserGraduate, "Students", ["Tap Eat / Skip per meal", "Earn eco points", "Feeds tomorrow's forecast"]],
    [fa.FaUserCog, "Mess staff", ["Prep plan in kg per dish", "Report surplus from a phone", "Check bin levels"]],
    [fa.FaUniversity, "Administrators", ["Before / after pilot view", "Waste by meal, mess, weekday", "₹, CO₂e, methane, meals donated"]],
  ];
  for (let i = 0; i < roles.length; i++) {
    const x = 0.6 + i * 3.05;
    s.addShape(pres.shapes.RECTANGLE, { x, y: 1.5, w: 2.8, h: 3.2, fill: { color: C.bg }, line: { color: C.mint, width: 1 } });
    await circleIcon(s, roles[i][0], x + 0.2, 1.7, 0.7, C.leaf, C.white);
    s.addText(roles[i][1], { x: x + 1.0, y: 1.7, w: 1.75, h: 0.7, fontFace: HEAD, fontSize: 15, bold: true, color: C.dark, valign: "middle", margin: 0, isTextBox: true });
    s.addText(roles[i][2].map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < 2 } })),
      { x: x + 0.2, y: 2.7, w: 2.45, h: 1.8, valign: "top", fontFace: BODY, fontSize: 13, color: C.ink, paraSpaceAfter: 6, margin: 0, isTextBox: true });
  }
  s.addNotes(
`[4:00 - 4:30] EXPERIENCE  (switch to LIVE DEMO here if time allows: open localhost:8000, then /mobile on a phone)
"Adoption is what makes or breaks these projects, so we built for every role. Students get an installable mobile app, a PWA, with one tap for Eat or Skip and eco points as a reward. Staff see the prep plan in kilos per dish and can report surplus from their phone. Administrators get the dashboard: before and after comparison, waste by meal, mess and weekday, and impact in rupees, CO2 and meals donated."
DEMO FLOW (60-90 s): 1) Dashboard overview  2) Today's prep plan  3) Log 20 kg surplus -> show NGO ranking -> dispatch  4) Phone: tap Skip -> forecast changes.`);

  // ---------- 8. Results ----------
  s = pres.addSlide();
  s.background = { color: C.dark };
  s.addText("Results from our pilot simulation", { x: 0.6, y: 0.4, w: 8.8, h: 0.8, fontFace: HEAD, fontSize: 34, bold: true, color: C.white, margin: 0, isTextBox: true });
  s.addChart(pres.charts.BAR, [{ name: "Waste as % of cooked food", labels: ["Before (rule of thumb)", "After (AnnaSetu)"], values: [27.6, 12.4] }], {
    x: 0.5, y: 1.2, w: 4.6, h: 3.7, barDir: "col", chartColors: [C.red, C.leaf], varyColors: true,
    showTitle: true, title: "Waste share of cooked food", titleFontSize: 13, titleColor: "CFEAD9", titleFontFace: BODY,
    showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: '0.0"%"', dataLabelFontSize: 16, dataLabelFontBold: true, dataLabelColor: C.white,
    catAxisLabelColor: "CFEAD9", catAxisLabelFontSize: 12, valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" },
    showLegend: false, valAxisMinVal: 0, valAxisMaxVal: 34,
  });
  const kp = [["−57%", "food waste"], ["165 t", "food saved / year"], ["₹99 lakh", "saved / year"], ["414 t", "CO₂e avoided / year"]];
  kp.forEach((k, i) => {
    const x = 5.4 + (i % 2) * 2.1, y = 1.5 + Math.floor(i / 2) * 1.6;
    s.addText(k[0], { x, y, w: 2.0, h: 0.8, fontFace: HEAD, fontSize: 32, bold: true, color: C.amber, margin: 0, isTextBox: true });
    s.addText(k[1], { x, y: y + 0.8, w: 2.0, h: 0.4, fontFace: BODY, fontSize: 13, color: "CFEAD9", margin: 0, isTextBox: true });
  });
  footer(s, "");
  s.addText("Simulated data: 150 baseline days + 30 AI-assisted days across 3 messes (Sumit Canteen, Bharti Solar, Vaishnavi Canteen). Yearly figures are projections. Real pilot to follow.", { x: 0.6, y: 5.0, w: 8.8, h: 0.4, fontFace: BODY, fontSize: 10, italic: true, color: "A9D8BC", margin: 0, isTextBox: true });
  s.addNotes(
`[4:30 - 5:15] RESULTS
"On our simulated pilot, 150 baseline days versus 30 days with AnnaSetu across three messes, waste dropped from 27.6 percent of cooked food to 12.4 percent. That is a 57 percent reduction.
Projected over a year, three messes save about 165 tonnes of food, 99 lakh rupees, and avoid 414 tonnes of CO2-equivalent.
I want to be upfront: this is synthetic data generated to mirror real mess patterns. The pipeline is real and end to end; what we need next is real mess records, and that is exactly what a pilot with your campus would give us."
(Do NOT claim these are field results. If asked how the sim was built: backend/seed.py.)`);

  // ---------- 9. Impact ----------
  s = pres.addSlide();
  s.background = { color: C.bg };
  title(s, "Three SDGs, one system");
  const sdg = [
    ["2", "Zero Hunger", "Surplus cooked food reaches NGOs in minutes: 0.45 kg = 1 meal", "C5A100"],
    ["12", "Responsible Consumption", "Cook only what is eaten; measure every gram of waste", "BF8B2E"],
    ["13", "Climate Action", "Avoided methane and CO₂e reported per mess, audit-ready", "3F7E44"],
  ];
  sdg.forEach((g, i) => {
    const y = 1.4 + i * 1.15;
    s.addShape(pres.shapes.RECTANGLE, { x: 0.6, y, w: 1.0, h: 0.95, fill: { color: g[3] }, line: { color: g[3] } });
    s.addText(g[0], { x: 0.6, y, w: 1.0, h: 0.95, fontFace: HEAD, fontSize: 32, bold: true, color: C.white, align: "center", valign: "middle", margin: 0, isTextBox: true });
    s.addShape(pres.shapes.RECTANGLE, { x: 1.6, y, w: 7.8, h: 0.95, fill: { color: C.white }, line: { color: "E1ECE5", width: 1 } });
    s.addText(g[1], { x: 1.85, y: y + 0.08, w: 7.3, h: 0.4, fontFace: HEAD, fontSize: 18, bold: true, color: C.dark, margin: 0, isTextBox: true });
    s.addText(g[2], { x: 1.85, y: y + 0.48, w: 7.3, h: 0.4, fontFace: BODY, fontSize: 13, color: C.mute, margin: 0, isTextBox: true });
  });
  s.addNotes(
`[5:15 - 5:40] SDG ALIGNMENT
"This maps directly onto three goals. SDG 2, Zero Hunger: cooked surplus reaches people, not landfill. SDG 12, Responsible Consumption: we cook what is eaten and measure the rest. SDG 13, Climate Action: we track avoided methane and CO2-equivalent per mess, which makes ESG reporting automatic."`);

  // ---------- 10. Business model ----------
  s = pres.addSlide();
  s.background = { color: C.white };
  title(s, "A business, not just a project");
  const bm = [
    [fa.FaRupeeSign, "SaaS per mess", "Monthly subscription plus ~₹3,500 per bin"],
    [fa.FaChartPie, "Pays for itself", "A mess saving ~150 kg/day at ₹60/kg saves ₹9,000 a day"],
    [fa.FaFileAlt, "CSR / ESG reports", "Measured waste data, ready for carbon-credit pathways"],
    [fa.FaExpand, "Expansion markets", "Corporate cafeterias, hospitals, wedding caterers"],
  ];
  for (let i = 0; i < bm.length; i++) {
    const x = 0.6 + (i % 2) * 4.5, y = 1.55 + Math.floor(i / 2) * 1.9;
    s.addShape(pres.shapes.RECTANGLE, { x, y, w: 4.3, h: 1.7, fill: { color: C.bg }, line: { color: C.mint, width: 1 } });
    await circleIcon(s, bm[i][0], x + 0.25, y + 0.45, 0.65, C.dark, C.white);
    s.addText(bm[i][1], { x: x + 1.15, y: y + 0.2, w: 3.0, h: 0.4, fontFace: HEAD, fontSize: 17, bold: true, color: C.dark, margin: 0, isTextBox: true });
    s.addText(bm[i][2], { x: x + 1.15, y: y + 0.62, w: 3.0, h: 0.8, fontFace: BODY, fontSize: 13, color: C.ink, margin: 0, isTextBox: true });
  }
  s.addNotes(
`[5:40 - 6:20] BUSINESS MODEL
"How does this become a business? Institutions pay a monthly subscription per mess, plus around 3,500 rupees per smart bin. The value is easy to see: a mess saving about 150 kilos a day at 60 rupees a kilo saves 9,000 rupees every day. That is the sales pitch in one line: it pays for itself.
Beyond subscriptions: CSR and ESG reporting from measured waste data, carbon-credit readiness, and expansion to corporate cafeterias, hospitals and wedding caterers, anywhere food is cooked in bulk."
(Pricing per mess per month is not fixed yet. Have a number ready if asked; see the script file for a suggested anchor to validate.)`);

  // ---------- 11. Roadmap + close ----------
  s = pres.addSlide();
  s.background = { color: C.dark };
  s.addText("What's next", { x: 0.6, y: 0.4, w: 8.8, h: 0.8, fontFace: HEAD, fontSize: 34, bold: true, color: C.white, margin: 0, isTextBox: true });
  const road = [
    ["Now", "Working prototype: API, dashboard, PWA, ESP32 firmware"],
    ["Next 3 months", "Pilot one mess with real logs and physical bins"],
    ["6-12 months", "Scale to campus network; NGO partnerships; ESG exports"],
  ];
  road.forEach((r, i) => {
    const y = 1.35 + i * 0.85;
    s.addText(r[0], { x: 0.6, y, w: 2.1, h: 0.6, fontFace: HEAD, fontSize: 16, bold: true, color: C.amber, valign: "middle", margin: 0, isTextBox: true });
    s.addText(r[1], { x: 2.8, y, w: 6.6, h: 0.6, fontFace: BODY, fontSize: 15, color: "E6F4EB", valign: "middle", margin: 0, isTextBox: true });
  });
  s.addText("Cook less. Waste less. Feed more.", { x: 0.6, y: 4.1, w: 8.8, h: 0.6, fontFace: HEAD, fontSize: 28, bold: true, italic: true, color: C.white, margin: 0, isTextBox: true });
  s.addText("Thank you  ·  Team [NAME]  ·  AnnaSetu", { x: 0.6, y: 4.8, w: 8.8, h: 0.35, fontFace: BODY, fontSize: 14, color: "A9D8BC", margin: 0, isTextBox: true });
  s.addNotes(
`[6:20 - 7:00] ROADMAP + CLOSE
"Where are we? Today: a working prototype with the API, dashboard, mobile app and ESP32 firmware. Next three months: a pilot in one mess with real logs and physical bins. Then a campus network, NGO partnerships and ESG exports.
[ASK] We're looking for [a pilot campus / mentorship / seed support].
Close: 'Every plate of food that is cooked but never eaten is a plate someone else could have had. AnnaSetu builds the bridge. Cook less. Waste less. Feed more. Thank you.'"
Then: Q&A.`);

  await pres.writeFile({ fileName: "AnnaSetu_Pitch_Deck.pptx" });
  console.log("written");
})();
