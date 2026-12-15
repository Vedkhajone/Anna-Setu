# AnnaSetu: Pitch Script (7 minutes + Q&A)

**PRAGYAN 2K26 · SDG 2030 Hackathon.** Deck: `AnnaSetu_Pitch_Deck.pptx` (11 slides; the same script is in each slide's speaker notes).
Fill in the `[brackets]` before you present. Aim for ~130 words per minute. If you only get 5 minutes, drop slides 7 and 9 and shorten the demo.

---

## Slide 1 · Title (0:00-0:20)
> Good [morning/afternoon], judges. Every day, while we sit in this hall, a campus mess somewhere in India is throwing away a quarter of the food it cooked. A few kilometres away, someone is going to bed hungry.
> We are Team [NAME], and this is **AnnaSetu**. *Anna* means food. *Setu* means bridge. We built the bridge between the kitchen, the plate, and the people who need food.

## Slide 2 · Problem (0:20-1:00)
> Universities, hostels and canteens cook to a fixed rule of thumb: enrolled students times 80 percent. But nobody knows who will actually turn up. A test day, a rainy day, a holiday, a special menu, and that number is wrong.
> The result: **25 to 30 percent of cooked food is wasted**. At about 60 rupees a kilo, that is real money. And food rotting in landfill releases methane, which is far worse for the climate than CO₂.
> The core problem is that waste is invisible. Nobody weighs it, so nobody manages it.

## Slide 3 · Solution (1:00-1:45)
> AnnaSetu closes the whole loop with five modules.
> One, an AI model forecasts how many plates and kilos each meal needs. Two, a prep recommender turns that into kilos per dish. Three, smart bins measure waste in real time. Four, surplus food is matched to the best nearby NGO in one tap. Five, a student app where students tap Eat or Skip, which feeds the forecast.
> **Predict, prepare, measure, redistribute, learn.** Every meal's outcome becomes training data for the next one.

## Slide 4 · AI forecasting (1:45-2:45)
> Here is the brain. The model takes ID-card attendance and app RSVPs, 180 days of history, plus weekday, holidays, exams, menu and weather. We use gradient-boosted models to predict both plates and kilos.
> On held-out data our forecast error is **5.6 percent**. The rule of thumb is off by **27.8 percent**. That is about five times more accurate.
> We also learn a safety buffer, currently 8 percent, from validation error. The kitchen rarely runs short, but still cooks far less than before. On busy days the old rule actually under-cooks, and we flag that shortage risk early.

## Slide 5 · IoT bins (2:45-3:25)
> You can't manage what you don't measure. Our smart bins use an ESP32 and HX711 load cells: three bins per mess for plate waste, kitchen leftovers and spoiled food. Readings stream to the cloud, and the dashboard shows live fill levels with a pickup alert at 85 percent.
> Each bin costs about 3,500 rupees, and the firmware is already written. For today's demo a simulator drives the same API real hardware would use.

## Slide 6 · Surplus to NGO (3:25-4:00)
> Even with perfect forecasting, some surplus remains. Staff log it in ten seconds. Our engine ranks nearby NGOs by distance, ETA, remaining daily capacity, opening hours, whether they accept cooked food and, critically, whether they can reach it before the food expires. One tap dispatches it.
> Twenty kilos of cooked dal is about 44 meals. That is 44 people fed instead of 50 kilos of CO₂-equivalent in a landfill.

## Slide 7 · Users + LIVE DEMO (4:00-4:30, or up to 90 s of demo)
> Adoption makes or breaks projects like this, so we built for every role. Students get an installable mobile app. Staff see the prep plan and report surplus from a phone. Administrators get the dashboard.

**Demo flow (rehearse this; keep it under 90 s):**
1. `run.bat`, then open `http://localhost:8000` and show the overview (before/after, impact).
2. Today's prep plan: point at kg per dish and the "kg saved" column.
3. Log 20 kg surplus, show the NGO ranking, click dispatch.
4. On a phone (`/mobile`, same Wi-Fi): tap **Skip** and show the forecast change.
5. Fallback if Wi-Fi fails: screen-record this flow beforehand and play the video.

## Slide 8 · Results (4:30-5:15)
> On our simulated pilot, 150 baseline days versus 30 days with AnnaSetu across three messes, waste fell from **27.6 percent to 12.4 percent** of cooked food. That is a **57 percent reduction**.
> Projected over a year, three messes save about **165 tonnes of food, 99 lakh rupees, and avoid 414 tonnes of CO₂-equivalent**.
> I want to be upfront: this is synthetic data built to mirror real mess patterns. The pipeline is real and end to end. What we need next is real mess records, and that is exactly what a pilot with your campus gives us.

## Slide 9 · SDGs (5:15-5:40)
> This maps onto three goals. SDG 2, Zero Hunger: cooked surplus reaches people, not landfill. SDG 12, Responsible Consumption: we cook what is eaten and measure the rest. SDG 13, Climate Action: we track avoided methane and CO₂e per mess, which makes ESG reporting automatic.

## Slide 10 · Business model (5:40-6:20)
> Institutions pay a monthly subscription per mess, plus about 3,500 rupees per bin. The value is easy to see: a mess saving 150 kilos a day at 60 rupees a kilo saves **9,000 rupees every day**. It pays for itself.
> Beyond subscriptions: CSR and ESG reporting from measured waste data, carbon-credit readiness, and expansion to corporate cafeterias, hospitals and wedding caterers.

## Slide 11 · Roadmap + close (6:20-7:00)
> Today we have a working prototype: API, dashboard, mobile app and ESP32 firmware. Over the next three months, a pilot in one mess with real logs and physical bins. Then a campus network, NGO partnerships and ESG exports.
> **[ASK: a pilot campus / mentorship / seed support.]**
> Every plate of food that is cooked but never eaten is a plate someone else could have had. AnnaSetu builds the bridge. **Cook less. Waste less. Feed more.** Thank you.

---

## Q&A prep

**Is the 57% real?** No, and say so first. It comes from synthetic data (`backend/seed.py`) built to mirror mess patterns. What is real is the pipeline: forecasting, bins API, matching, dashboard. The 3-month pilot replaces the simulation with measured data.

**Why is your forecast so accurate? Isn't that suspicious?** Expected attendance drives about 83% of the model (feature importance), and in the simulation attendance is informative. Real data will be noisier. We report validation error on the last 20% of days, not training error, and the model retrains as real meals are logged.

**What if the forecast is too low and food runs out?** The 8% safety buffer is learned from the 85th percentile of validation error. The system also flags days where the rule of thumb would under-cook (shortage risk).

**Food safety when donating cooked food?** Each surplus entry carries a "safe for N hours" window. The matcher penalises NGOs that cannot arrive before expiry, don't accept cooked food, or are closed.

**Will students actually use the app?** Eco points give a reason to, and the model works without RSVPs: it falls back to ID-card attendance and similar past days. RSVPs make it better, not required.

**How do you make money / what is the price?** Subscription per mess plus hardware. Anchor to validate with the pilot: ₹15,000 per mess per month, roughly 5% of the ~₹2.7 lakh per month it can save. *(This price is a suggestion, not in the README; change it if your team has decided otherwise.)*

**Why not just weigh food and stop there?** Weighing tells you what already happened. The forecast changes what gets cooked tomorrow, and the NGO matching turns the remainder into meals.

**Where do the impact factors come from?** 2.5 kg CO₂e and 0.06 kg CH₄ per kg landfilled food, ₹60 per cooked kg, 0.45 kg per meal. These are assumptions in `backend/model.py`; have a source ready if the judges ask for one.

**What's the tech stack?** FastAPI, SQLite, scikit-learn (gradient boosting), Chart.js dashboard, PWA for mobile, ESP32 + HX711 firmware.

---

## Before you present (checklist)
- [ ] Replace `[NAME]`, the greeting and the **ask** on slide 11
- [ ] Decide the subscription price (slide 10 says "monthly subscription", with no figure)
- [ ] Run the demo end to end on the presentation laptop, with a recorded backup
- [ ] Phone and laptop on the same Wi-Fi (or a hotspot) for `/mobile`
- [ ] Optional: paste a dashboard screenshot into slide 7 (Win+Shift+S)
